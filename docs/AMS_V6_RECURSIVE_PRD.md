# AMS v6 — Recursive Product Requirements Document

> **Status:** source-derived functional specification and migration baseline. This document describes the Python AMS v6 application as it exists at commit `1a988fcec2ddee079f293157038f45a4a043ee89` (2026-12-09). It is not a claim that the current Next.js application implements every requirement.
>
> **Companion:** [`AMS_V6_NEXTJS_PARITY.md`](./AMS_V6_NEXTJS_PARITY.md) assesses the Next.js implementation against this specification.

## 1. Document control and evidence

| Item | Value |
|---|---|
| Product | AMS v6 — Fazal Building Materials |
| Business | Single-store building-materials trading ERP |
| Source repository | `https://github.com/rizwanahmedsora9-pixel/amsv6` |
| Source commit | `1a988fcec2ddee079f293157038f45a4a043ee89` |
| Source stack | Python, Flask, SQLAlchemy, SQLite, Jinja templates |
| Source inventory | 407 Python files; 99 mapped tables; 665 live Flask route rules |
| Template inventory | 153 warmed templates; 2,388 parsed template-control records |
| Page inventory | 283 non-API GET page rules |
| Current comparison target | `rehmaahmed11/AMS-NXT-JS`, branch `arena/60ee3a49-ams-nxt-js`, base `2d63c9ad69ef235d3783b82528b18cede32e5018` |
| Current target stack | Next.js 14 App Router, React 18, Prisma 5, SQLite/D1, Tailwind |
| Historical source audit | 86/86 scenario cases; 325 GET routes swept; 86 tables at audit time; zero confirmed bugs in that isolated run |
| Evidence limitation | Historical audit did not cover concurrency, real browsers, destructive routes or real business data |

### 1.1 Requirements language

- **MUST / MUST NOT** — required for functional parity or data integrity.
- **SHOULD** — expected unless a documented product decision changes it.
- **MAY** — optional or compatibility surface.
- **Legacy** — behavior retained for old records/imports; it must not silently contaminate new transactions.
- **Disabled** — route/model exists but single-store policy deliberately blocks or hides it.

### 1.2 Source-reading method

The source was examined recursively through live route registration, template controls, model/table inventory, service functions and direct source reads. Route counts are **route rules**, not unique screens or unique handlers. Several legacy URL aliases register the same function twice. Table counts include operational, audit, import, backup and compatibility tables; they are not a count of user-facing modules.

No Python source or production database is copied into the Next.js repository. Python runtime introspection used a disposable instance and test database only.

---

## 2. Product scope, actors and principles

### 2.1 Product purpose

AMS v6 manages the complete counter-to-ledger workflow of a building-materials shop: clients and suppliers, purchasing and GRN, stock and FIFO cost, direct sales and bookings, returns, driver rent and payments, cash/bank accounts, collections, reporting, imports and administration.

The system is **single-store**. Multi-tenant/root routes are legacy or disabled compatibility surface, not an active tenancy product.

### 2.2 Actors

| Actor | Capabilities |
|---|---|
| Root | Emergency ownership, wipe and root-only functions in the Next.js target. Python root-only routes are currently disabled by single-store `require_root()`. |
| Admin | User/permission administration, company settings, module administration, import/export, destructive maintenance and all operational capabilities. |
| Counter / operational user | Broad default operational access in Python, constrained by 23 editable flags and read-only mode. |
| Collections user | Receivables, promises, waive-offs and follow-up according to permissions/allowlist. |
| Tasker user | View/advance tasks; admin/root create, cancel, reset deadlines and delete. |
| Allowlisted follow-up user | Private Client Follow Up board. Current Python allowlist is specifically Adnan Ahmed/Ahmad, not every admin. |
| Public link holder | Read live bill or client ledger through a deliberate QR/token disclosure. |

### 2.3 Non-negotiable domain rules

1. A **GRN receives goods; it never pays a supplier**.
2. Supplier credit is material `quantity × supplier rate` plus only charges selected as supplier-billed. Inventory cost and supplier obligation are different.
3. Capitalised charges enter stock cost. Expensed charges affect P&L once at receipt. Paying the supplier later is not another expense.
4. Creating a booking is not revenue. The advance is cash and a liability; stock does not move.
5. Services can be sold/booked but are never received, counted, adjusted or converted as stock.
6. Return credit, cash refund and waive-off are separate effects.
7. Tasker, Payment Promises and Client Follow Up post no accounting entries.
8. Units are separate dimensions unless an explicit cement bag/weight conversion applies.
9. Public QR client ledgers are live disclosures.
10. Corrections must reverse effects exactly once. Current Python also deliberately hard-deletes in specified correction/maintenance paths; see §22.
11. Money is integer **paisa** with Decimal half-up rounding at boundaries.
12. Python quantities are SQLite floats with epsilon comparisons. The Next.js target uses integer **micro-units**; a migration must preserve equivalent precision and conversion behavior.
13. Reports must never silently invent revenue, cost or allocation evidence. Unresolved chains are visible and excluded from net profit.
14. Report filters and sorting MUST NOT change FIFO replay, source recognition or headline totals.

---

## 3. Permissions, authentication and sessions

### 3.1 Python permission model

