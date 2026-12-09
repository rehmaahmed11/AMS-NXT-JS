# AMS v6 — Combined PRD and Next.js Parity Report

> **Merged deliverable:** this file combines the complete recursive Python AMS v6 PRD and the complete Next.js parity assessment. The two parts retain their own section numbering; references such as “§9” are local to the part in which they appear.
>
> **Python source:** `rizwanahmedsora9-pixel/amsv6` at `1a988fcec2ddee079f293157038f45a4a043ee89`.
>
> **Next.js assessment target:** `rehmaahmed11/AMS-NXT-JS` at `2d63c9ad69ef235d3783b82528b18cede32e5018`.

## Contents

- **Part I — Recursive Product Requirements Document**
  - Source evidence, scope, actors and domain principles
  - Permissions, authentication, settings and numbering
  - Masters, pricing, sales, bookings, returns, payments and GRN
  - Inventory/FIFO, conversion, deliveries, cash flow and reconciliation
  - Ledgers, P&L, reports, collections, Tasker and follow-up
  - Import/export, destructive maintenance, public documents and compatibility
  - Data/non-functional requirements, acceptance criteria, phases and open decisions
- **Part II — Next.js Parity Assessment**
  - Executive result and verified inventory
  - 225 requirement-level status/severity records
  - Route and server-action matrices
  - 99-table Python-to-Prisma mapping
  - Concrete correctness/security defects
  - Prioritized remediation plan and 54 acceptance tests

---

# Part I — Recursive Product Requirements Document

> **Status:** source-derived functional specification and migration baseline. This document describes the Python AMS v6 application as it exists at commit `1a988fcec2ddee079f293157038f45a4a043ee89` (2026-12-09). It is not a claim that the current Next.js application implements every requirement.
>
> **Companion:** Part II of this document assesses the Next.js implementation against this specification.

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

---

# Part II — Next.js Parity Assessment

> **Assessment target:** `rehmaahmed11/AMS-NXT-JS` at `2d63c9ad69ef235d3783b82528b18cede32e5018`.
>
> **Reference specification:** Part I of this document, derived from Python AMS v6 commit `1a988fcec2ddee079f293157038f45a4a043ee89`.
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
| Prisma models | 97 | Includes audit, import, backup, compatibility and unused models |
| Module permission keys | 20 | `none/read/write`; ROOT and ADMIN implicitly write |
| Python reference route rules | 665 | Live Flask map; includes aliases and disabled compatibility routes |
| Python reference tables | 99 | Runtime SQLAlchemy inspection |
| Python reference non-API GET rules | 307 | 283 page records plus redirects/auxiliary routes |

### 2.1.1 Tracked requirement summary

The matrix in §4 tracks 225 requirements:

| Status | Count |
|---|---:|
| Implemented | 12 |
| Partial | 62 |
| Missing | 121 |
| Broken | 28 |
| Blocked | 1 |
| Disabled-by-design | 1 |

| Severity | Count |
|---|---:|
| P0 — Blocker | 26 |
| P1 — Critical | 113 |
| P2 — High | 62 |
| P3 — Medium | 12 |
| No severity (aligned/disabled) | 12 |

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
| GRN-11 | Excess requires explicit advance | Missing | P1 | No payable/advance validation. |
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
| DEL-01 | Driver balance = opening + rent − settlements | Partial | P1 | `driverBalance()` uses rent/payment aggregates but ignores opening date cutoff and waive-offs. |
| DEL-02 | Rent grouping/per-allocation/per-driver payments | Partial | P2 | Manual rent and driver payment exist; no allocation/group workflow. |
| DEL-03 | FIFO payment allocations | Missing | P1 | No driver payment allocation table/actions. |
| DEL-04 | Idempotency/revision/liquidity/period guards | Missing | P1 | Only generic posting/liquidity. |
| DEL-05 | Waive-off cannot create credit | Missing | P1 | No driver waive-off workflow. |
| DEL-06 | Payment edit/void/delete reversal | Missing | P1 | No driver payment edit/void action. |
| DEL-07 | Driver waive-off P&L gain | Missing | P2 | P&L does not include driver waive-offs. |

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

The source has 99 tables and the target has 97 models, but the counts are not evidence of near-parity. After normalizing naming and aliases:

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
