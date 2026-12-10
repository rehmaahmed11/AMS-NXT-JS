# AMS v6 — Next.js Parity Assessment

> **Assessment target:** `rehmaahmed11/AMS-NXT-JS` at `2d63c9ad69ef235d3783b82528b18cede32e5018`.
>
> **Reference specification:** [`AMS_V6_RECURSIVE_PRD.md`](./AMS_V6_RECURSIVE_PRD.md), derived from Python AMS v6 commit `1a988fcec2ddee079f293157038f45a4a043ee89`.
>
> **Method:** direct inspection of current Next.js pages, server actions, Prisma schema, ledger/stock/sequence helpers, reports, tests and deployment configuration. Older high-level Next.js documentation was not treated as implementation evidence.

## 1. Executive assessment

### 1.1 Overall result

The Next.js application has a broad and coherent operational UI, but it is **not functionally equivalent** to Python AMS v6. It covers the main counter workflow and has useful schema scaffolding, while several accounting, inventory, permission and maintenance rules are missing or materially different.

The largest gaps are not cosmetic:

- Cloudflare D1 rejects every interactive Prisma transaction, so most accounting writes are blocked in the deployed target.
- The CSRF guard does not actually validate a submitted form token.
- P&L deducts discount from revenue that is already net of discount, includes unresolved-cost revenue and omits booking-supply revenue.
- Stock availability sums incompatible units; FIFO ignores issue date and ignores `allowShortfall`; returns create fresh layers instead of restoring original lots.
- Direct sales lack edit/rebuild/hard-delete/idempotency and create pending bills even for fully settled cash sales.
- GRN lacks Python’s multi-charge costing, recipient obligations, recosting and paid-charge safeguards, and it incorrectly pays expense charges immediately.
- A crafted private follow-up tab ID can expose notes because the page filters visible tabs but does not gate the note query by visibility.
- Daily close records differences but does not post the paired Counter Less/Excess transfers required to align account balances.
- Permissions, private follow-up, promises, Tasker gates, import/export and wipe behavior differ materially from the source.

### 1.2 What is already aligned

- Money is persisted as integer paisa and parsed with half-up rounding.
- Quantities use integer micro-units, avoiding SQLite float drift at the cost of a migration/precision decision.
- Booking creation does not move stock and is described as a liability rather than revenue.
- GRN creation avoids a `SupplierPayment` row, but incorrectly pays the expense charge immediately; this is not full source parity.
- Services do not consume stock in direct-sale posting.
- FIFO layers and stock movements exist, with proportional bag/weight costing.
- Public bill and client-ledger pages exist.
- Audit/activity/session/import/migration/Tasker/reconciliation tables provide useful groundwork.
- The UI separates sales, GRN, bookings, returns, accounts, collections, Tasker, stock, reports and administration.

### 1.3 Release recommendation

Do not treat the current Cloudflare deployment as a production accounting replacement. First resolve the P0 integrity/security items in §9, then implement the P1 document/accounting workflows. UI completeness is not evidence of accounting parity.

---

## 2. Evidence and inventory

### 2.1 Current Next.js inventory

| Surface | Count | Notes |
|---|---:|---|
| Page files | 55 | Includes login/setup/no-access and two public pages |
| API route handlers | 2 | `POST /api/login`, `POST /api/logout` |
| Server-action files | 15 | Includes `app/login/actions.ts` |
| Exported server actions | 61 | Excludes the two API route handlers |
| Prisma models | 107 | Includes audit, import, backup, compatibility and unused models |
| Module permission keys | 20 | `none/read/write`; ROOT and ADMIN implicitly write |
| Python reference route rules | 665 | Live Flask map; includes aliases and disabled compatibility routes |
| Python reference tables | 99 | Runtime SQLAlchemy inspection |
| Python reference non-API GET rules | 307 | 283 page records plus redirects/auxiliary routes |

### 2.1.1 Tracked requirement summary

The matrix in §4 tracks 225 requirements:

| Status | Count |
|---|---:|
| Implemented | 18 |
| Partial | 62 |
| Missing | 115 |
| Broken | 28 |
| Blocked | 1 |
| Disabled-by-design | 1 |

| Severity | Count |
|---|---:|
| P0 — Blocker | 26 |
| P1 — Critical | 108 |
| P2 — High | 61 |
| P3 — Medium | 12 |
| No severity (aligned/disabled) | 18 |

These counts measure source-derived requirements, not screens. One screen can satisfy several requirements or violate several at once.

### 2.2 Important current source files

| Area | Evidence |
|---|---|
| Prisma data model | `prisma/schema.prisma` |
| Database/D1 guard | `lib/db.ts` |
| Authentication/session | `lib/auth.ts`, `app/login/actions.ts`, `app/api/login/route.ts`, `app/api/logout/route.ts` |
| Authorization/CSRF | `lib/guard.ts`, `lib/perms.ts` |
| Money/quantity parsing | `lib/money.ts`, `lib/units.ts`, `lib/lines.ts` |
| Stock/FIFO | `lib/stock.ts` |
| Ledger/posting | `lib/ledger.ts` |
| Document numbering | `lib/seq.ts` |
| Backup | `lib/backup.ts` |
| Direct sale | `app/(app)/sales/actions.ts` |
| Booking | `app/(app)/bookings/actions.ts` |
| Return | `app/(app)/returns/actions.ts` |
| GRN/supplier payment | `app/(app)/grn/actions.ts` |
| Accounts/cash flow/loans | `app/(app)/accounts/actions.ts` |
| Daily close | `app/(app)/accounts/daily-close/actions.ts` |
| P&L | `app/(app)/reports/pnl/page.tsx` |
| Unified register | `app/(app)/reports/register/page.tsx` |
| Collections | `app/(app)/collections/actions.ts` and pages |
| Tasker | `app/(app)/tasker/actions.ts`, `page.tsx` |
| Admin/wipe | `app/(app)/admin/actions.ts`, `data/page.tsx`, `governance/page.tsx` |
| Deployment limitation | `lib/db.ts`, `TESTING.md` §6 |

### 2.3 Status vocabulary

| Status | Meaning |
|---|---|
| Implemented | Core source behavior is present in current code |
| Partial | Some behavior exists, but material rules/surfaces are absent |
| Missing | No active implementation found |
| Broken | Implementation exists but contradicts the required behavior |
| Blocked | Code exists but deployment/runtime prevents use |
| Disabled-by-design | Python compatibility surface intentionally disabled in single-store mode |
| Enhanced | Target behavior is additional and should be preserved |

---

## 3. Severity model

| Severity | Definition | Examples |
|---|---|---|
| **P0 — Blocker** | Data loss, security bypass or deployed write failure | D1 transactions, CSRF, incorrect P&L, stock/FIFO corruption |
| **P1 — Critical** | Core business workflow cannot faithfully complete | Sale edit/rebuild, GRN obligations, payment safeguards, returns |
| **P2 — High** | Important operational/reporting/control gap | Tasker gates, follow-up lifecycle, reconciliation, permissions |
| **P3 — Medium** | Secondary module or administrative gap | Notifications, scheduled backups, exports, sidebar settings |
| **P4 — Low** | Convenience/compatibility polish | Additional aliases, diagnostics, minor metadata |

A P0 item blocks production accounting use even if its screen renders successfully.

---

## 4. Requirements traceability matrix

### 4.1 Security, authentication and authorization

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| SEC-01 | 23 editable `can_*` flags | Partial | P1 | `lib/perms.ts` has 20 coarse module keys; no backdated-edit flag or fine-grained stock/history/report/directory flags. |
| SEC-02 | Admin/root bypass operational permissions | Partial | P2 | ROOT/ADMIN write everything, but Python Admin excludes root from strict admin blueprint routes; target conflates some policies. |
| SEC-03 | Operational APIs deny by default | Missing | P1 | Only login/logout APIs exist; no equivalent policy layer for future APIs. |
| SEC-04 | Accounts uses account OR payment permission | Missing | P1 | `writeUser("accounts")` and `writeUser("payments")` are separate; no OR semantics. |
| SEC-05 | Login throttling and blocked-attempt audit | Missing | P1 | `loginAction` has no IP/username throttle or 429 path. |
| SEC-06 | Session lifecycle, remember-me, safe next redirect | Partial | P2 | DB sessions and 12-hour expiry exist; no remember-me, configurable session policy, safe `next`, transient-retry behavior or activity close parity. |
| SEC-07 | Protect built-in admin/root and self-deactivation | Partial | P1 | Root edit/suspend and self-suspend are guarded; built-in admin/root recreation/deletion rules are not equivalent. |
| SEC-08 | Validate submitted CSRF token | Broken | P0 | `assertCsrf()` sets `formVal = cookieVal` for form posts, so comparison is cookie-to-itself. |
| SEC-09 | Atomic accounting writes on deployed runtime | Blocked | P0 | `lib/db.ts` throws for all interactive `$transaction` calls on D1; business actions depend on them. |
| SEC-10 | Structured accounting audit before/after/reason | Partial | P2 | `AccountingAuditLog` exists but most mutations write only generic `AuditLog` detail JSON. |
| SEC-11 | Public documents use deliberate scoped tokens | Partial | P1 | Public bill uses `/public/bill/[billNo]`; public client uses `/public/client/[id]`, not source token verification. |
| SEC-12 | Server-side authorization for every mutation | Partial | P1 | Most actions call `writeUser`/`adminUser`, but authorization is coarser than source and API/setup surfaces need review. |
| SEC-13 | Secret redaction in import diagnostics | Missing | P2 | No import diagnostic pipeline exists. |
| SEC-14 | Session suspension enforced immediately | Implemented | P2 | `getCurrentUser()` rejects inactive users and ended sessions. |