- **MUST** support 23 editable `can_*` flags:
  `can_view_stock`, `can_view_daily`, `can_view_history`, `can_import_export`, `can_manage_directory`, `can_view_dashboard`, `can_manage_grn`, `can_manage_bookings`, `can_manage_payments`, `can_manage_sales`, `can_view_delivery_rent`, `can_manage_pending_bills`, `can_view_reports`, `can_manage_notifications`, `can_view_client_ledger`, `can_view_supplier_ledger`, `can_view_decision_ledger`, `can_manage_clients`, `can_manage_suppliers`, `can_manage_materials`, `can_manage_delivery_persons`, `can_access_settings`, `restrict_backdated_edit`.
- Admin/root bypass permission checks. Operational users receive broad defaults; missing values use defaults and legacy fallbacks.
- Operational API access is **deny by default**. A zero-permission user is denied `/api/*` except theme/presence-style endpoints.
- Accounts uses OR semantics between account/payment permissions.
- Read-only/read-write access mode and backdated-edit restriction are part of the user record.
- `can_manage_directory` is derived from client/supplier/material/delivery management permissions.

### 3.2 Login and session behavior

- Username lookup is trimmed and case-insensitive.
- Password hash verification is primary. Legacy plaintext values are upgraded to a hash on successful login and cleared.
- Login is throttled by client IP plus normalized username. Blocked attempts return HTTP 429 and are audited.
- Inactive/suspended users cannot sign in and cannot be restored from an existing session/remember cookie.
- Session user loading tolerates malformed IDs and retries transient SQLite busy errors before treating the session as invalid.
- Successful login records login-session metadata, activity and presence. Logout closes the session record.
- Safe `next` redirects must be local paths, not protocol-relative external URLs.
- Next.js parity requires equivalent server-side checks on every page and mutation; hiding a button is not authorization.

### 3.3 User administration

- Only admin administers users in Python.
- Built-in `admin` and `root` cannot be recreated, modified, deleted or deactivated through ordinary user administration.
- Self-deactivation/self-status change is blocked.
- “Delete user” deactivates the user and retains the row for historical references.
- Password changes hash the new password and clear legacy plaintext.

### 3.4 Root and tenant compatibility

- Python root recovery, root backup and tenant routes remain registered, but `require_root()` aborts 404 in single-store mode.
- These routes are **Disabled**, not missing requirements for active single-store operation.
- Root recovery-code models/services remain as dormant compatibility schema.

---

## 4. Company settings, navigation and telemetry

### 4.1 Company settings

Settings include company name, address, phone, Urdu proprietor name/note, currency, global negative-stock policy and public base URL. Public URL normalization accepts only an HTTP/HTTPS origin with no path.

The Next.js target additionally has tagline, second phone, NTN, bill footer and Urdu-bill visibility. These are target enhancements and should be preserved.

### 4.2 Navigation and theme

- Sidebar category/item configuration is persisted per user and can be reset.
- Theme preference has a dedicated API.
- Navigation visibility follows permissions and module access.
- Legacy activity/session URLs redirect to the consolidated Logs UI.

### 4.3 Telemetry and logs

Python records login sessions, activity events, presence heartbeat, idle time, current path/page visibility, audit logs and accounting audit logs. Logs support operational tabs, text/range filters and server-log download.

Daily backup settings support schedule/manual run, history, download, retention and email test. Root hourly backup configuration supports ZIP email containing full raw XLSX and/or SQLite, but root routes are disabled in single-store mode.

---

## 5. Document numbering and bill identity

### 5.1 Auto-bill format

- Auto bills use `SB-<namespace>-<sequence>`, starting at 1000.
- Namespace is uppercase, 2–8 alphanumeric characters beginning with a letter; invalid values fall back to `GEN`.
- Manual bills normalize to `MB NO.<body>`.

| Source | Namespace |
|---|---|
| Booking | `BK` |
| Client payment | `CP` |
| Supplier payment | `SP` |
| Direct sale | `SL` |
| Material return | `RTN` |
| GRN | `GRN` |
| GRN payment | `GP` |
| Legacy stock entry | `EN` |
| Stock adjustment | `SA` |
| Cement conversion | `CC` |
| Fallback | `GEN` |

### 5.2 Allocation and collision rules

- Displaying the next number MUST be read-only. Allocation takes the SQLite write lock before reading/updating the counter.
- Counter allocation reconciles against the maximum existing source reference, loops past global conflicts and updates atomically.
- Bill lookup progressively URL-decodes and normalizes SB/MB, numeric, float-like and `#` aliases.
- Conflict lookup checks active DirectSale, Booking, Payment, MaterialReturn, GRN, Invoice and finally derivative PendingBill.
- A PendingBill does not create a collision prompt when a primary document already exists.
- Exact type/id/client/entry hints disambiguate imported legacy collisions. Generated aliases include `BK-`, `PAY-`, `DS-`, `CSH-` and `UNBILLED-`.
- Conflict prechecks may repair orphaned Entries and log the repair.

---

## 6. Master data

### 6.1 Clients

- Client code and category are required/validated; names may duplicate and merge into one financial identity by normalized name/code.
- Identity edits cascade historical references only when the old identity is unambiguous.
- Payment historic names are preserved.
- Legacy unlinked payments are linked when a client identity is established.
- Deletion suspends rather than erases ledger history. Client transfer is paused to protect history.
- Opening balances have an effective date. A balance before that date excludes the opening amount.
- Client ledger supports live financial view, QR generation/dialog, public link, clearance/full-history downloads and booking cancel/revert routes.

### 6.2 Client categories

- `General` is protected.
- Rename cascades to clients.
- A category used by clients cannot be deactivated/deleted.
- Add, rename, toggle and delete are permission-controlled.

### 6.3 Suppliers

