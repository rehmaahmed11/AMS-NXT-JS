# 26 · Glossary, accounting semantics and data policy

**Status:** Reconstructed implementation semantics. Finance approval remains required; this is **not statutory accounting advice**.

## 1. Business and technical glossary

| Term | AMS meaning / distinction |
|---|---|
| GRN | Goods Received Note: source purchase/stock receipt with lots and charges, not itself a new payment |
| Supplier material amount | Sum of received quantity × saved supplier rate in minor units |
| Landed inventory cost | Material cost + allocated INVENTORY-treatment charges, independent of charge billing recipient |
| Supplier credit/payable | Supplier material + charges individually billed to supplier, net eligible settlement; not automatically landed cost |
| EXPENSE charge | GRN charge treated separately from stock; current P&L recognizes it once at receipt even when unpaid |
| FIFO / lot | Oldest eligible dated purchase/converted cost layer and its remaining quantity; saved allocations take precedence where defined |
| Actual / estimated / unresolved cost | Recorded/traceable cost; disclosed compatibility fallback; unsupported cost excluded/warned — not interchangeable zeroes |
| Booking | Customer order/commitment and possible advance, not earned supply revenue at creation |
| Booking allocation | Link between supplied sale item and original booking item; preserves fulfilment/discount identity |
| Advance / Paid Now | Money received before/with order/supply; source account receipt must not be duplicated as another client payment |
| Undelivered value | Remaining booking information/obligation under the relevant projection, not physical stock or cash |
| Delivered due | Amount related to supplied goods; can differ from total client ledger balance including bookings/credit |
| Pending bill | Manual or derived receivable/document row; do not count all mirrors as new economic charges |
| Current payables | Net party/client obligations according to authoritative projection, including eligible credits |
| Gross open bills | Sum of relevant bill residuals before all net-credit effects; not necessarily net customer debt |
| Open Khata | Designated open-account sale category/client convention, not a substitute for resolving coded client identity |
| Return credit | Goods/source reversal and debt credit; no cash leaves unless separate refund posted |
| Refund | Actual money paid back; distinct account leg and source reconciliation |
| Waive-off | Approved non-cash concession/loss; never a cash receipt |
| Entry | Inventory IN/OUT row with legacy bill/material snapshots; one document may have several rows |
| Material total | Stored operational quantity mirror that must reconcile with active movement authority |
| Service | Non-stock billable item; should not enter physical GRN/count/conversion/COGS |
| Open Cement | Linked loose-cement material measured in KG; bag conversion preserves source brand and cost |
| Keg helper | Sale UI conversion `kegs × KG per keg` → KG, not a new inventory unit |
| Lost Ledger / physical adjustment | Sourced loss/surplus quantity and valuation, not direct overwrite of stock total |
| Canonical money row | The one actual cash/bank movement selected for financial totals, not every source/supporting row |
| Projection / subledger | Derived explanation or obligation view; may be non-money and must not be added twice |
| Reconciliation counter | Opposing ledger account used for counted-versus-expected differences |
| Daily lock | Freeze of day positions; current defaulting of uncounted to expected is not proof of count |
| Period finalization | Independent account-period policy restricting mutation; admin backdate permission does not override all constraints |
| Permanent entry number | Stable display sequence, not database PK or chronological sort authority |
| Void / cancel / suspend / hard delete | Reverse/mark transaction; cancel eligible order remainder; disable master; remove rows. Different audit/recovery implications |
| Tombstone | Retained audit representation of a deleted financial record, not another payable/money movement |
| `.amsdb` | SQLite snapshot format/metadata, not encryption or anonymization |
| `.amsenc` / AMSENC1 | Optional encrypted outbound backup attachment container |
| Schema family / migration / product version | v44 runtime identity / numbered DDL state / version 6.0; separate concepts |
| Capability / bearer link | Secret public URL whose possession grants intended bill/client-ledger read access |
| Read-only access mode | Normal mutating-verb restriction, not a universal guarantee of no GET/telemetry writes |
| Idempotency | Supported identical request has one economic effect; path/key/payload-specific, not global |
| Rehearsal | Controlled staged copy run; not production approval or automatic compatibility |

## 2. Formula authorities and examples

| Measure | Reconstructed formula / authority |
|---|---|
| Material stock | Active IN qty − active OUT qty for the same material/unit; `Entry` + stock/FIFO services |
| Supplier obligation | `supplier_material_minor + selected_supplier_billed_charges_minor − applicable_supplier_settlements_minor`; `grn_costing`/financial ledger |
| Landed lot cost | Material amount + allocated INVENTORY charges; divide by positive lot quantity for unit cost |
| Sale goods margin | Recognized supply revenue after attributable discount − supported goods COGS; services must not consume physical cost |
| Booking revenue | Recognized on supplied attributable quantity/value, not total order creation or receipt of advance |
| Account close | Approved opening minor units + active incoming − active outgoing |
| Count difference | Physical counted amount − expected ledger amount; save synchronizes paired counter effects |
| Loan balance | Signed opening + received − repaid; positive business owes party, negative party owes business |
| Conversion | KG produced = bags × positive KG/bag; transferred source cost = destination layer cost |
| Unified register total | Canonical money roles only according to register classifier; not sum of every displayed amount |

**Worked purchase:** material 100,000 + capitalized transporter 10,000 → stock 110,000; supplier-billed EXPENSE 2,000 → supplier liability 102,000 and separate receipt-period expense 2,000. Paying 102,000 reduces supplier debt/cash; it does not expense that payment again. See [UAT](11_UAT_ACCEPTANCE.md) for independent synthetic fixture expectations.

## 3. Identity, precision and chronology policy

Stable codes/IDs take precedence over ambiguous legacy names. Names on old records can be snapshots, not globally unique identity. Historical transfer/reclaim changes require controlled source/projection updates. Never attach someone else's coded history through an OR-name shortcut.

Use `utils.money`/`pricing` and each service's declared minor-unit authority. Retain whole-paisa allocation conservation and half-up rounding; reject NaN/infinity/nonpositive quantities where prohibited. Do not compare distinct units or use binary-float equality as the sole financial invariant.

Posting date, creation time, source date and permanent sequence differ. Sort by the documented transaction chronology before pagination. Naive application datetimes are generally Pakistan local; export/maintenance metadata can be UTC. Do not silently interpret all ISO strings as UTC.

## 4. Recognition and inclusion caveats

Old datasets can contain legacy paid-at-GRN, booking dispatch, source markers or fallback costing fields. Current shared services define their compatible treatment; old narrative reports do not override executable authorities. P&L excludes unresolved cost cases from supported totals with warnings, not fabricated zero-margin certainty. Cash Flow categories may be direct canonical-source consolidation or manual entries; imported duplicate source markers need exclusion.

## 5. Data governance (proposed)

Assign finance/data owner, permitted purpose, least-privilege readers/writers, retention/erasure rule and recovery custody for each domain. Data Lab, raw SQL, imports/exports and wipes require stronger approval than ordinary viewing. Financial source corrections must be auditable/reversible where supported and independently reconciled.

Passwords/secrets/QR bearer tokens never belong in documentation or ordinary support logs. Backups are restricted complete copies even after plaintext-password redaction. Public QR sharing and static uploaded photos require explicit privacy review. Activity/presence contains staff personal context; retention/notice must be approved.

No legal retention period, tax/compliance status or approved accounting policy is established by this scan. Resolve these with authorized owners before acceptance.