### 4.2 Numbering, pricing and units

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| NUM-01 | `SB-<NS>-<seq>` auto-bill namespaces | Missing | P1 | `nextDocNo()` creates `PREFIX-YYYY-000001`; source namespaces/starting sequence differ. |
| NUM-02 | Read-only next-number peek | Missing | P2 | No peek endpoint; numbering occurs only inside writes. |
| NUM-03 | Global bill conflict lookup and alias normalization | Missing | P1 | Explorer uses simple `contains`; no SB/MB/numeric/float/URL-decoded alias resolution. |
| NUM-04 | Collision-safe allocation under write lock | Partial | P1 | Local SQLite transaction/upsert helps; D1 path is blocked and no source-wide conflict reconciliation exists. |
| PRC-01 | Integer paisa with Decimal half-up boundaries | Implemented | — | `toPaisa`, `mulPaisa`, `rateFromAmount` use integer/BigInt arithmetic. |
| PRC-02 | Line gross rounded once | Implemented | — | `parseLines()` uses `mulPaisa(rate, qty)`. |
| PRC-03 | Largest-remainder document discount allocation | Partial | P1 | `allocateProportionally()` exists, but sale/booking line discounts are not persisted. |
| PRC-04 | Services excluded from discount unless all services | Missing | P1 | Header discount is clamped to subtotal; no service-aware allocation. |
| PRC-05 | Stored line discounts drive reports | Missing | P0 | `DirectSaleItem`/`BookingItem` lack discount fields; P&L uses header totals. |
| PRC-06 | Repeated discount names split by value | Missing | P3 | No repeated-discount model/UI. |
| UNT-01 | Explicit unit conversion before availability/costing | Broken | P0 | Sale preflight sums `qtyMicro` by material without converting BAGS/KG; convertible stock can be falsely rejected/accepted. |
| UNT-02 | Separate incompatible unit dimensions | Partial | P1 | `stockOnHand()` groups by material+unit, but sale preflight does not. |
| UNT-03 | Migrate Python float quantities without silent precision loss | Missing | P1 | Micro-unit model exists, but no migration specification/fixtures are present. |

### 4.3 Masters and directory

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| MAS-01 | Unique client code and valid category | Missing | P1 | `Client` has no code; category is optional and unvalidated. |
| MAS-02 | Duplicate client names merge into one financial identity | Missing | P1 | Balance is by client ID; duplicate names do not merge. |
| MAS-03 | Safe identity rename cascade and historic payment names | Missing | P2 | Rename updates master only; no historical label reconciliation. |
| MAS-04 | Client delete suspends; transfer paused | Partial | P2 | Toggle suspension exists; no delete/transfer workflow. |
| MAS-05 | Protect `General` client category and used categories | Missing | P2 | Only add/list category; no rename/toggle/delete/protection. |
| MAS-06 | Unique supplier names and GRN/IN rename cascade | Partial | P1 | Supplier name is not unique in schema/action; no cascade. |
| MAS-07 | Unique material/service names and codes | Partial | P1 | Material name duplicate check is case-sensitive; Service is separate; no code namespace. |
| MAS-08 | Material rename/merge historical label cascade | Missing | P2 | No merge/rename-label workflow. |
| MAS-09 | Open Cement requires KG and valid source link | Partial | P1 | `Material.sourceMaterialId`/bag fields exist; no server-side Open Cement validation. |
| MAS-10 | Service delete refused when history exists | Missing | P1 | Only toggle exists; delete is absent rather than guarded. |
| MAS-11 | Rent-like material migration to service | Missing | P3 | No migration action. |
| MAS-12 | Delivery-person rename cascades rent names | Missing | P2 | `DeliveryRent` has no historic driver-name snapshot/cascade. |
| MAS-13 | Opening-balance effective dates | Partial | P2 | Client/supplier/account opening dates exist and several balance helpers honor cutoffs; driver and loan paths do not fully honor effective dates. |

### 4.4 Direct sales

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| SAL-01 | Five normalized categories | Partial | P1 | CASH/CREDIT/OPEN_KHATA/BOOKING/MIXED exist, but booked/due splitting is not implemented. |
| SAL-02 | Keyless duplicate replay for 300 seconds | Missing | P1 | No fingerprint/idempotency table or replay window. |
| SAL-03 | FIFO reservation across lines | Partial | P1 | Lines consume sequentially in one local transaction; no source-equivalent expansion/reservation model. |
| SAL-04 | Booked vs chargeable quantity auto-split | Missing | P1 | Entire line is posted at entered rate and allocated if a booking item matches. |
| SAL-05 | Alternate material only for booked items | Missing | P1 | No alternate/booked-material fields or validation. |
| SAL-06 | Cash shortfall becomes ledger due | Missing | P1 | CASH forces `paidNow = total`; no shortfall/due workflow. |
| SAL-07 | Booking-only dispatch is zero-value fulfillment | Missing | P1 | Booking sale still posts entered line amounts. |
| SAL-08 | Edit with delivered-line safeguards | Missing | P1 | No sale edit action. |
| SAL-09 | Rebuild/hard-delete correction policy | Missing | P1 | Only void exists; no source rebuild or hard delete. |
| SAL-10 | Draft save/resume/delete | Partial | P2 | Save/delete and Data Lab list exist; no resume workflow. |
| SAL-11 | Pending bill outstanding formula and cash settlement | Broken | P0 | Every sale creates `PENDING` with full `totalPaisa`, including fully paid CASH sales. |
| SAL-12 | Pending-bill rebuild/replay | Missing | P1 | Receipts update sale due but do not rebuild pending bills. |
| SAL-13 | Finalized/day-closed guards | Missing | P1 | No period/day lock check in sale/payment mutations. |
| SAL-14 | Account/method validation | Missing | P1 | Account is required for payment, but method/account channel compatibility is not validated. |
| SAL-15 | Stock preflight with unit-aware availability | Broken | P0 | See UNT-01. |
| SAL-16 | Sale receipt posts exactly once | Partial | P1 | One `postMoney` call per successful invocation, but duplicate submissions can post again because there is no idempotency replay. |
| SAL-17 | Unpaid walk-in/Open Khata sale attaches to a financial identity | Broken | P1 | If no `clientId` exists, the action finds an Open Khata client only to pass validation, then leaves the sale and due unlinked to that client. |
| SAL-18 | Zero-rate direct goods retain COGS | Broken | P1 | `parseLines()` drops lines whose rate is zero, so the source's zero-price non-booking scenario cannot be posted. |
| SAL-19 | Service-only sale documents | Missing | P1 | `createSale()` requires at least one stock material and rejects service-only documents. |

### 4.5 Bookings

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| BKG-01 | Creation does not move stock or recognize revenue | Implemented | — | `createBooking()` writes booking/items and optional advance only. |
| BKG-02 | Advance is liability, not revenue | Implemented | — | Booking advance posts money with `sourceType: BOOKING`; P&L ignores booking advances. |
| BKG-03 | Persist line discounts | Missing | P1 | `BookingItem` has no discount fields. |
| BKG-04 | Paid Now synchronizes one linked transaction | Partial | P1 | One transaction is created on booking creation; no edit synchronization/revision. |
| BKG-05 | Fulfillment validates remaining quantity | Broken | P1 | Sale allocation increments `allocatedMicro` without checking booked/remaining quantity or material identity beyond first match. |
| BKG-06 | Preserve delivered-line identity on edit | Missing | P1 | No booking edit action. |
| BKG-07 | Recognize supplied quantity and cumulative discount in P&L | Missing | P0 | P&L queries only `DirectSale`; booking-supply revenue is omitted. |
| BKG-08 | Cancel/revert and refund advance once | Partial | P1 | Cancel refunds full advance once and blocks allocations; no revert/partial-delivery cancellation workflow. |
| BKG-09 | Booking outstanding/advance estimate | Missing | P2 | No source-equivalent outstanding-value projection. |
| BKG-10 | Service-only booking documents | Missing | P1 | `createBooking()` requires at least one stock material and rejects service-only bookings. |

### 4.6 Returns

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| RET-01 | Infer newest matching open source sale | Missing | P1 | `saleId` is optional; no inference. |
| RET-02 | Cap quantity by prior net returns | Missing | P0 | No source/prior-return quantity validation. |
| RET-03 | Return type immutable on edit | Missing | P2 | No return edit action. |
| RET-04 | Restore original FIFO lots proportionally | Broken | P0 | `restoreStock()` creates a new layer with `grnId/grnItemId = 0`. |
| RET-05 | Reverse original line discount share | Missing | P0 | No `discount_reversed` field or computation. |
| RET-06 | Settle source pending bill | Missing | P1 | Return does not update pending bills. |
| RET-07 | Separate credit, refund and waive-off | Partial | P1 | Return credit and optional refund are separate; waive-off is a separate collections action. |
| RET-08 | Walk-in client materialization | Missing | P2 | Cash refund requires registered client; no bill-based materialization. |
| RET-09 | Original unit cost fallback | Partial | P1 | Uses original sale item average cost when source is given; otherwise selling rate, which can invent cost. |

### 4.7 Payments, accounts and liquidity

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| PAY-01 | Idempotency key/payload hash | Missing | P1 | No payment idempotency fields/checks. |
| PAY-02 | Expected revision on edit | Missing | P1 | No payment edit/revision workflow. |
| PAY-03 | Account-method validation | Missing | P1 | Method is free text/default; no Cash→cash/bank rules. |
| PAY-04 | Finalized/day-closed guards | Missing | P1 | No period lock checks. |
| PAY-05 | Pending-bill rebuild after payment | Missing | P1 | `receiveOnSale` updates only sale paid/due. |
| PAY-06 | Controlled payment edit/delete via source module | Missing | P1 | Generic `voidPosting` can void account transactions without source-level safeguards. |
| PAY-07 | Liquidity validation | Partial | P1 | Cash account current-balance check exists; no as-of-date/open-period validation and bank overdraft policy differs. |
| PAY-08 | Refund liquidity | Partial | P1 | Refund uses `postMoney` cash guard; no source-specific refund caps/revisions. |
| PAY-09 | Accounting audit before/after | Partial | P2 | Generic audit only for most actions. |
| ACC-01 | Category → Subcategory → Account Type hierarchy | Missing | P1 | Account has `kind` and category only; no class hierarchy. |
| ACC-02 | Channels and active/inactive/archived states | Missing | P1 | Only CASH/BANK and boolean active. |
| ACC-03 | Conditional bank/wallet/linked-entity details | Missing | P2 | Only generic `number`. |
| ACC-04 | Reject reserved/legacy-loan accounts and self-transfers | Partial | P1 | Self-transfer is blocked; reserved-account rules are absent. |
| ACC-05 | Loan principal-only signed balance | Implemented | — | `loanBalance()` is opening + received − paid. |
| ACC-06 | Loan open-period/day and liquidity guards | Partial | P1 | Cash liquidity exists through posting; no period/day checks. |