- Supplier names are unique.
- Rename cascades GRN/IN entry display names.
- Supplier ledger supports opening balance, shift/reclaim compatibility routes, payables and payment history.
- Deletion is suspended/guarded to preserve purchasing history.

### 6.4 Materials and categories

- Material names/codes are unique across materials and services.
- Rename/merge cascades free-text historical labels where safe.
- Material category supports add, rename and toggle.
- Services/Open Cement are rejected from GRN receiving.
- Bulk unit update and activate-all routes exist.
- Material ledger traces receipts/issues/adjustments by material.

### 6.5 Open Cement and services

- Open Cement requires KG and a valid non-Open source link.
- Merge of a linked Open Cement source is blocked.
- Service delete is refused while history references it; suspend instead.
- Rent-like materials can migrate to services without rewriting history.
- Service add/edit/toggle/merge/migrate routes exist.

### 6.6 Delivery people

- Delivery-person profiles include name, phone, vehicle and opening balance.
- Rename cascades `DeliveryRent` names.
- Delivery ledger and settlement routes are separate from sales.
- Driver balances are computed from opening + active rent − active settlements.

---

## 7. Pricing and line arithmetic

- Parse money to integer paisa with Decimal half-up rounding.
- Compute each line gross once and round it.
- Allocate document discount with largest-remainder paisa; parts MUST sum exactly to the header discount.
- Services are excluded from discount allocation unless the entire document consists of services.
- Store the resulting line discount on sale/booking lines.
- Repeated discount names are split by value.
- Booking outstanding value prorates document discount across open quantity.
- Booking advance estimate is `max(0, min(unfulfilled_value, paid_amount − recognised_revenue))`.
- Quantities use epsilon comparisons in Python; unit conversion must happen before availability checks and costing.

---

## 8. Direct sales

### 8.1 Categories

Python normalizes five sale categories:

1. Cash
2. Credit Customer
3. Booking Delivery
4. Mixed Transaction (booked + due)
5. Open Khata

### 8.2 Creation requirements

- Serialize SQLite writes.
- Keyless duplicate payload fingerprints replay the prior result for 300 seconds instead of posting twice.
- Cash, credit and Open Khata do not consume bookings.
- Booked delivery auto-splits booked and chargeable quantities.
- Alternate materials apply only to booked items.
- Reserve FIFO lots across all lines before posting.
- Cash shortfall becomes ledger due rather than silently disappearing.
- Booking-only dispatch is zero-value fulfillment.
- Services are billed but never consume stock.
- A sale requires valid client rules for its category; walk-in/Open Khata identities may be materialized when needed.
- Sale documents create linked items, stock issues, payment/accounting effects, pending bill, rent/waive-off synchronization and audit as applicable.

### 8.3 Edit, void and delete

- Edit preserves delivered-line identity.
- Reject quantity reduction below delivered quantity.
- Reject material changes that would rewrite delivered history.
- Void reverses stock, money and derived effects exactly once.
- Rebuild voids stale source/legacy-reference entries, recreates valid item rows, synchronizes pending bills/rent/waive-offs/accounting and rebuilds stock.
- Hard-delete physically removes source and derived rows, including orphan invoices, allocations, rent and pending-bill dependents; it does not leave void leftovers.
- Drafts can be held, resumed and deleted.

### 8.4 Pending bills

- Outstanding is `max(0, amount − discount − paid)`.
- Fully settled cash sales leave no pending bill; credit documents remain tracked.
- Duplicate active derived rows are voided.
- Rebuild voids/recreates derived rows then replays payments.
- A return explicitly targeting a source bill is settled before oldest-first payment allocation.

---

## 9. Bookings and fulfillment

- Booking creation does not decrement stock or recognize revenue.
- Line discounts are stored on `BookingItem`.
- “Paid Now” synchronizes one linked account transaction.
- Booking advance is a liability, not revenue.
- Edit supports delivered-line identity preservation and the same reduction/material safeguards as sales.
- Fulfillment creates `BookingAllocation` rows and recognizes only supplied quantities.
- Partial delivery recognizes the cumulative line discount exactly to paisa.
- Alternate supplied material retains the booked material reference.
- Booking-only zero-value supply moves stock without revenue.
- Cancel/revert routes refund or reverse advances and restore booking balances as applicable.
- Cancellation after delivery requires reverting those sales first.
- Over-supply and return-over-supply produce warnings rather than invented balances.

---

## 10. Material returns

- Return type is immutable on edit.
- Infer the newest matching open source sale when no source is supplied.
- Walk-in clients may be materialized.
- Quantity is capped by prior net returns.
- Posting adds stock, creates controlled payment/IN entries, settles pending bills and reverses original line discounts into `discount_reversed`.
- Return credit, actual refund and waive-off remain separate.
- Return cost uses the original supplied unit cost where the chain is known.
- Booked returns restore booked quantity/recognized revenue.
- Unmatched original supply/cost remains visible but excluded from net profit.

---

## 11. Payments, accounts and liquidity

### 11.1 Client payments

- Money uses integer minor units.
- Idempotency payload hashes prevent duplicate submissions.
- Revisions protect edits.
- Account-method validation is enforced.
- Finalized/day-closed guards prevent invalid backdated changes.
- Accounting audit is written.
- Pending bills are rebuilt/replayed after payment changes.
- Controlled payments are edited/deleted through their source module, not as unrelated manual cash entries.

### 11.2 Refunds and supplier payments

