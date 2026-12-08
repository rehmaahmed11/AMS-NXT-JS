# 05 · Detailed design / low-level design

**Type:** As-is LLD with explicitly marked engineering recommendations.  
**Related:** [architecture](04_SYSTEM_ARCHITECTURE.md), [database](06_DATABASE_DESIGN.md), [API](07_API_AND_INTERFACE_SPEC.md).

## 1. Request processing design

A typical authenticated mutation passes request timing/session bookkeeping, CSRF, module permission and read-only hooks, then the selected route's login/local-role/policy checks and business transaction. Hooks and decorators are registered in code order; do not infer effective authorization from a sidebar or one decorator alone.

```mermaid
sequenceDiagram
  actor U as Staff browser
  participant H as Hooks / route guards
  participant V as View + domain services
  participant D as SQLite transaction
  participant A as Audit / response
  U->>H: POST form/JSON + session + CSRF
  H->>H: Authenticate, permission, read-only, local policy
  H->>V: Validated access
  V->>D: Acquire write boundary when required
  V->>D: Read source / stock / period / idempotency
  alt valid operation
    V->>D: Source + linked effects + audit
    D-->>V: Commit
    V->>A: Redirect/JSON success
  else invalid / contended / stale
    V->>D: Roll back
    V->>A: Safe error and recoverable form state
  end
  A-->>U: Result + cache/security headers
```

This is the intended shared pattern; legacy handlers contain their own variants. A response redirect is not proof of business success — inspect status, flash/JSON outcome and saved invariants.

## 2. Sales posting and duplicate prevention

**Entry:** `app/blueprints/sales/_direct_sales_add_direct_sale.py::add_direct_sale`.

1. Acquire SQLite write access before stock reads using `begin_write_transaction`.
2. Normalize client/category, material/service inputs, quantity/rate arrays, keg helper inputs, optional selected GRN lot, booking flags, driver allocations and payment method/account.
3. Validate/resolve paid-now account; when supported, auto-pick an appropriate active account and disclose the selection. A save cannot invent a money account.
4. Check idempotency key/payload; normalize bill numbers and posting date, recompute amounts/discount allocations server-side.
5. Split booking-covered/chargeable quantities; expand chargeable goods into FIFO layers and store cost/source allocations.
6. Store DirectSale/items, source-tagged OUT entries, receivable/receipt/waive and account/delivery effects in the caller's transaction.
7. Finalize consistency and commit; failure rolls back and stashes the form draft for retry.

**Design caveats:** idempotency coverage differs by path; sale-line names are legacy strings; some effects use source markers in notes as fallback. Do not add a second receipt for `paid_amount`, or a second cost path around recorded GRN allocations.

## 3. Booking and return design

Bookings store header amount/advance/discount plus line quantity, price, discount and cancelled quantity. `BookingAllocation` joins supplied sale items to original booking items. Editing lines updates them in place to preserve referenced IDs; removing an already-referenced line requires domain rules, not cascade assumptions.

Shared pricing (`pricing.py`) uses Decimal/whole-paisa arithmetic and deterministic weighted allocation. Services normally retain their full bill rate during generic goods-discount allocation unless explicitly selected, with service-only fallback. Partial booking supplies recognize only the attributable stored discount.

Returns use source sale/bill references when available and distinct normal/booked treatment. `return_discounts.py` finds attributable discount; `void_rebuild.py` coordinates source effects. Restore stock and reverse source cost/revenue once; a credit note is not an actual cash refund. Reopening settled receivables when a payment is removed is part of the delete/void contract.

## 4. GRN costing and obligation design

**Single authority:** `grn_costing.py`.

- `supplier_material_minor` totals saved item supplier amounts.
- `recompute_landed_costs` allocates INVENTORY charge minor units to item lots according to VALUE, QUANTITY or MANUAL weights.
- `lot_cost_rate` returns saved landed rate, otherwise compatible legacy purchase rate.
- `charge_billed_to_supplier` respects the per-charge flag with legacy fallback.
- `supplier_ledger_credit_minor` and obligation helpers drive the supplier ledger and Accounts breakdown.
- EXPENSE treatment contributes once to P&L at receipt; payment settles an obligation and does not recognize the charge again.
- Legacy flat freight/loading/paid fields are compatibility mirrors, not a second authority.

`grn_payments.py` validates obligation selection, remaining balance, payment account/date, idempotency and period restrictions, then links SupplierPayment and AccountTransaction effects. GRN edit uses consumed-lot and costing-signature logic; do not assume every edit to a consumed lot is permitted or harmless.

## 5. Inventory and conversion design

`Entry` is the movement ledger: active IN adds stock; active OUT subtracts it. Material `total` is a stored operational mirror and must reconcile. Services can have historical booking-related entries but must be excluded from physical stock interpretation.

`grn_consumption.py` builds/replays shared FIFO state and includes recorded allocations, booking/legacy dispatch, returns and converted layers. A lot is eligible by calendar date, not merely current availability. Selected report projections explicitly label historical cost estimates or unresolved costs.

Cement conversion:

1. Resolve positive bags/weight and explicit source→Open Cement destination FK.
2. Check current stock and dated traceable FIFO purchase coverage.
3. Create conversion header, bag OUT, KG IN and per-origin conversion layers.
4. Preserve `KG = bags × KG/bag` and transferred cost; no sale, payable or cash event.
5. Reversal checks destination layer consumption; reverses appropriate effects only when valid.

Stock adjustments store system/physical/difference quantities and cost evidence plus an associated entry. Batch physical counts validate the batch and persist controlled changes rather than assigning stock totals directly.

## 6. Financial posting and projection design

| Service | Responsibility | Do not replace with |
|---|---|---|
| `accounting.py` | Source-keyed account-leg synchronization and reversal | Independent raw balance increments |
| `payments_crud.py` | Payment identity, minor amounts, revision, idempotency, period checks and audit | Generic CRUD on Payment/AccountTransaction |
| `financial_ledgers.py` | Canonical dated client/supplier/party/driver rows and summaries | Summing every PendingBill/payment mirror |
| `finance_clients.py` | Compatibility snapshots, opening/cutoff/derived-pending resolution | Client name-only joins |
| `entries_register.py` | Classify source/supporting/canonical money and exceptions | UNION-all and summing every amount |
| `profit_loss.py` | Read-only recognition/cost replay, warnings, totals | Rebuild/repair side effects during rendering |
| `loan_register.py` | Principal sign and linked money leg, auditable edit/delete | Recognizing loan inflows as sales income |

A client ledger balance can include booking obligations/advances and differ from due-on-delivered-goods. A gross open-bill total can exceed net current payables when unallocated client credit exists. Both are valid if labels and drill-down semantics agree.

## 7. Reconciliation design

Daily physical counts synchronize `CashDayDifference` and reconciliation-counter account legs on save; day lock posts any remaining eligible differences and freezes snapshots. Paired postings are idempotently source-keyed. Reopened days keep aligned counts/postings until a count changes or is cleared. Forward-day opening recalculation is therefore part of a count edit, not an optional cosmetic refresh.

`cash_day_recon.py` cleans stale saved states when account IDs may have been reused after a wipe. The accounts-domain wipe registry includes money state, day positions/locks/differences and shift closes so a recreated account does not inherit a deleted account's figures.

## 8. Independent board design

| Board | State / actions | Isolation / caveats |
|---|---|---|
| Tasker | NEW→NOTED→LOADED→DISPATCHED→DELIVERED; admin cancel/reopen; deadline resets; cleanup | Only `tasker_*` business tables; read-only master lookup; open-sale event/link does not post sale |
| Payment Promises | PENDING→COMPLETED; admin create/reset/delete | Numeric promise + events, no party FK; picker can read supplier/party balances |
| Client Follow Up | OPEN/DONE; snooze/reopen/missed flag; per-tab CRUD | Only `client_followup_*`; name snapshots; access is normalized username allowlist |

Alarm state can be recalculated/persisted on GET; Tasker cleanup can also run during board/alarm reads. “GET” and “read-only account” must not be documented as universal guarantees of zero database writes. Global siren ownership is shared so one board does not silence another's alarm. Browser autoplay/visibility remains external.

## 9. Import, backup and migration transaction boundaries

- Snapshot export uses SQLite online backup, adds metadata, clears `user.password_plain` in the copy, verifies it and seals it into a portable single file. Other sensitive data/hashes remain.
- Snapshot import validates source/compatibility, backs up the target, preserves target migration/schema-state tables, loads supported columns/defaults with PKs, checks integrity/FKs/counts and reports relaxed/recreated/lost indexes. Append skips existing PKs, not duplicate business identities.
- Versioned migrations execute after ORM compatibility/bootstrap. They use `executescript`/idempotent replay, not an all-files atomic migration framework. Failed files can leave earlier statements applied; startup then aborts.
- Daily backups are database files; manifest backups include configured permanent uploads and a manifest/hash set. Daily UI `include_uploads` is stored but not used by the DB-copy implementation.
- Maintenance CLI construction currently fails before any requested command (AUD-001); service implementation does not imply a functioning scheduler.

## 10. Error handling and observability

`errors.py` records reference-bearing technical errors, rolls back failed sessions and returns sanitized responses. Read-only WSGI requests have a separate transient retry middleware; mutation handlers have a bounded retry layer. Do not add whole-request mutation retries without checking idempotency and file/email side effects.

Three rotating technical files (`errorlog.txt`, `request.log`, `server.log`) plus structured error records supplement database audit/event tables. Field-level ORM capture covers a configured set of models; raw SQL/bulk operations may need explicit events. Some capture paths are best-effort and cannot be advertised as complete tamper-proof audit.

**Exception:** outer `wsgi.py` startup failure returns a raw traceback, outside the normal sanitized request path.

## 11. Engineering extension contract (proposed)

Every new mutating operation should declare: permission/local-role gate; data classification; transaction owner; idempotency/concurrency behavior; source references; money/stock invariant; reversal/delete behavior; period/backdate policy; audit evidence; test and recovery impact. Use explicit imports and the existing authorities rather than copying formulas into templates or endpoints. Add characterization tests before moving legacy behavior.