### 4.8 GRN and supplier obligations

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| GRN-01 | GRN never pays supplier | Broken | P0 | `createGrn()` creates no `SupplierPayment`, but when an expense charge exists it immediately calls `postMoney(OUT, partyType: SUPPLIER, sourceType: GRN_EXPENSE)`. |
| GRN-02 | Supplier credit = material + selected supplier-billed charges | Broken | P0 | `Grn.totalPaisa = subtotal + landedCharge`; all landed charges increase payable, and expense charge is paid immediately to supplier. |
| GRN-03 | Separate material and expense obligations | Missing | P1 | One header total and optional `grnId` on supplier payment. |
| GRN-04 | Charge treatments INVENTORY/EXPENSE/NON_MATERIAL/UNTRACKED | Missing | P1 | `GrnCharge.kind` supports only LANDED/EXPENSE in the action. |
| GRN-05 | Allocation bases VALUE/QUANTITY/MANUAL | Missing | P1 | Landed charge always allocates proportionally by line value. |
| GRN-06 | Recipient payable for each charge | Missing | P1 | No recipient fields or recipient ledger. |
| GRN-07 | Recosting and sale-line re-average | Missing | P1 | No GRN edit/recost action. |
| GRN-08 | Paid-charge and billing-route safeguards | Missing | P1 | No charge payment linkage/validation. |
| GRN-09 | Supplier expense payment oldest-charge-first | Missing | P1 | No GRN expense payment action. |
| GRN-10 | Exact obligation or oldest-first split vouchers | Broken | P1 | `paySupplier()` accepts arbitrary amount and optional GRN; no obligation allocation. |
| GRN-11 | Excess requires explicit advance | Implemented | — | `paySupplier()` rejects non-advance over-settlement; advances allocate oldest-first to later GRNs without new cash. |
| GRN-12 | Services/Open Cement rejected | Partial | P1 | Action requires active material but no service/Open Cement type check. |
| GRN-13 | Legacy landed-rate fallback | Missing | P2 | No legacy costing mode. |
| GRN-14 | GRN consumption read-only projection | Missing | P2 | No consumption report/API. |
| GRN-15 | Void reverses stock/expense once | Partial | P1 | Void exists, blocks consumed lots and voids expense posting; no obligation/payment safeguards. |

### 4.9 Inventory, FIFO and conversion

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| INV-01 | Closing = opening + IN − OUT | Partial | P1 | Movement sums exist, but opening stock/unit reconciliation is not source-equivalent. |
| INV-02 | Front FIFO lot valuation | Missing | P2 | No authoritative current-stock valuation report. |
| INV-03 | Physical differences create SA adjustments | Partial | P1 | Adjustment action exists; no physical-count workflow or immutable difference history. |
| INV-04 | Dated FIFO excludes future layers | Broken | P0 | `consumeFifo()` filters only material/remaining and orders by date; it does not filter `createdAt <= issue date`. |
| INV-05 | `allowShortfall` enforced | Broken | P0 | Argument is accepted but unused; shortfall is always reported after partial issue. |
| INV-06 | Recorded allocations authoritative | Partial | P1 | Layers are mutated, but there is no immutable sale-to-lot allocation table equivalent to Python `GRNAllocation`. |
| INV-07 | Missing cost visible and excluded from profit | Broken | P0 | P&L includes sale revenue even when `costPaisa = 0`; warning only. |
| INV-08 | Returns restore original lots | Broken | P0 | See RET-04. |
| INV-09 | Cement conversion requires explicit Open Cement link | Partial | P1 | Converts source material into KG of same material; no required linked destination Open Cement. |
| INV-10 | Conversion idempotency | Missing | P1 | No idempotency key/replay. |
| INV-11 | Conversion reversal with remaining-produced guard | Missing | P1 | No reversal action/status. |
| INV-12 | Cost conservation | Implemented | — | Conversion sets cost in/out equal and aborts if paisa difference >1. |
| INV-13 | GRN consumption statuses/bands | Missing | P2 | No projection. |

### 4.10 Delivery rent and driver payments

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| DEL-01 | Driver balance = opening + rent − settlements | Implemented | — | `driverBalanceTx()` applies the opening-date cutoff and subtracts active payments and waive-offs. |
| DEL-02 | Rent grouping/per-allocation/per-driver payments | Partial | P2 | Per-driver rent and FIFO allocations exist; there is no multi-rent grouping workflow. |
| DEL-03 | FIFO payment allocations | Implemented | — | `DriverPaymentAllocation` and `allocateDriverSettlementTx()` settle opening balance and rents oldest-first. |
| DEL-04 | Idempotency/revision/liquidity/period guards | Partial | P1 | Replay, revision, void and liquidity guards exist; dedicated accounting-period locks are still absent. |
| DEL-05 | Waive-off cannot create credit | Implemented | — | Driver waive-offs are capped at the outstanding obligation and allocated FIFO. |
| DEL-06 | Payment edit/void/delete reversal | Implemented | — | Payment revision voids the old cash posting and allocations before posting the replacement; void restores obligations. |
| DEL-07 | Driver waive-off P&L gain | Implemented | — | `lib/pnl.ts` includes active driver waive-offs as a non-cash gain. |

### 4.11 Cash flow and reconciliation

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| CSH-01 | Cash flow derives every cash/bank account transaction | Missing | P1 | Page lists only `CashFlowEntry`; sales/receipts/transfers/GRN payments are absent. |
| CSH-02 | Cash-to-cash transfer handling | Partial | P1 | Transfers post two account transactions; cash-flow report does not derive/classify them. |
| CSH-03 | Running balances include transfers | Implemented | — | `accountBalance()` sums all active account transactions. |
| CSH-04 | Company KPIs exclude transfers | Missing | P2 | No source-equivalent KPI projection. |
| CSH-05 | Reconciliation corrections remain in balance but not in/out KPIs | Missing | P2 | No derived cash-flow classification. |
| CSH-06 | Category/subcategory/party metadata CRUD | Partial | P2 | Category add and master add exist; edit/toggle/delete/validation are absent. |
| REC-01 | Period account reconciliation history | Partial | P2 | `AccountReconciliation` rows are created; no adjustment posting/history detail workflow. |
| REC-02 | Daily physical count difference history | Partial | P1 | Positions/differences exist, but `closeDay()` can create repeated difference rows on re-close. |
| REC-03 | Paired Counter Less/Excess transfers | Broken | P0 | `resolveDifference()` posts one ordinary IN/OUT to the counted account; total balances change and reserved counter accounts are not used. |
| REC-04 | Daily close aligns account to counted cash | Broken | P0 | No paired posting/resynchronization. |
| REC-05 | Idempotent daily posting/reversal | Partial | P1 | Status guard helps; no paired posting identity or reversal workflow. |
| REC-06 | Locked days freeze counts | Partial | P1 | `closeDay()` checks `CashDayLock`, but position itself is not consistently locked/guarded. |
| REC-07 | Late changes resynchronize later saved/locked days | Missing | P1 | No resynchronization service. |
| REC-08 | Unlock preserves counts/postings | Missing | P2 | No unlock action. |
| REC-09 | Wipe reverses daily postings before deletion | Missing | P1 | Wipe does not delete/reverse daily reconciliation tables. |

### 4.12 Ledgers and receivables

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| LED-01 | Sign conventions | Implemented | — | Client positive = owes business; supplier/driver positive = business owes. |
| LED-02 | Derived pending bills excluded from obligations | Partial | P1 | `clientBalance()` does not add pending bills, which avoids double count but also means pending-bill-only obligations are absent. |
| LED-03 | FIFO external credits allocate remaining bills | Missing | P1 | Receipts update a sale due directly; no obligation allocation ledger. |
| LED-04 | Supplier material and expense payable rows separated | Missing | P1 | Supplier balance uses GRN header total minus payments. |
| LED-05 | Legacy paid amounts only without canonical payment | Missing | P2 | No legacy/canonical deduplication. |
| LED-06 | Recipient-party and unassigned legacy-charge buckets | Missing | P1 | No recipient payable projection. |
| LED-07 | Client current payables/detail/export | Partial | P2 | Receivables list exists; no source-equivalent current-payables API/detail/export. |
| LED-08 | Booking undelivered value outside ordinary receivable | Missing | P2 | Booking value is not included in client net position. |
| LED-09 | Public live client ledger | Partial | P1 | Public page exists by numeric ID without token/QR verification. |