- Refunds and supplier payments validate liquidity.
- Supplier payments allocate to canonical obligations, not merely a free-form GRN header.
- New supplier payments require an exact obligation match or an oldest-first split with one voucher per obligation.
- Excess requires an explicit advance.

### 11.3 Accounts master

- Validate Category → Subcategory → Account Type hierarchy.
- Channels: `cash`, `bank`, `digital_wallet`, `ledger_only`, `other`.
- Statuses: `active`, `inactive`, `archived`.
- Bank/wallet/linked-entity details are conditional on channel.
- Manual transactions reject reserved/legacy-loan accounts and self-transfers.
- Account edit/toggle/delete/reconcile, categories, audit, register/export and KPIs are separate routes.

### 11.4 Loans

- Principal-only signed balance: `opening + received − repaid`.
- Positive means the business owes the loan party.
- Movements require an active company cash/bank account, liquidity, valid dates and open periods/days.
- Loan principal is financing, not P&L income/expense.

---

## 12. GRN, costing and supplier obligations

### 12.1 GRN creation

- A GRN receives stock and creates obligations; it never pays a supplier.
- Services/Open Cement are rejected.
- Supplier credit = material `sum(quantity × supplier rate)` plus only charges individually selected for supplier billing.
- Tax, discount and adjustment are excluded from supplier credit unless explicitly represented as a supplier-billed charge.
- Material obligation and supplier-billed expense obligations are separate.
- Every charge also has a recipient payable.

### 12.2 Costing

Cost treatments:

| Treatment | Meaning |
|---|---|
| `INVENTORY` | Capitalised into landed lot cost |
| `EXPENSE` | Recognized once at receipt; not inventory |
| `NON_MATERIAL` | Not material stock cost |
| `UNTRACKED_LEGACY` | Compatibility treatment for old data |

Allocation bases: `VALUE`, `QUANTITY`, `MANUAL`.

- Allocation uses largest-remainder paisa.
- Legacy landed rate falls back to supplier rate.
- Recosting updates allocation cost rates and re-averages sale-line cost across lots.

### 12.3 Edit safeguards

- Changing billing routes after Accounts payments is blocked.
- Paid charges cannot be reduced below paid amount, removed or moved without voiding the payment.
- Recipient payments reduce supplier dues.
- Supplier expense payments allocate to the oldest selected charge first.

### 12.4 GRN payment routes

- GRN obligations/open obligations APIs feed payment modals.
- GRN payment save/void is separate from GRN receiving.
- GRN expense payment is a distinct recipient/charge obligation path.
- GRN consumption is a read-only projection, not a second stock ledger.

---

## 13. Inventory, FIFO and cement conversion

### 13.1 Stock positions

- Closing quantity = opening + IN − OUT.
- Stock is valued at the front FIFO lot.
- Physical-count differences create `SA` adjustments: OUT/loss or IN/gain.
- Unresolved costs remain visible but are excluded from net profit.
- Stock summary, movement ledger, daily transactions, inventory log and lost-ledger routes exist.
- Lost-ledger adjustments support add/edit/delete/export/material info.

### 13.2 FIFO

- Each receipt creates a cost layer with quantity, unit and landed unit cost.
- Issues consume oldest layers first and retain exact lot evidence.
- Python report replay orders by GRN day, GRN id, item/lot id.
- Recorded allocations are authoritative.
- Shortages are split across later real lots, then labelled estimates.
- Missing cost is never silently treated as proven zero.
- Bag/weight conversion consumes a proportional slice of a layer and conserves value.

### 13.3 Cement conversion

- Requires positive bags/weight, sufficient stock and explicitly linked Open Cement.
- Source FIFO creates destination cost layers.
- Save is idempotent.
- Reversal requires all produced KG to remain.
- Reversal voids source OUT, posts compensating destination OUT and marks the header `REVERSED`.
- Preview, linked-open lookup, detail and export routes exist.

### 13.4 GRN consumption projection

- Uses the same P&L FIFO replay.
- Recorded allocations are consumed first.
- Legacy issues reconstruct oldest-lot-first.
- Returns restore original lots proportionally.
- Filters never narrow the replay.
- Statuses: `recorded`, `reconstructed`, `untouched`, `unknown`.
- Consumption bands are clamped to valid ranges.

---

## 14. Deliveries, driver rent and driver payments

- Delivery rent can be grouped, paid per allocation or paid per driver, and voided.
- Driver payments use computed `opening + active rent − active settlements`.
- Money is integer minor units.
- Payments create account transactions and FIFO allocations.
- Idempotency, revisions, liquidity and period guards apply.
- Waive-offs cannot create a credit.
- Delete reverses and removes rows.
- Driver waive-offs are P&L gains; amount paid remains a settlement.
- Delivery-person payment edit/void and ledger settlement routes exist.

---

## 15. Cash flow and reconciliations

### 15.1 Derived cash flow

- One row per active `AccountTransaction` touching cash/bank.
- Cash-to-cash is a transfer.
- Manual entries enrich category/party/reference through `CashFlowEntry`.
- Running balances include transfers.
- Company-wide totals exclude transfers from external cash KPIs.
- Reconciliation correction rows remain in balances but are excluded from in/out KPIs.
- Categories, subcategories and parties have metadata/CRUD routes.
- Difference history and reconciliation detail are separate from the live cash-flow list.

### 15.2 Period account reconciliation

- Reconcile book balance to actual counted balance.
- Preserve reconciliation history and difference adjustments.
- Reconciliation loss/excess is an explicit P&L event, not an invisible balance rewrite.

### 15.3 Daily cash/bank reconciliation

- Physical counts create immutable difference history.
- Nonzero differences post paired transfers against reserved Counter Less/Excess accounts.
- Account balances equal counted cash while total balances remain unchanged.
- Posting is idempotent and never merely voided.
- Reversal/deletion reverses balance effects.
- Locked days freeze counts.
- Late changes resynchronize later saved/locked days.
- Unlocking removes the day lock but preserves counts and aligned postings until edited.
- Daily reconciliation is distinct from period account reconciliation.
- Wiping reconciliation state reverses posted differences before deleting positions/locks/history.

---

## 16. Financial ledgers and receivables

### 16.1 Sign conventions

- Positive client balance: client owes the business.
- Positive supplier/driver balance: business owes the party.
- Client running balance: debit − credit.
- Supplier/driver running balance: credit − debit.
- Derived pending bills are excluded from ledger obligations to avoid double counting.
- FIFO external credits allocate remaining bill amounts without mutating source documents.

### 16.2 Supplier payables

- Show GRN material and supplier-billed expenses as separate payable rows.
- Legacy GRN paid amounts appear only when no canonical active `SupplierPayment` represents them.
- Purchase payables include recipient-party ledgers and an explicit unassigned legacy-charge bucket.

### 16.3 Client views

- Client list, ledger, financial details, current payables, unpaid transactions, decision ledger, financial tracker and downloads.
- Current payables supports API/detail and export.
- Booking undelivered value is kept outside ordinary receivable while still appearing in the client’s net position.
- Public client ledger QR is a deliberate live disclosure.

---

## 17. P&L and transaction reporting

### 17.1 One authoritative projection

The P&L projection is read-only and drives dashboard, report, explorer, detail and exports. Operational tables remain source truth. Sale posting may use a scoped/through-date FIFO projection; normal reports replay the complete ledger.

### 17.2 Revenue recognition

- Cash/credit direct sales are earned on sale date, not settlement date.
- Booking revenue is recognized only for supplied quantities.
- Booking advance is not revenue.
- Direct revenue = line gross − stored line discount.
- Booking supply uses current stored BookingItem rate and cumulative line-discount recognition.
- Zero-rate direct goods retain cost but no revenue.
- Unlinked zero-rate booking supply invents neither revenue nor cost.
- Historical rate edits are not generally versioned; reports disclose this limitation.

### 17.3 FIFO cost evidence

Precedence:

1. Active recorded `GRNAllocation` and its rate.
2. Linked GRN item landed cost.
3. Frozen sale-line rate.
4. Dated global FIFO reconstruction.
5. Nearest later real lots for shortage.
6. Labelled historical/master estimate.
7. Missing.

- Same-day GRN is available regardless of posting time.
- Conversion layers and stock-gain layers join the FIFO queue.
- Recorded allocations consume specific lots first.
- Shortage is split across later real lots at each lot’s own rate.
- Missing-cost revenue is reported separately and excluded from net profit.

### 17.4 Returns in P&L

- Match original supplied candidates by origin, service flag, material, client and date.
- Corroborated bill-reference fallback supports walk-in/Open Khata identity differences.
- Reverse gross and original discount share; stored `discount_reversed` wins.
- Use original unit cost and scale original lot evidence.
- Service returns reverse charges only; original delivery cost remains.
- Unmatched original supply/cost chain stays visible but excluded.

### 17.5 Other P&L events

- GRN `EXPENSE` charges once at receipt.
- Waive-offs as losses.
- Legacy payment discounts only where no `WaiveOff` representation exists.
- Driver waive-offs as gains.
- Stock losses/surpluses with cost evidence.
- Standalone drawer expenses once; linked mirrors excluded.
- Finalized reconciliation loss/excess.
- Unlinked manual account payments are expenses except identifiable loans/transfers/settlements.
- Identifiable “money received from” receipts are other income unless financing.
- Purchases, receipts, supplier payments and driver payments are settlements/position information, not new P&L events.

### 17.6 Summary arithmetic

- Gross/discount/net and COGS/profit use the same included rows.
- Excluded unresolved revenue is reported separately.
- `formula_check = total_revenue + other_gains − total_cogs − total_expenses − other_losses − unresolved_revenue`.
- `formula_difference = formula_check − total_profit` MUST be zero.
- Expenditures and loss-making entries are mutually exclusive.
- Purchase-receipt charges are loss-making purchase-side rows, not day-to-day expenditures.
- Recorded-cost profit excludes estimated-cost rows.

### 17.7 Report controls

- Period presets: today, yesterday, this week/month/year to date, last full month/year, last 7/30 days, all dates and inclusive custom range.
- Reversed custom bounds are swapped.
- Previous period uses equivalent day span or previous full month.
- Filters: client/code/category, material, supplier, category, GRN, payment status, booking status, transaction group, metric, text, entry type and cost status.
- Separate sales, expense and other tables.
- Sorting and pagination never change totals.
- Top clients/items, daily insights and type insights use the same rows.
- Excel/PDF exports and transaction detail routes exist.

### 17.8 Financial position

Financial position is **current**, not as-of-date profit: receivables/credits, supplier payables/advances, identifiable receipts, purchases, open bookings/advances and current stock. Later unallocated receipts are never assigned to a booking.

### 17.9 Transaction detail

Detail combines lifetime and selected-period rows, source document, payment history/outstanding, structured accounting audit, generic audit, allocation repair archives and explicit unsupported-history notes.

---

## 18. Explorer, registers and diagnostics