### 4.13 P&L, explorer and reports

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| PNL-01 | Direct sales recognized on sale date net of line discount | Partial | P0 | Sale-date revenue exists, but line discounts are not stored and header discount handling is wrong. |
| PNL-02 | Booking revenue only on supplied quantity | Missing | P0 | P&L ignores bookings/allocations entirely. |
| PNL-03 | Gross − discounts = net | Broken | P0 | `revenue` sums `totalPaisa` (already subtotal − discount + freight), then statement deducts discount again. |
| PNL-04 | Unresolved-cost revenue excluded from net profit | Broken | P0 | Revenue remains included; zero cost inflates profit. |
| PNL-05 | Formula check/difference to paisa | Missing | P1 | No formula check or authoritative row projection. |
| PNL-06 | Returns reverse original net revenue/cost | Broken | P0 | Return credit subtracts full return total; original discount share and original lots are not reversed correctly. |
| PNL-07 | Service return preserves original delivery cost | Missing | P1 | No source service/delivery-cost chain. |
| PNL-08 | GRN expense recognized once at receipt | Partial | P1 | `grnExpense` is deducted, but GRN action also pays the charge immediately; purchase/expense semantics differ. |
| PNL-09 | Waive-offs as losses | Missing | P1 | P&L note says waive-offs are not deducted; source treats them as losses. |
| PNL-10 | Driver waive-offs as gains | Missing | P2 | No representation. |
| PNL-11 | Stock loss/surplus with evidence | Missing | P1 | Adjustments are not in P&L. |
| PNL-12 | Standalone drawer expense once; mirrors excluded | Missing | P2 | No FBM drawer projection. |
| PNL-13 | Loans/transfers/settlements excluded from P&L | Partial | P1 | P&L uses only CashFlowEntry and GRN expense, so many settlements are excluded by omission rather than source identity. |
| PNL-14 | Expenditures vs loss-making entries mutually exclusive | Missing | P2 | No separate loss/expenditure buckets. |
| PNL-15 | Recorded-cost vs estimated-cost profit | Missing | P2 | Only a zero-cost movement count. |
| PNL-16 | Period presets and previous-period comparison | Missing | P2 | Only custom from/to, default current month. |
| PNL-17 | Client/material/supplier/category/GRN/status filters | Missing | P2 | No P&L filters beyond dates. |
| PNL-18 | Sorting/pagination do not alter totals | Missing | P3 | No paginated P&L explorer. |
| PNL-19 | Transaction detail with audit/payment/archive evidence | Missing | P2 | Sale/GRN detail pages exist but not source-equivalent P&L transaction trace. |
| PNL-20 | Current financial position section | Missing | P2 | No receivables/payables/open-booking/current-stock position in P&L. |
| PNL-21 | Excel/PDF report exports | Missing | P2 | No report export routes. |
| RPT-01 | Unified register shows cash movements only | Broken | P1 | Register mixes sale totals, GRN obligations, supplier payments, returns, booking advances and manual postings, then sums them as money in/out. |
| RPT-02 | Explorer traces all relevant modules | Partial | P2 | Only sales and GRNs; no payments, returns, bookings, invoices, allocations or audit. |
| RPT-03 | System consistency checks/rebuild | Missing | P1 | No missing-pending/receivable/orphan/stock/payables checks. |
| RPT-04 | Account register CSV export | Missing | P3 | No export route. |
| RPT-05 | Margin by material | Implemented | — | Present for direct-sale items, but inherits revenue/cost gaps. |

### 4.14 Tasker, follow-up and promises

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| TSK-01 | NEW → NOTED → LOADED → DISPATCHED → DELIVERED | Implemented | — | Fixed transition map in actions. |
| TSK-02 | Any signed-in user may advance; admin/root manage | Partial | P2 | Requires `tasker` write permission, not merely authentication; admin create/cancel/delete checks exist. |
| TSK-03 | Deadline alarms and interpolated plans | Partial | P2 | Delivery overdue display exists; no note alarm transitions or one-third/two-thirds plan. |
| TSK-04 | Open in Sale only when DELIVERED + sales permission | Broken | P1 | Link appears during LOADED, before delivery, and does not check `can_manage_sales`. |
| TSK-05 | Open in Sale writes SALE_OPEN and no business effects | Partial | P1 | Link itself posts nothing, but no SALE_OPEN event/snapshot is written and Sales does not consume task snapshots. |
| TSK-06 | Auto-clean closed tasks, throttled 300s | Missing | P3 | No cleanup worker. |
| TSK-07 | Client/item snapshots survive master changes | Missing | P2 | Tasker uses live client/material IDs only. |
| TSK-08 | Admin deadline reset | Partial | P2 | Action exists but lacks admin-only check. |
| FUP-01 | Strict person-specific allowlist | Broken | P1 | Any collections user can create a private tab for themselves; root/admin bypass differs from source. |
| FUP-02 | Starter tabs seeded only when empty | Missing | P3 | No seed behavior. |
| FUP-03 | List/free entry modes and tab isolation | Partial | P2 | Notes are tab-scoped, but no list/free mode. |
| FUP-04 | Required client/subject/future follow-up deadline | Missing | P1 | Only body is required; no subject/deadline fields. |
| FUP-05 | Snooze/done/reopen/missed reason/permanent number | Missing | P2 | No lifecycle actions/fields. |
| FUP-06 | Overdue alarm transition history | Missing | P2 | Generic events only; no overdue state. |
| FUP-07 | Last-tab protection and forced populated-tab delete | Missing | P2 | No tab deletion action. |
| FUP-08 | Unknown/inaccessible tab fails closed | Broken | P0 | The requested tab ID is used to query notes even when that tab is absent from `visibleTabs`; a crafted private-tab ID can expose notes. |
| FUP-09 | Note deletion respects tab privacy | Broken | P1 | `deleteFollowupNote()` checks note ownership/admin/root but not private-tab allowlist. |
| PRO-01 | Promises never alter ledgers | Implemented | — | Actions write promise/event/audit only. |
| PRO-02 | Client, supplier and party promises | Missing | P2 | `PaymentPromise` is client-only. |
| PRO-03 | Future naive Pakistan-time due validation | Missing | P2 | Date input accepts today/past; no PK timezone validation. |
| PRO-04 | Admin/root create and reschedule | Broken | P1 | Any collections writer can create; no reschedule action. |
| PRO-05 | Any authenticated user can complete pending | Partial | P2 | Requires collections write, not any authenticated user. |
| PRO-06 | Supplier/party promised totals in search | Missing | P3 | No search API/totals. |

### 4.15 Import, export, administration and operations

| ID | Requirement | Status | Severity | Current evidence / gap |
|---|---|---|---|---|
| IMP-01 | Admin-only import/export | Missing | P1 | Data Lab is read-only counts/history; no import/export actions. |
| IMP-02 | Strict all-or-nothing full raw XLSX | Missing | P1 | No workbook engine. |
| IMP-03 | Upload/job/progress/ETA/cancel/history | Missing | P2 | Models are simplified and no workflow exists. |
| IMP-04 | Artifact cleanup only after integrity success | Missing | P2 | No artifact lifecycle. |
| IMP-05 | Full DB import with integrity/FK/count verification | Missing | P1 | No restore/import tool. |
| IMP-06 | Legacy migration preview/dry-run/error workbook | Missing | P2 | Models/list only. |
| IMP-07 | CSV/XLSX/PDF operational exports | Missing | P2 | Data Lab suggests browser print/SQLite pull; no server exports. |
| ADM-01 | Company settings including Urdu/public origin/negative stock | Partial | P2 | Many target settings exist; Urdu proprietor/note and strict public-origin normalization are absent. |
| ADM-02 | User permission administration | Partial | P1 | Coarse module permissions; no source flags/backdated restriction. |
| ADM-03 | Notifications/reminders/contact history | Missing | P2 | Follow-up reminders table exists but no notification module. |
| ADM-04 | Consolidated logs/downloads | Partial | P2 | Governance shows audit/activity/sessions; no text/range filters or log download. |
| ADM-05 | Verified backup/restore | Broken | P0 | `createBackup()` hard-codes `prisma/ams.db`, not `DATABASE_URL`; no verification/restore drill; unsuitable for D1. |
| ADM-06 | Scheduled daily backup/email/retention | Missing | P3 | Settings/history models exist; no scheduler/actions. |
| ADM-07 | Classified wipe with preserved tables/FK verification | Broken | P0 | Wipe deletes a short hard-coded list, keeps masters, omits many business/activity/import tables and has no post-verify/unknown-table guard. |
| ADM-08 | Pre-wipe backup policy | Partial | P2 | Target always snapshots first, which is safer than the source’s currently disabled automatic backup, but the backup path/verification defects make the guarantee incomplete. |
| ADM-09 | Purge legacy void/cancel leftovers | Missing | P1 | No purge action. |
| ADM-10 | ERP consistency rebuild | Missing | P1 | No rebuild action. |
| ADM-11 | Accounts emergency wipe | Missing | P1 | No domain wipe/confirmation/mutex/post-verify. |
| ADM-12 | Sidebar settings/reset | Missing | P3 | Schema exists; no settings page/actions. |
| ADM-13 | Terms and conditions management | Partial | P3 | Master add exists; no edit/toggle/delete. |
| ADM-14 | Root recovery/tenant routes | Disabled-by-design | — | Correctly not active in single-store product; do not implement as normal features. |
| ADM-15 | Data Lab staging/diagnostics | Partial | P2 | Counts/history only; no reconciliation basket/bill correction/legacy import workflow. |
| OPS-01 | Presence/idle/page visibility | Missing | P3 | Session last-seen exists; no heartbeat/state endpoints. |
| OPS-02 | Activity event detail/before-after/changed JSON | Partial | P3 | `ActivityEvent` model exists but login writes only generic audit/session; no comprehensive event pipeline. |

---

## 5. Route parity matrix

Counts below are Python live **route rules**, not unique screens. Duplicate counts of two usually indicate legacy/current aliases. The current Next.js route count is page-based; server actions are not URL routes.

### 5.1 Python route families vs current Next.js

| Python family | Rules | Current Next.js surface | Status |
|---|---:|---|---|
| `accounts` | 67 | `/accounts`, `/accounts/payments`, `/accounts/transfers`, `/accounts/cashflow`, `/accounts/loans`, `/accounts/ledger/[id]` | Partial |
| `api` | 46 | `/api/login`, `/api/logout` only | Missing |
| `import_export` | 33 | `/admin/data` read-only history | Missing |
| `settings` | 28 | `/admin/settings`, `/admin/users`, `/admin/governance` | Partial |
| `notifications` | 26 | None | Missing |
| `tenants` | 20 | None | Disabled-by-design |
| `inventory` | 17 | `/stock`, `/stock/movements`, `/stock/adjustments`, `/stock/conversion` | Partial |
| `tasker` | 15 | `/tasker` | Partial |
| `client-follow-up` | 14 | `/collections/followup` | Partial/Broken |
| `legacy-migration` | 14 | `/admin/data` history only | Missing |
| `root` | 14 | None | Disabled-by-design |
| `services` | 14 | `/materials/services` | Partial |
| `client-ledger` | 11 | `/clients/[id]`, `/public/client/[id]` | Partial |
| `cash_flow` | 10 | `/accounts/cashflow` | Partial |
| `delivery_rents` | 10 | `/delivery-persons` | Partial |
| `direct_sales` | 10 | `/sales`, `/sales/new`, `/sales/[id]` | Partial |
| `admin` | 8 | `/admin/*` | Partial |
| `delivery_persons` | 8 | `/delivery-persons` | Partial |
| `payment-promises` | 8 | `/collections/promises` | Partial |
| `profit_reports` | 8 | `/reports/pnl` | Partial/Broken |
| `logs` | 7 | `/admin/governance` | Partial |
| `clients` | 6 | `/clients`, `/clients/new`, `/clients/[id]`, `/clients/categories` | Partial |
| `daily_reconciliation` | 6 | `/accounts/daily-close` | Broken |
| `edit_bill` | 6 | None | Missing |
| `material_categories` | 6 | `/materials/categories` | Partial |
| `materials` | 6 | `/materials` | Partial |
| `bookings` | 4 | `/bookings`, `/bookings/new`, `/bookings/[id]` | Partial |
| `cash_flow_differences` | 4 | `/accounts/daily-close` | Partial |
| `client_ledger_qr` | 4 | Public client page; QR helper exists | Partial |
| `data_lab` | 4 | `/admin/data` | Partial |
| `debug` | 4 | None | Missing |
| `delivery_person_payments` | 4 | `/delivery-persons` | Partial |
| `ledger` | 4 | `/reports/ledgers`, party detail pages | Partial |
| `pending_bills` | 4 | `/bills` | Partial/Broken |
| `verify` | 4 | `/bills/[id]`, `/public/bill/[billNo]` | Partial |
| `b` | 3 | `/public/bill/[billNo]` | Partial |
| `delivery_person_ledger` | 3 | `/delivery-persons` | Partial |
| `grn` | 2 | `/grn`, `/grn/new`, `/grn/[id]`, `/grn/payables` | Partial |
| `material_returns` | 2 | `/returns`, `/returns/new` | Partial |
| `payments` | 2 | `/accounts/payments`, sale receipt | Partial |
| `suppliers` | 2 | `/suppliers`, `/suppliers/new`, `/suppliers/[id]` | Partial |
| `system_report` | 2 | None | Missing |
| `delete_all_data` | 2 | `/admin/governance` wipe | Broken |
| `delete_selected_data` | 2 | None | Missing |
| `data_wipe_preview` | 2 | None | Missing |
| `fix_system_issues` | 2 | None | Missing |
| `reconcile_data` | 2 | `/accounts` reconciliation | Partial |
| `current_payables` | 2 | `/collections/receivables` | Partial |
| `unpaid_transactions` | 1 | `/collections/receivables` | Partial |
| `financial_details` | 2 | Party detail pages | Partial |
| `financial_ledger` | 2 | `/reports/ledgers` | Partial |
| `financial_tracker` | 2 | None | Missing |
| `decision_ledger` | 2 | None | Missing |
| `material_ledger` | 2 | `/stock/movements` | Partial |
| `lost_ledger` | 2 | `/stock/adjustments` | Partial |
| `stock_summary` | 2 | `/stock` | Partial |
| `daily_transactions` | 2 | `/stock/movements` | Partial |
| `dispatching` | 2 | Tasker/Sales | Partial |
| `mixed_transactions` | 2 | Sales category only | Missing |
| `tracking` | 2 | Tasker | Partial |
| `client_booking_cancel` / revert | 4 | Booking cancel only | Partial |
| `client_opening_balance` | 2 | Master forms | Partial |
| `delivery_person_opening_balance` | 2 | Driver form | Partial |
| `supplier_opening_balance` | 2 | Supplier form | Partial |
| `shift_*` / `reclaim_*` | multiple | None | Missing |
| `download_*` / `export_*` | multiple | None | Missing |
| `view_bill*` / `download_invoice` | multiple | Bill/public pages | Partial |
| `add_*` / `edit_*` / `delete_*` legacy aliases | multiple | Server actions/pages | Partial |
| `login` / `logout` | 4 | Login page/action + API | Partial |
| `change_password` | 2 | None | Missing |
| `activity_heartbeat` / `activity_state` | 2 | None | Missing |
| `ui_theme_preference_api` | 1 | UI theme only | Missing |
| `generate_dummy_data` | 2 | Seed script only | Missing |
| `admin_accounts_domain_wipe` | 1 | None | Missing |
| `admin_rebuild_erp_consistency` | 1 | None | Missing |

### 5.2 Current Next.js pages

| Route | Purpose | Parity note |
|---|---|---|
| `/` | Dashboard | Simplified management view |
| `/login`, `/setup` | Authentication/setup | No throttling/remember/recovery parity |
| `/no-access` | Denied access | Present |
| `/clients`, `/clients/new`, `/clients/[id]`, `/clients/categories` | Client directory/ledger | No code/identity merge/category protection |
| `/suppliers`, `/suppliers/new`, `/suppliers/[id]` | Supplier directory/ledger | No split obligations/rename cascade |
| `/materials`, `/materials/categories`, `/materials/services` | Materials/services | No merge/migration/delete-history guard |
| `/delivery-persons` | Drivers/rent/payments | No allocation/revision/waive-off |
| `/grn`, `/grn/new`, `/grn/[id]`, `/grn/payables` | Purchasing/payables | Simplified charges/obligations |
| `/sales`, `/sales/new`, `/sales/[id]` | Direct sales | No edit/rebuild/hard delete |
| `/bookings`, `/bookings/new`, `/bookings/[id]` | Bookings | No edit/line discounts/fulfillment caps |
| `/returns`, `/returns/new` | Returns | No source inference/caps/original lots |
| `/bills`, `/bills/[id]` | Pending bills | Cash bills incorrectly pending |
| `/stock`, `/stock/movements`, `/stock/adjustments`, `/stock/conversion` | Inventory | FIFO/conversion gaps |
| `/accounts`, `/accounts/payments`, `/accounts/transfers`, `/accounts/cashflow`, `/accounts/loans`, `/accounts/ledger/[id]` | Money | Simplified hierarchy/cash flow |
| `/accounts/daily-close` | Daily reconciliation | Paired posting missing |
| `/collections/receivables`, `/collections/promises`, `/collections/followup` | Collections | Lifecycle/permission gaps |
| `/reports/pnl`, `/reports/register`, `/reports/explorer`, `/reports/ledgers` | Reports | P&L/register correctness gaps |
| `/tasker` | Dispatch board | Gate/alarm/snapshot gaps |
| `/admin/users`, `/admin/settings`, `/admin/masters`, `/admin/data`, `/admin/governance` | Administration | Import/backup/wipe gaps |
| `/public/bill/[billNo]`, `/public/client/[id]` | Public disclosure | No source token verification |

---

## 6. Server-action parity matrix

There are 61 exported actions in 15 `actions.ts` files. The two API route POST handlers are listed separately.

| File | Count | Exported actions | Material missing counterparts |
|---|---:|---|---|
| `app/login/actions.ts` | 2 | `loginAction`, `bootstrapAdmin` | Throttle, remember-me, safe next, password change, recovery |
| `app/(app)/clients/actions.ts` | 3 | `saveClient`, `toggleClient`, `saveClientCategory` | Delete/suspend policy, code, merge, category rename/toggle/delete |
| `app/(app)/suppliers/actions.ts` | 2 | `saveSupplier`, `toggleSupplier` | Unique name, rename cascade, ledger shift/reclaim, hard-delete guard |
| `app/(app)/materials/actions.ts` | 5 | `saveMaterial`, `toggleMaterial`, `saveMaterialCategory`, `saveService`, `toggleService` | Merge, code namespace, service migrate/delete guard, Open Cement validation |
| `app/(app)/delivery-persons/actions.ts` | 3 | `saveDriver`, `saveDriverRent`, `payDriver` | Allocation, edit/void/delete, waive-off, revisions |
| `app/(app)/grn/actions.ts` | 4 | `createGrn`, `voidGrn`, `paySupplier`, `voidSupplierPayment` | Edit/recost, charge treatments, recipient obligations, expense payments, obligation routing |
| `app/(app)/sales/actions.ts` | 5 | `createSale`, `voidSale`, `receiveOnSale`, `saveDraft`, `deleteDraft` | Edit, rebuild, hard delete, idempotency, booked/chargeable split, alternate material |
| `app/(app)/bookings/actions.ts` | 2 | `createBooking`, `cancelBooking` | Edit, line discount, paid-now sync, revert, fulfillment validation |
| `app/(app)/returns/actions.ts` | 1 | `createReturn` | Edit/void/delete, inference, caps, discount reversal, original-lot restore |
| `app/(app)/stock/actions.ts` | 2 | `createAdjustment`, `convertBagsToKg` | Physical count, conversion idempotency/reversal, linked Open Cement |
| `app/(app)/accounts/actions.ts` | 11 | `saveAccount`, `toggleAccount`, `transferMoney`, `manualPosting`, `voidPosting`, `reconcileAccount`, `saveCashFlowCategory`, `postCashFlow`, `voidCashFlow`, `saveLoanParty`, `addLoanMovement` | Hierarchy/channels, controlled payment edit/delete, period guards, category CRUD, cash-flow derivation |
| `app/(app)/accounts/daily-close/actions.ts` | 3 | `closeDay`, `resolveDifference`, `lockDay` | Paired counter postings, resync, unlock, reverse/delete |
| `app/(app)/collections/actions.ts` | 6 | `createPromise`, `resolvePromise`, `waiveOff`, `createFollowupTab`, `addFollowupNote`, `deleteFollowupNote` | Supplier promises, reschedule, full follow-up lifecycle, tab guards |
| `app/(app)/tasker/actions.ts` | 5 | `createTask`, `advanceTask`, `cancelTask`, `deleteTask`, `resetDeadline` | Reopen, SALE_OPEN event/snapshots, auto-clean, admin reset guard |
| `app/(app)/admin/actions.ts` | 7 | `saveUser`, `toggleUser`, `toggleReadOnly`, `saveSettings`, `saveMasters`, `takeSnapshot`, `wipeOperationalData` | Fine permissions, backup verification/restore, classified wipe, purge/rebuild/domain wipe |
| **Total** | **61** | | |