- Transaction explorer traces bill/GRN/invoice/client/material across modules.
- Unified register distinguishes source documents, party obligations, stock movements and money postings.
- Account register has CSV export.
- System report checks:
  - missing pending bills;
  - missing sale/booking receivables;
  - orphan receipts;
  - paid-without-receipt;
  - zero-amount bills;
  - cached stock vs IN/OUT;
  - payables vs client ledgers;
  - account balance vs ledger.
- ERP consistency rebuild refreshes direct-sale entries, invoice orphan effects, pending bills and material totals, optionally for one client.
- Data Lab provides upload, reconciliation basket, bill correction and legacy import, not merely row counts.

---

## 19. Collections, promises and private follow-up

### 19.1 Receivables and waive-offs

- Receivables show current client balances and ageing.
- Waive-off requires positive amount and reason, changes obligation without cash, and is audited.
- Return credit and refund remain distinct from waive-off.

### 19.2 Payment Promises

- Tracker only; never alters ledgers or balances.
- Admin/root create and reschedule.
- Any authenticated user can complete a pending promise.
- Due time must be a future naive Pakistan-time datetime.
- Supplier/Party search exposes ledger balances and pending promised totals.
- Overdue polling/board and delete/reset routes exist.

### 19.3 Client Follow Up

- Strictly allowlisted; current Python source grants Adnan Ahmed/Ahmad only.
- Starter tabs seed only when empty: Clients/list, Contractors/free, New Clients/free.
- Tab names are normalized, case-fold unique and max 60 chars; slugs are unique.
- Entry modes: `list` or `free`.
- Last tab cannot be deleted. Populated tab deletion requires explicit force and cascades only its notes/events.
- Explicit unknown tab id/slug returns 404, never another tab’s data.
- Board, counters, search and alarms are tab-scoped.
- Note creation requires client name, subject and future follow-up time.
- Note fields include client snapshot/code/ref, subject ≤300, details ≤1000 and permanent `FU-####`.
- Snooze requires OPEN and a future time; increments snooze count and logs old/new.
- Done/reopen are explicit transitions with actor/time.
- Permanent delete returns a deletion summary.
- Missed reason can be set/updated/cleared without changing status/time; only OPEN can be newly flagged.
- Overdue alarms log ON/OFF transitions and preserve `overdue_since` while active.
- Client search is read-only, active-first and limited to 25.

### 19.4 Notifications and reminders

Notifications manage staff emails, pending-bill reminders/severity, contact history, acknowledgement/closure/resolution, upcoming list and mark-paid actions. These are distinct from private follow-up notes and Payment Promises.

---

## 20. Tasker

- Isolated to `tasker_*` tables.
- Admin/root create, reset deadlines and delete. Any signed-in user with access may advance stages.
- Workflow: `NEW → NOTED → LOADED → DISPATCHED → DELIVERED`.
- Cancel/reopen are admin-only.
- Note and delivery deadlines drive computed alarms.
- Loaded/Dispatched plans interpolate the note-to-delivery window at one-third/two-thirds.
- Auto-clean removes only closed tasks, is throttled to 300 seconds and permanent deletion retains cleanup snapshots.
- “Open in Sale” requires `DELIVERED` plus `can_manage_sales`.
- It writes only a `SALE_OPEN` event and deep-links to Sales with client/item snapshots.
- It creates no sale, draft, reservation, stock or ledger movement.
- Tasker settings, board/detail/alarm/client/material search and bulk delete routes exist.

---

## 21. Import, export, backup and migration

### 21.1 Access and scope

- Import/Export is admin-only in single-store mode.
- Scope is always `single_store`; no tenant filtering.
- Root is excluded by the blueprint’s strict admin guard even though some full-raw route checks mention root.

### 21.2 Spreadsheet tools

- Templates: clients, dispatch, pending bills as XLSX/CSV; client-full as multi-sheet XLSX or ZIP of CSVs.
- Preview detects clients/dispatch/pending bills, normalizes headers and returns first 10 rows, columns and count.
- Legacy execute import archives upload and requires a successful safety backup.
- Conflict strategies: skip/update. Missing-client strategies: create/skip/stop.
- Client-full processes ordered sheets: Clients, Bookings, BookingItems, Dispatch, Payments, Sales, SaleItems, PendingBills.

### 21.3 Full raw XLSX

- Disabled unless `FULL_RAW_IMPORT_ENABLED`.
- Append or replace mode.
- Excludes `tenant_wipe_backup_history` and live `user_login_session`; users themselves are backed up.
- `cash_day_difference` is protected from spreadsheet overwrite.
- Strict full import is all-or-nothing for unknown sheets/columns, missing expected sheets, missing Users sheet, row failure or integrity failure.
- Granular selected-module import leaves unselected tables untouched and may warn.
- Replace clears supplied tables in reverse FK order; inserts follow FK order.
- Duplicate primary keys are skipped with issue rows.
- User rows restore independently via SAVEPOINT: local users are never deleted, root is protected, current operator keeps password/status, legacy plaintext is stripped, roles/status/booleans/dates are normalized.
- Diagnostics redact password/secret/token/code_hash values.
- Issue-only CSV plus metadata report is persisted; report failure cannot undo committed data.

### 21.4 Upload/job service

- Accepts nonempty `.xlsx`, stores UUID filename and metadata.
- Upload list/get/delete; cannot delete while importing.
- Start one job, progress/ETA/history, cancel active job and browse history.
- Existing master engine runs synchronously.
- Successful files are discarded only after commit plus integrity check.
- Failed/partial artifacts are retained for default seven days.