| API route | Method | Parity note |
|---|---|---|
| `/api/login` | POST | Separate from `loginAction`; review for consistent throttling/session/CSRF policy |
| `/api/logout` | POST | Session close exists; activity/session bookkeeping parity should be verified |

---

## 7. Schema parity matrix

### 7.1 Logical model assessment

The source has 99 tables and the target has 107 models, but the counts are not evidence of near-parity. After normalizing naming and aliases:

- Python `payment` has **no dedicated target model**; target represents money in `AccountTransaction` and sale/supplier/driver rows.
- Python `entry` has **no dedicated target model**; target uses `StockMovement`.
- Python `migration_history` has no direct target model; target has `SchemaVersion` and migration run tables.
- Target `StockMovement` is a new consolidated stock ledger.
- Target `Session` corresponds to Python `user_login_session`.
- Many matching models are only structural placeholders with materially fewer fields or no workflow.

### 7.2 Domain schema gaps

| Domain | Python evidence | Target gap |
|---|---|---|
| Accounts | Channel, account status, class category/subcategory/type, bank/wallet/linked entity, revision, notes | Only `kind`, `number`, category, opening balance and active flag |
| Account transactions | From/to accounts, minor amount, entry sequence, reconciliation, idempotency, reason, void actor/time, GRN/party metadata | Single account + direction; no idempotency/reconciliation/revision/void actor |
| Client payments | Dedicated `Payment` with source links, bill aliases, method/account, idempotency hash, revision, discount | No `Payment` model; controlled payment lifecycle cannot be represented faithfully |
| Direct sale items | Booked material, alternate flag, source module/table/id, bill aliases, line-level report metadata | Only material/qty/rate/amount/cost |
| Booking items | Discount, discount reason, cancelled quantity | No line discount/cancel quantity |
| Returns | Return type, source bill, payment link, void-with-sale, line discount reversed/rent rate | No return type/source bill/discount reversal |
| GRN | Costing mode, supplier material/landed/expense minor totals, allocation default, revision, cancel metadata, tax/discount/adjustment/legacy fields | Header subtotal/landed/expense/total only |
| GRN items | Base/allocated/landed minor amounts, allocation basis, cost revision | Only supplier rate and landed unit rate |
| GRN charges | Type, recipient, declared status, treatment, supplier inclusion, allocation basis/JSON, legacy mirror, revision | Only LANDED/EXPENSE kind, label, amount, account, paid flag, tx |
| GRN allocations | Links to sale/sale item/GRN item with qty/cost rate/void | Target layer is stock-on-hand only; no immutable issue allocation |
| Supplier payments | Canonical obligation routing, idempotency/revision/accounting links | Free-form supplier + optional GRN |
| Driver payments | Allocation/revision/idempotency/waive-off/accounting links | Basic payment row |
| Cash flow | Direction, destination account, party type/name, reference, source link, idempotency, revision, void metadata | Basic entry + account tx link |
| Daily reconciliation | Opening/in/out/transfer totals, expected/count/difference, posted/resolved tx pairs, resolution metadata | Position has expected/count/difference; difference has some tx links but no paired-posting workflow |
| Cement conversion | Reference, source/destination materials and units, source/dest stock after, source entries, status/reversal/idempotency | Same-material conversion with cost totals only |
| Payment promises | Party name/type, completed actor/time | Client-only |
| Follow-up tabs/notes | Entry mode, owner/private policy, note subject/details/follow-up time/status/snooze/missed reason/permanent number/overdue state | Basic private tab + body/outcome |
| Import upload/jobs | UUID/stored filename/size/upload actor/status; job progress/ETA/stats/history | Simplified counts/status |
| Settings | Urdu proprietor/note, email/tax/prefix/theme, Google credentials, reconciliation accounts, public origin | Target has useful bill fields but lacks source settings and adds `sessionHours`/`requireCsrf` that code does not consistently honor |
| Audit | Structured accounting before/after/amount/account/party/reason/IP/session | Generic audit detail JSON; structured model is underused |

### 7.3 Table-name mapping appendix

The appendix maps every Python table to the closest Prisma model. “Mapped” means a logical counterpart exists, not that columns or behavior are equivalent.

| `account` | `Account` | Mapped — Simplified: no channel/status/class hierarchy/wallet/linked-entity/revision fields. |
| `account_category` | `AccountCategory` | Mapped — category CRUD/protection workflow is partial. |
| `account_reconciliation` | `AccountReconciliation` | Mapped — Simplified: no previous-reconciliation/adjustment-transaction chain. |
| `account_transaction` | `AccountTransaction` | Mapped — Simplified: single account/direction; no from/to, idempotency, reconciliation or revision. |
| `accounting_audit_log` | `AccountingAuditLog` | Mapped — Underused; most actions write generic AuditLog instead. |
| `activity_event` | `ActivityEvent` | Mapped — comprehensive event/before-after pipeline is absent. |
| `activity_session` | `ActivitySession` | Mapped — no presence/idle/page-visibility heartbeat parity. |
| `audit_log` | `AuditLog` | Mapped — generic detail JSON rather than full structured accounting audit. |
| `bill_counter` | `BillCounter` | Mapped — Different numbering format and collision semantics. |
| `booking` | `Booking` | Mapped — Simplified: no line-discount/revision/cancel/advance-sync lifecycle. |
| `booking_allocation` | `BookingAllocation` | Mapped — Simplified: no source sale-item identity or immutable allocation history. |
| `booking_allocation_repair_archive` | `BookingAllocationRepairArchive` | Mapped — no repair/rebuild workflow uses it. |
| `booking_item` | `BookingItem` | Mapped — Simplified: no discount, discount reason or cancelled quantity. |
| `cash_day_account_position` | `CashDayAccountPosition` | Mapped — Simplified: no opening/in/out/transfer totals or full lock metadata. |
| `cash_day_difference` | `CashDayDifference` | Mapped — Simplified: some posting links exist, but no paired counter-account workflow. |
| `cash_day_lock` | `CashDayLock` | Mapped — Simplified: no total expected/count/difference/posted totals. |
| `cash_day_shift_close` | `CashDayShiftClose` | Mapped — no shift-close workflow. |
| `cash_day_shift_close_position` | `CashDayShiftClosePosition` | Mapped — no shift-close workflow. |
| `cash_flow_category` | `CashFlowCategory` | Mapped — CRUD/validation is partial. |
| `cash_flow_difference_adjustment` | `CashFlowDifferenceAdjustment` | Mapped — no active workflow. |
| `cash_flow_entry` | `CashFlowEntry` | Mapped — Simplified: no destination, direction, party type/name, reference, source, idempotency or revision. |
| `cash_flow_entry_audit` | `CashFlowEntryAudit` | Mapped — basic create/void audit only. |
| `cash_flow_party` | `CashFlowParty` | Mapped — no full party-role/payee/opening-balance workflow. |
| `cash_flow_reconciliation_audit` | `CashFlowReconciliationAudit` | Mapped — no active workflow. |
| `cash_flow_subcategory` | `CashFlowSubcategory` | Mapped — CRUD/validation is partial. |
| `cement_conversion` | `CementConversion` | Mapped — Simplified: same-material conversion; no source/destination link, status, reversal or idempotency. |
| `cement_conversion_layer` | `CementConversionLayer` | Mapped — Simplified: no original GRN/lot provenance. |
| `client` | `Client` | Mapped — Simplified: no code, Urdu name, financial identity merge or full category policy. |
| `client_category` | `ClientCategory` | Mapped — Simplified: no active/protected General/used-category rules. |
| `client_followup_event` | `ClientFollowupEvent` | Mapped — Basic events only; no overdue/snooze/done/reopen transition model. |
| `client_followup_note` | `ClientFollowupNote` | Mapped — Basic note only; no subject/details/deadline/status/snooze/missed reason/permanent number. |
| `client_followup_tab` | `ClientFollowupTab` | Mapped — Basic private tab; no source entry-mode/owner/starter-tab policy. |
| `daily_db_backup_history` | `DailyDbBackupHistory` | Mapped — manual snapshot history only. |
| `daily_db_backup_settings` | `DailyDbBackupSettings` | Mapped — no scheduler/email/retention workflow. |
| `delivery` | `Delivery` | Mapped — Legacy model; no equivalent active dispatch UI. |
| `delivery_item` | `DeliveryItem` | Mapped — Legacy model; no equivalent active dispatch UI. |
| `delivery_person` | `DeliveryPerson` | Mapped — rename cascade and full ledger controls absent. |
| `delivery_person_payment` | `DeliveryPersonPayment` | Mapped — Simplified: no allocation/revision/idempotency/waive-off lifecycle. |
| `delivery_rent` | `DeliveryRent` | Mapped — Simplified: no group/per-allocation payment or historic name cascade. |
| `direct_sale` | `DirectSale` | Mapped — Simplified: no edit/rebuild/hard delete/idempotency/booked-chargeable split. |
| `direct_sale_draft` | `DirectSaleDraft` | Mapped — save/delete exists but resume workflow is absent. |
| `direct_sale_item` | `DirectSaleItem` | Mapped — Simplified: no line discount, booked/alternate material or source provenance. |
| `entry` | `StockMovement` | **Missing dedicated model** — No dedicated model; StockMovement is a successor, not a 1:1 legacy Entry mapping. |
| `fbm_cash_drawer_category` | `FbmCashDrawerCategory` | Mapped — no rental/drawer workflow. |
| `fbm_cash_drawer_entry` | `FbmCashDrawerEntry` | Mapped — no rental/drawer workflow. |
| `fbm_client` | `FbmClient` | Mapped — no rental workflow. |
| `fbm_rental` | `FbmRental` | Mapped — no rental workflow. |
| `fbm_rental_item` | `FbmRentalItem` | Mapped — no rental workflow. |
| `follow_up_contact` | `FollowUpContact` | Mapped — no notifications/contact-history workflow. |
| `follow_up_reminder` | `FollowUpReminder` | Mapped — separate from canonical Client Follow Up and not actively managed. |
| `future_account_audit_log` | `FutureAccountAuditLog` | Mapped — no active workflow. |
| `grn` | `Grn` | Mapped — Simplified: one landed and one expense charge; no costing mode/revision/cancel/legacy fields. |
| `grn_allocation` | `GrnAllocation` | Mapped — Different semantics: target models remaining stock layers, not immutable sale issue allocations. |
| `grn_charge` | `GrnCharge` | Mapped — Simplified: no recipient, treatment, supplier inclusion, allocation basis or revision. |
| `grn_item` | `GrnItem` | Mapped — Simplified: no allocated charge minor totals, basis or cost revision. |
| `import_history_entry` | `ImportHistoryEntry` | Mapped — no import engine/history workflow. |
| `import_job` | `ImportJob` | Mapped — Simplified: no progress/ETA/stats/cancel workflow. |
| `import_upload` | `ImportUpload` | Mapped — Simplified: no stored artifact/size/upload lifecycle. |
| `invoice` | `Invoice` | Mapped — limited active workflow. |
| `loan_movement` | `LoanMovement` | Mapped — Simplified: no idempotency/reference/source audit chain. |
| `loan_party` | `LoanParty` | Mapped — Simplified: no opening principal date/active/creator fields. |
| `material` | `Material` | Mapped — Simplified: no code/Urdu name/full source-link semantics. |
| `material_category` | `MaterialCategory` | Mapped — rename/toggle/protection workflow absent. |
| `material_return` | `MaterialReturn` | Mapped — Simplified: no return type/source bill/payment link/void-with-sale. |
| `material_return_item` | `MaterialReturnItem` | Mapped — Simplified: no discount reversed/rent rate/source cost evidence. |
| `migration_history` | SchemaVersion / MigrationRun | **Missing dedicated model** — No direct model; SchemaVersion and MigrationRun are only approximate counterparts. |
| `migration_mapping` | `MigrationMapping` | Mapped — no migration workflow. |
| `migration_row` | `MigrationRow` | Mapped — no migration workflow. |
| `migration_run` | `MigrationRun` | Mapped — list only, no preview/dry-run/import/error export. |
| `payment` | `AccountTransaction` | **Missing dedicated model** — No dedicated model; AccountTransaction plus document rows only partially represent Payment. |
| `payment_promise` | `PaymentPromise` | Mapped — Simplified: client-only; no party type/name/completed actor. |
| `payment_promise_event` | `PaymentPromiseEvent` | Mapped — basic create/resolve events. |
| `pending_bill` | `PendingBill` | Mapped — Simplified: creation is incorrect for settled cash sales; no rebuild/replay. |
| `recon_basket` | `ReconBasket` | Mapped — Data Lab displays count only. |
| `root_backup_email_history` | `RootBackupEmailHistory` | Disabled-by-design — Mapped; root backup disabled by single-store policy. |
| `root_backup_settings` | `RootBackupSettings` | Disabled-by-design — Mapped; root backup disabled by single-store policy. |
| `root_recovery_code` | `RootRecoveryCode` | Disabled-by-design — Mapped; recovery disabled by single-store policy. |
| `sale_delivery_persons` | `SaleDeliveryPerson` | Mapped — limited linkage to sale delivery/rent. |
| `schema_version` | `SchemaVersion` | Mapped — target migration/version workflow differs. |
| `service` | `Service` | Mapped — Simplified: no code/unit/converted-from-material/delete-history guard. |
| `settings` | `Settings` | Mapped — Partial: useful target bill fields, but source Urdu/email/tax/theme/reconciliation settings differ. |
| `sidebar_category` | `SidebarCategory` | Mapped — no settings/reset workflow. |
| `sidebar_item` | `SidebarItem` | Mapped — no settings/reset workflow. |
| `staff_email` | `StaffEmail` | Mapped — no notification workflow. |
| `stock_adjustment` | `StockAdjustment` | Mapped — Simplified: no source adjustment reference/cost evidence lifecycle. |
| `supplier` | `Supplier` | Mapped — Simplified: name not unique; no historical rename cascade. |
| `supplier_payment` | `SupplierPayment` | Mapped — Simplified: free-form supplier/GRN; no obligation allocation/idempotency/revision. |
| `system_lock` | `SystemLock` | Mapped — no source-equivalent mutex/wipe coordination. |
| `tasker_cleanup_log` | `TaskerCleanupLog` | Mapped — manual delete log only, no auto-clean. |
| `tasker_deadline_reset` | `TaskerDeadlineReset` | Mapped — action lacks admin-only guard. |
| `tasker_event` | `TaskerEvent` | Mapped — no SALE_OPEN snapshot event. |
| `tasker_item` | `TaskerItem` | Mapped — Simplified: live material ID, no snapshot. |
| `tasker_setting` | `TaskerSetting` | Mapped — defaults are not applied to deadline plans. |
| `tasker_task` | `TaskerTask` | Mapped — Simplified: live IDs; no snapshot/reopen/plan/alarm lifecycle. |
| `tenant_wipe_backup_history` | `TenantWipeBackupHistory` | Mapped — target wipe history is narrower than source. |
| `terms_and_conditions` | `TermsAndConditions` | Mapped — add only, no edit/toggle/delete. |
| `user` | `User` | Mapped — Simplified: coarse module permissions; no source flags/backdated restriction. |
| `user_login_session` | `Session` | Mapped — Session counterpart; no remember-me/presence parity. |
| `waive_off` | `WaiveOff` | Mapped — no source-level settlement/allocation/audit parity. |

---

## 8. Correctness defects with concrete current-code evidence

### 8.1 P&L discount is deducted twice

`app/(app)/reports/pnl/page.tsx`:

- `revenue = sum(DirectSale.totalPaisa)`.
- `totalPaisa` is created as `subtotal - discount + freight`.
- The statement then renders `Less: discounts given = -discount`.
- Result: displayed net revenue is lower than the authoritative sale net by the discount amount.

Required fix: build gross, discount and net from the same stored line/projection rows; never subtract a header discount from an already-net total.

### 8.2 Unresolved-cost revenue inflates profit

The page counts zero-cost sale movements and warns that profit is overstated, but still includes their revenue in `grossProfit` and `netProfit`.

Required fix: exclude unresolved-cost rows from net profit and disclose their revenue separately, as the source projection does.

### 8.3 Booking revenue is absent

P&L queries `DirectSale`, `DirectSaleItem`, returns, GRN expenses and cash-flow entries. It does not query `BookingAllocation` or booking supply rows.

Required fix: recognize supplied booking quantities at the booking rate with cumulative discount, not booking creation or advance.

### 8.4 Stock preflight ignores unit conversion

`createSale()` groups stock lines by `materialId` and sums `qtyMicro` directly. A 50 KG layer and a 1 BAG issue both become `50,000,000` and `1,000,000`, which are not comparable without the material’s kg/bag factor.

Required fix: normalize to a common physical dimension before checking availability and costing.

### 8.5 FIFO can consume future layers and ignores shortfall policy

`consumeFifo()` selects all remaining layers for the material and orders them, but does not constrain `createdAt` to the issue date. `allowShortfall` is never read.

Required fix: enforce dated layer eligibility and either reject before posting or explicitly record an estimated/missing-cost issue according to policy.

### 8.6 Returns do not restore original lot identity

`restoreStock()` always creates a layer with `grnId: 0`, `grnItemId: 0`. Later issues can consume returned goods as a new lot at a blended rate.

Required fix: restore original allocation quantities/rates proportionally, capped by original supply, with labelled synthetic lots only for unsupported residual quantities.

### 8.7 Cash sales create pending bills

`createSale()` unconditionally creates a `PendingBill` with `amountPaisa: total` and `status: "PENDING"`, even when CASH sets `paidNow = total`.

Required fix: derive `max(0, amount - discount - paid)`, omit fully settled cash obligations and rebuild/replay on payment changes.

### 8.8 Daily close does not preserve total money

`resolveDifference()` posts one IN/OUT to the counted account. A shortage therefore reduces total account balances; an overage increases them. It does not use reserved Counter Less/Excess accounts.

Required fix: post paired transfers so the counted account aligns while company-wide total remains unchanged; make posting idempotent and reversible.

### 8.9 Unified register sums unlike concepts

The register puts full sale totals, GRN obligations, supplier payments, return credits, booking advances and cash-flow entries into the same In/Out columns and totals them.

Required fix: either present a cash-movement-only register derived from account transactions, or separate document/obligation/stock/money sections with no combined cash KPI.

### 8.10 CSRF guard is ineffective for form posts

For form content types, `assertCsrf()` assigns the cookie value to `formVal` and then compares it to itself.

Required fix: validate a session-bound token submitted in the form/header against the cookie/session; reject missing or mismatched tokens.

### 8.11 D1 blocks the accounting chain

`lib/db.ts` explicitly throws when `$transaction` is called in the Cloudflare runtime. Nearly every business action uses `$transaction`.

Required fix: choose a transaction-capable database or implement tested atomic D1 batches with equivalent rollback/idempotency guarantees.

### 8.12 Backup path is not configuration-driven

`lib/backup.ts` copies `prisma/ams.db` regardless of `DATABASE_URL`. Tests using `prisma/ams-test.db` would back up the wrong file, and D1 has no local SQLite file to copy.

Required fix: resolve the configured local database safely, use SQLite backup APIs where appropriate, verify the snapshot and provide a D1/remote backup strategy.

### 8.13 Wipe is not a classified reset

`wipeOperationalData()` deletes a limited list of document/stock tables. It does not clear all activity/import/reconciliation/FBM/legacy data, does not verify unknown-table references and does not perform the source’s FK/empty-table checks.

Required fix: implement a table classification manifest, reverse-FK deletion, preserved-table policy, verification, audit and rollback-safe behavior.

### 8.14 Private follow-up notes are not gated by tab visibility

`app/(app)/collections/followup/page.tsx` filters `visibleTabs` by private-tab allowlist, but then queries `clientFollowupNote` with the raw requested `activeTabId`. If that ID belongs to a private tab the user cannot see, the notes are still returned and rendered.