### 21.5 Full DB snapshot

- Separate `.amsdb` path backs up target, verifies SQLite integrity/FKs/counts, keeps target schema/migration history and writes a JSON report.
- Rebaselines health snapshot after legitimate row-count changes.
- Unique indexes that cannot be recreated due to imported duplicates are explicitly reported.

### 21.6 Exports and migration

- Clients, dispatch, pending bills and unpaid transactions export as CSV/XLSX/PDF.
- Full raw XLSX, module XLSX, full DB snapshot and transfer ZIP are separate paths.
- Legacy Migration supports template, upload, run preview, dry-run, import and error XLSX with mapping/row/run history.

---

## 22. Destructive maintenance and correction policy

> **Important:** the current Python source intentionally differs from older “void forever” statements. Both behaviors are explicit requirements.

- Many correction paths physically hard-delete source and derived rows.
- Boot/migration purge removes legacy void/cancel leftovers.
- Purge removes every `is_void=1` row, Entry CANCEL rows, cascade children and known missing-parent allocations in one transaction; supports dry-run.
- Hard delete removes invoices, items, allocations, delivery rent/people/payments, waivers, pending bills and linked entries.
- Full wipe is a classified-table reset, not schema recreation.
- Unknown tables are preserved, but a preserved/unknown table referencing wiped business data aborts the wipe.
- Preserve users/sessions, settings, terms, sidebar, schema/migration/backup history, system locks, legacy audit/accounting audit and root recovery/backup records.
- Clear business activity/log UI history while preserving forensic audit logs.
- Null nullable inter-business FKs, defer constraints, delete child-first with savepoints, reset default bill counter and verify FK cleanliness/empty tables.
- Trigger repopulation aborts and rolls back.
- Recent active imports block wipe.
- SQLite contention retries and background-worker stand-down apply.
- Automatic pre-wipe backups are currently disabled by source policy; external operator backups are expected.
- Successful wipe rebases health snapshot, invalidates caches, purges temporary import files and audits intentional reset.
- Granular wipe preview reports datasets, tables and row estimates.
- Accounts emergency wipe requires admin/root, exact `WIPE_ACCOUNTS`, system mutex, one transaction and post-commit integrity verification.
- Daily reconciliation purge reverses posted counter differences before deleting state.

---

## 23. Public documents and print surfaces

- Token-verified bill HTML/PDF and short `/b/<token>` links.
- Bill lookup/detail by normalized reference/type/id.
- Invoice download.
- Client ledger QR generation/dialog and public live ledger.
- English and Urdu print support.
- Public QR base URL is configurable.
- Public links are intentional disclosures and must be scoped to the token/document.

---

## 24. Auxiliary and compatibility modules

- FBM cash drawer and rental client/rental/rental-item tables participate in import/export/wipe.
- Legacy stock Entry/Delivery and PendingBill/FollowUpContact/FollowUpReminder remain read/import/dispatch surfaces alongside newer GRN/direct-sale models.
- Sidebar settings, theme, notifications, logs, daily backup and Data Lab are product modules, not optional decoration.
- Tenant/root routes are disabled single-store compatibility surface.

---

## 25. Data requirements

- 99 Python tables are mapped in the source runtime. The Next.js schema has 97 Prisma models; naming is PascalCase vs snake_case.
- The data model includes operational documents, stock/FIFO, ledgers, accounts, reconciliation, Tasker, follow-up, promises, imports, migrations, audit, sessions, backup and compatibility tables.
- A migration MUST preserve IDs/references where needed, normalize names/codes, map money to paisa and quantities to micro-units, and retain audit/history.
- Import/restore MUST preserve FK order, protect identity/history tables and verify integrity before success is reported.
- Backups MUST be verified before destructive maintenance. Current Next.js D1 deployment cannot run interactive Prisma transactions; full business writes are blocked there until an atomic batch/transaction strategy exists.

---

## 26. Non-functional requirements

### 26.1 Integrity

- All multi-row business mutations are atomic.
- Idempotency prevents duplicate sale/payment/conversion effects.
- Concurrent document numbering cannot collide.
- Stock and ledger effects reverse exactly once.
- Reports reconcile to source documents and to each other.

### 26.2 Security

- Server-side authorization on every page/action/API.
- CSRF protection on mutations.
- Password hashing; no plaintext credential restore/logging.
- Session expiry and suspension enforcement.
- Public links are deliberate, scoped disclosures.
- Import diagnostics redact secrets.

### 26.3 Reliability

- SQLite busy retry/timeout for contention.
- Startup integrity and data-loss health guards.
- Actionable errors without SQL/credential leakage.
- Verified backup/restore and post-import integrity checks.
- Failed imports retain diagnostics; successful disposable artifacts are cleaned.

### 26.4 Usability and accessibility

- Responsive counter, tablet and desktop layouts.
- Keyboard-usable forms and controls.
- Clear distinction between cash, obligation, stock and tracking effects.
- English/Urdu print support.
- No silent data loss or ambiguous destructive confirmation.

### 26.5 Performance

- Read-only page views must not allocate document numbers or mutate data.
- Reports should reuse one projection/FIFO replay rather than recomputing per widget.
- Avoid N+1 queries in GRN, report and ledger paths.
- Paginate large registers without changing totals.

---

## 27. Reporting and reconciliation acceptance criteria

The following are release-blocking parity criteria:

1. Gross − discounts = net for the same included rows.
2. P&L formula difference is zero to paisa.
3. Booking creation creates no revenue and no stock issue.
4. Booking delivery recognizes only supplied quantity and cumulative discount.
5. GRN creation creates no supplier cash payment.
6. Supplier payment never appears as a second operating expense.
7. Return reverses original net revenue and original cost once.
8. Service return does not reverse original delivery cost.
9. Unresolved-cost revenue is disclosed and excluded from net profit.
10. Cash flow derives from account transactions and handles transfers/corrections correctly.
11. Daily reconciliation account balances equal counted cash while total balances are unchanged.
12. Client/supplier/driver ledgers follow their sign conventions.
13. Tasker/promise/follow-up mutations create no accounting or stock rows.
14. Filters/sorting do not alter FIFO or totals.
15. Wipe/import either completes with verified integrity or changes nothing.

---

## 28. Delivery phases for a faithful Next.js port

### Phase 0 — Safety and deployment

- Fix CSRF validation, session policy and backup path.
- Decide transaction-capable deployment or implement atomic D1 batches.
- Add migration/backup/restore verification and parity regression fixtures.

### Phase 1 — Core accounting correctness

- Introduce authoritative report/FIFO projection.
- Fix unit-aware availability and dated FIFO.
- Restore original lots on returns.
- Implement pending-bill rebuild and payment allocation.
- Fix P&L arithmetic and unresolved-cost exclusion.

### Phase 2 — Document lifecycle

- Add sale/booking edit, idempotency and rebuild/hard-delete semantics.
- Add return source inference, caps and discount reversal.
- Implement multi-charge GRN treatments, recipient obligations, recosting and payment safeguards.

### Phase 3 — Money and reconciliation

- Expand account hierarchy/channels/statuses.
- Implement derived cash flow, paired daily reconciliation postings and resynchronization.
- Complete driver payment allocation/revision/waive-off behavior.

### Phase 4 — Operations and tracking

- Bring Tasker alarms/plans/open-sale gate to parity.
- Implement supplier promises and canonical follow-up lifecycle.
- Add notifications/logs/presence/sidebar/backup surfaces.

### Phase 5 — Data and administration

- Implement import/export/job/full-raw/full-DB tools with safety gates.
- Add classified wipe/purge/rebuild maintenance.
- Reconcile 99-table source model with 97-model target and migrate legacy data.

### Phase 6 — Verification and rollout

- Run source-vs-target scenario fixtures, concurrency tests, browser tests, permission tests and restore drills.
- Reconcile reports to paisa and stock to lot evidence.
- Deploy only after backup and rollback verification.

---

## 29. Explicit non-goals

The following are not active product requirements:

- Multi-store tenancy, subscriptions and tenant isolation.
- Public versioned REST API with OAuth.
- Payment gateways, bank feeds, SMS/WhatsApp delivery and e-commerce storefront.
- Certified/statutory financial statements or tax filing.
- Manufacturing/BOM planning beyond cement conversion.
- Reconstructing historical line rates that the source never versioned.
- Assigning later unallocated receipts to a specific booking without evidence.

---

## 30. Traceability index

| Requirement area | Primary source evidence |
|---|---|
| Routes/pages/controls | Live Flask `url_map`, template parse inventory |
| Schema | SQLAlchemy runtime inspection, 99-table inventory |
| Permissions/auth | `constants.py`, `permissions.py`, `auth.py`, `login_throttle`, session/presence helpers |
| Numbering/lookup | `billing.py`, bill counter models |
| Masters | `blueprints/masters`, material/service/category helpers |
| Pricing | `pricing.py`, line/booking discount logic |
| Sales/bookings/returns | Sales blueprints, sales core, pending-bill and rebuild services |
| Payments/accounts | Accounts blueprints, payment/risk/liquidity services |
| GRN/costing | GRN blueprints, `grn_costing`, `grn_consumption` |
| Inventory/conversion | Inventory blueprints, stock/FIFO/conversion services |
| Cash/reconciliation | Cash-flow services, `recon_counter`, daily reconciliation |
| Ledgers | `financial_ledgers`, client/supplier/driver ledger builders |
| P&L | `profit_loss.py`, breakdown and GRN consumption projections |
| Tasker | Tasker blueprint/models/common helpers |
| Follow-up/promises | Client Follow Up API/common/access; Payment Promises blueprint/model |
| Import/export | Import/Export split pages, engine, jobs/artifacts |
| Admin/wipe | Admin blueprint, full wipe/domain wipe/purge/rebuild |
| Historical verification | `AMS_FULL_AUDIT_REPORT/MASTER_AUDIT_REPORT.md` |

---

## 31. Open decisions for implementation

These require explicit product/engineering decisions before code changes:

1. **Deployment integrity:** retain SQLite/local transaction-capable hosting, or refactor every business mutation to D1-safe atomic batches.
2. **Legacy deletion policy:** preserve Python hard-delete compatibility or adopt a target-wide immutable void policy; reports/import/wipe must agree.
3. **Follow-up access:** retain the source’s person-specific allowlist or replace it with a configurable permission/allowlist administrator screen.
4. **Quantity model:** keep Next.js micro-units and migrate Python float quantities with documented precision, or change the target model.
5. **Legacy modules:** implement active Entry/Delivery/PendingBill/FBM rental workflows or provide read-only migration/archive views.
6. **Root features:** keep root recovery/tenant routes disabled or implement target root recovery with secure operational procedures.
7. **Report scope:** port the full source control center/detail/exports or deliver a smaller management P&L with explicit limitations.