Required fix: resolve the requested tab only from the authorized visible set, return 404/denied for unknown or inaccessible IDs, and apply the same authorization to note creation/deletion.

### 8.15 GRN receiving posts an immediate supplier expense payment

`app/(app)/grn/actions.ts` comments that a GRN never pays, but the expense-charge branch creates a `GrnCharge` with `paidNow: true` and posts an OUT account transaction with `partyType: SUPPLIER` and `sourceType: GRN_EXPENSE`.

Required fix: record the charge as an obligation to its recipient/supplier according to billing selection, and pay it only through a separate controlled payment action.

---

## 9. Prioritized remediation plan

### Phase 0 — Production safety (P0)

1. Choose deployment transaction strategy; block production writes until atomicity is real.
2. Fix CSRF token validation and private follow-up tab authorization.
3. Stop GRN receiving from auto-paying expense charges.
4. Fix P&L gross/discount/net arithmetic and unresolved-cost exclusion.
5. Fix unit-aware stock availability and dated FIFO/shortfall handling.
6. Restore original lots on returns.
7. Fix pending-bill creation/rebuild.
8. Implement paired daily reconciliation postings.
9. Make backups configuration-driven and verified.
10. Replace wipe with a verified classified operation or disable it.

### Phase 1 — Core accounting and document lifecycle (P1)

1. Add authoritative P&L projection with booking supply, returns, other events and formula checks.
2. Add sale/booking edit, idempotency, rebuild and documented deletion policy.
3. Add return inference, quantity caps, discount reversal and source-bill settlement.
4. Add payment idempotency/revision/method/period guards and controlled source edits.
5. Implement GRN charge treatments, recipient obligations, recosting and payment routing.
6. Implement cash flow derived from account transactions.
7. Add client/supplier/driver obligation ledgers and allocation evidence.

### Phase 2 — Permissions and operational controls (P1/P2)

1. Replace/augment coarse permissions with source flags or an explicitly approved target policy.
2. Add login throttling, session policy and protected built-in account rules.
3. Fix public token disclosure.
4. Implement Tasker delivered/sales gate and SALE_OPEN snapshots.
5. Implement canonical follow-up lifecycle/allowlist and supplier promises.
6. Add notifications/log filters/presence/sidebar settings.

### Phase 3 — Data and administration (P1/P2/P3)

1. Implement strict import/export/jobs/full raw/full DB restore with integrity checks.
2. Add purge/rebuild/system-report/domain-wipe maintenance.
3. Add scheduled backups, retention and restore drills.
4. Reconcile the 99-table source schema with the 97-model target and migrate legacy data.
5. Add report exports and transaction detail evidence.

### Phase 4 — Verification and rollout

1. Build source-vs-target golden fixtures for every accounting scenario.
2. Run concurrency/idempotency tests.
3. Run permission and private-data isolation tests.
4. Run browser tests for counter, tablet and desktop flows.
5. Reconcile P&L, stock, cash and ledgers to paisa/lot evidence.
6. Complete backup/restore and rollback rehearsal before deployment.

---

## 10. Acceptance test plan

These tests are additional to the existing Next.js suites. They should be run against disposable databases and, where relevant, both local SQLite and the chosen deployment runtime.

| Test ID | Scenario | Required result |
|---|---|---|
| AT-01 | Submit a form action with no CSRF token | Rejected before mutation |
| AT-02 | Submit mismatched/foreign-session CSRF token | Rejected before mutation |
| AT-03 | Run each accounting action on D1 | Atomic commit or full rollback; never partial |
| AT-04 | Cash sale with full payment | No pending bill; one receipt; stock/cost correct |
| AT-05 | Credit sale with partial receipt | Due and pending obligation reduce exactly once |
| AT-06 | Duplicate keyless sale payload within 300s | One document; prior result replayed |
| AT-07 | Same payload after replay window with new intent | Explicit idempotency policy applied |
| AT-08 | Sale with BAGS issue against KG-only stock | Converted availability/cost is correct |
| AT-09 | Backdated sale before a later GRN | Future GRN layer is not consumed |
| AT-10 | Insufficient stock with negative stock disabled | No partial document/stock/cash write |
| AT-11 | Booking creation with advance | Cash/liability only; no stock/revenue |
| AT-12 | Partial booking delivery | Only supplied qty revenue; cumulative discount exact |
| AT-13 | Booking over-delivery | Rejected or explicitly flagged per policy; no silent over-allocation |
| AT-14 | Booking-only zero-value dispatch | Stock moves; zero revenue; allocation recorded |
| AT-15 | Return without source bill | Newest matching open source inferred |
| AT-16 | Return quantity exceeds original net quantity | Rejected |
| AT-17 | Partial return across multiple original lots | Original lots restored proportionally |
| AT-18 | Return with original discount | Gross and original discount share reversed once |
| AT-19 | Service return | Charge reversed; original delivery cost retained |
| AT-20 | GRN with inventory + expense + supplier-billed charges | Stock cost, expense and supplier/recipient obligations are distinct |
| AT-21 | GRN edit after partial sale | Lots recosted; sale line re-averaged; history preserved |
| AT-22 | Reduce/remove paid GRN charge | Rejected until payment voided |
| AT-23 | Supplier payment without exact obligation | Oldest-first split vouchers or explicit advance |
| AT-24 | Daily cash shortage | Counted account aligns; Counter Less offsets; total balances unchanged |
| AT-25 | Repeat daily difference posting | No duplicate paired postings |
| AT-26 | Edit late transaction after later day close | Later saved/locked positions resynchronize |
| AT-27 | Unlock day | Counts and aligned postings preserved |
| AT-28 | Cash-flow report after sale/receipt/transfer/GRN payment | Every cash/bank transaction represented once; transfers excluded from external KPIs |
| AT-29 | P&L with unresolved-cost sale | Revenue disclosed separately; net profit excludes it |
| AT-30 | P&L formula check | `formula_difference = 0` to paisa |
| AT-31 | P&L filter/sort/page change | FIFO and headline totals unchanged |
| AT-32 | Waive-off | Receivable falls; no cash; P&L loss recorded once |
| AT-33 | Driver waive-off | Cannot create credit; gain recorded once |
| AT-34 | Loan receipt/repayment | Principal balance changes; no P&L income/expense |
| AT-35 | Tasker Open in Sale before DELIVERED | Unavailable/rejected |
| AT-36 | Tasker Open in Sale after DELIVERED without sales permission | Unavailable/rejected |
| AT-37 | Tasker Open in Sale after DELIVERED with permission | SALE_OPEN event/snapshots only; no business posting |
| AT-38 | Non-allowlisted user opens private follow-up tab by ID | 404/denied; no note data leaked |
| AT-39 | User removed from private tab deletes old note | Denied |
| AT-40 | Delete last follow-up tab | Rejected |
| AT-41 | Supplier promise create/reschedule | Admin/root only; future PK time; no ledger effect |
| AT-42 | Any authenticated user completes pending promise | Allowed by source policy; no ledger effect |
| AT-43 | Strict import with one bad row/sheet/column | Full rollback; issue report; artifact retained |
| AT-44 | Import root/current operator rows | Root protected; current credentials/status preserved |
| AT-45 | Wipe with unknown table referencing business data | Abort with no partial wipe |
| AT-46 | Successful wipe | Classified business data cleared; preserved tables intact; FK check clean |
| AT-47 | Backup using non-default `DATABASE_URL` | Correct database snapshot; integrity verified |
| AT-48 | Restore backup to disposable database | Counts/FKs/integrity match; application opens |
| AT-49 | Public client link without token | Denied unless explicit public policy approved |
| AT-50 | Zero-permission API user | Denied except approved theme/presence endpoints |
| AT-51 | GRN with an expense charge | No cash/supplier payment on receiving; a separate obligation is created |
| AT-52 | Service-only sale and booking | Accepted without stock movement or GRN eligibility |
| AT-53 | Zero-rate direct non-booking goods | Stock issues and COGS are retained with zero revenue |
| AT-54 | Unpaid walk-in/Open Khata sale | Due is attached to a materialized/registered financial identity |

---

## 11. Migration and compatibility rules

1. Preserve source IDs or maintain an explicit crosswalk for documents, allocations, payments and audits.
2. Convert Python money to paisa; do not copy float rupees into integer fields without rounding rules.
3. Convert Python float quantities to micro-units with documented precision and unit conversion.
4. Preserve `source_type`, `source_id`, bill aliases and legacy markers; reports depend on them to avoid double counting.
5. Import users without restoring plaintext passwords; protect root/current operator.
6. Preserve audit/history and classify it separately from disposable business rows.
7. Do not turn disabled root/tenant routes into active multi-store features.
8. Do not silently convert Python hard-delete behavior into void-only behavior, or vice versa; choose and document a target policy.
9. Treat `Payment`, `Entry` and `MigrationHistory` as explicit schema-design decisions, not naming differences.
10. Verify every import/restore with integrity, FK and row-count checks before reporting success.

---

## 12. Explicit target enhancements to preserve

The following are useful Next.js additions and should not be removed during parity work:

- Forest & Stone responsive UI, command navigation and mobile navigation.
- Additional company bill fields: tagline, second phone, NTN, footer and Urdu-bill visibility.
- Integer micro-unit quantity storage, if migration precision is documented.
- First-run `/setup` flow.
- Combined governance view of audit/activity/sessions/backups.
- Data Lab row-count overview.
- Automatic pre-wipe snapshot, provided it is configuration-driven, verified and compatible with deployment.
- Demo/test harnesses in `TESTING.md`, while recognizing they do not cover source-level accounting parity.

---

## 13. Final conclusion

The current Next.js application is a strong operational prototype and UI foundation, not a drop-in replacement for Python AMS v6. Its most visible screens exist, but the underlying accounting projection, stock/FIFO semantics, document lifecycle, obligation routing, reconciliation, permissions and maintenance tools diverge in ways that can produce incorrect financial statements or unsafe deployments.

The correct next step is not a broad UI redesign. It is a staged integrity program: secure and make writes atomic, establish one authoritative accounting/FIFO projection, complete document and obligation lifecycles, then port the remaining operational and administrative modules with source-derived acceptance tests.
