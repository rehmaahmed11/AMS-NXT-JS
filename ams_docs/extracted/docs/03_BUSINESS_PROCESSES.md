# 03 · Business processes and use cases

**Status:** Observed process model; numeric acceptance scenarios are proposed tests.  
**Related:** [PRD](01_PRODUCT_REQUIREMENTS.md), [accounting definitions](26_GLOSSARY_DATA_POLICY.md), [UAT](11_UAT_ACCEPTANCE.md).

## 1. Business event model

A source document, a party obligation, a stock movement, a real-money posting and a report row describe related but **different** things. They must never be added together as if each were another transaction.

```mermaid
flowchart LR
  Master[Master identity] --> Source[Source document]
  Source --> Stock[Inventory IN / OUT and cost allocations]
  Source --> Party[Client / supplier / driver obligation]
  Party --> Settlement[Receipt / payment / refund]
  Settlement --> Money[Cash / bank account posting]
  Source --> Report[Read-only projections]
  Stock --> Report
  Money --> Report
  Party --> Report
```

Evidence: `entries_register.py`, `accounting.py`, `financial_ledgers.py`, `profit_loss.py`.

## 2. UC-01 · Initialize a store

**Actor:** Administrator. **Preconditions:** verified deployment path, approved blank-install decision, securely supplied initial credentials, no accidental production DB path.

1. Bootstrap the ORM/schema and apply pending numbered migrations.
2. Sign in; replace unsafe initial credentials and configure least-privilege users.
3. Configure company details, currency, public QR origin and Urdu terms.
4. Create account classifications/accounts and approved opening balances.
5. Create materials/services, suppliers, clients and delivery people. Keep services out of physical stock.
6. Establish independently verified backup and restore procedures **before trading**.

**Exception:** an unexpectedly blank system is an incident, not permission to recreate masters. Missing runtime files are automatically recreated by current code. Stop and investigate before accepting any entries.

## 3. UC-02 · Receive and cost purchased goods

**Actor:** Purchasing operator with GRN access. **Preconditions:** supplier/material masters exist; selected physical items are active and not Open Cement destinations/services.

1. Enter supplier/reference/date and item quantities at supplier rates.
2. Enter each purchase charge, recipient, cost treatment, allocation basis and supplier-billing selection.
3. Preview material amount, landed cost, separate expense and obligations.
4. Save the GRN and item-linked inventory IN entries atomically.
5. Inspect supplier obligations and stock; **no new money payment should be created just by receiving**.

**Illustrative proposed fixture:** 100 bags × PKR 1,000 = 100,000 material; freight 10,000 treated INVENTORY, payable to transporter; loading 2,000 treated EXPENSE and selected for supplier billing. Landed inventory = 110,000 (1,100/bag); supplier credit = 102,000; third-party freight obligation = 10,000. The 2,000 expense is recognized separately at receipt by current P&L code. Supplier-billing choices do not change landed cost.

**Exceptions:** invalid item, insufficient traceable history for dependent operations, protected period, consumed-lot edit/cancellation constraints, stale revisions. Use the GRN edit/cancel services, not raw table changes.

Evidence: `app/blueprints/ops/grn.py`, `grn_costing.py`, `grn_edit.py`, `grn_payments.py`.

## 4. UC-03 · Pay a purchase obligation

**Actor:** Authorized Accounts/payment operator.

1. Select supplier/GRN and obligation: material, selected supplier-billed expenses or third-party charge.
2. Review remaining amount and prior payments from the canonical breakdown.
3. Choose the compatible active cash/bank account and posting date.
4. Save once using the form's idempotency handling where supported.
5. Verify linked supplier/recipient settlement and cash/bank reduction.

**Postcondition:** the payable falls by the payment; stock does not change; capitalized cost is not expensed again. Voiding/deleting a linked payment must reverse the financial effect, subject to period policy.

## 5. UC-04 · Take a customer booking and advance

**Actor:** Booking operator.

1. Select a client and validated goods/service lines with quantities and negotiated rates.
2. Enter document/item discounts; allocate discounts in paisa through the shared pricing service.
3. Enter Paid Now and the receiving account, if any.
4. Save the booking; preserve item IDs on later edits if supplied allocations reference them.
5. Show the order, advance, undelivered value and client balance separately.

**Postcondition:** booking creation is not stock OUT or earned revenue. A Paid Now account receipt must not also become an extra client receipt that double counts the advance.

**Cancellation:** cancel only eligible undelivered quantities/value, retaining cancellation evidence and adjusting associated derived effects. Revert through the dedicated route if authorized; do not recreate the original order as a workaround.

Evidence: `sales/bookings.py`, `booking_cancel.py`, `booking_cancel_plan.py`, `financial_ledgers.py`.

## 6. UC-05 · Supply / sell material

**Actor:** Sales operator. **Preconditions:** active item identity, selected category/client, date and stock policy, suitable payment account if collecting money.

1. Open a new or resumed sale; the form retains a submission idempotency key.
2. Select **Cash**, **Credit Customer**, **Open Khata**, **Booking Delivery** or **Mixed Transaction**.
3. Match booked quantities when applicable; split booked and new chargeable quantities consistently.
4. Validate stock and allocate oldest eligible GRN/converted cost layers; freeze required posting cost/source evidence.
5. Recompute totals/discounts on the server; post source, allocations, stock OUT and applicable receivable/receipt/account effects.
6. Print/view the saved document and inspect the appropriate ledger.

**Mixed Transaction:** part of the supplied quantity consumes an existing booking, while the additional quantity is charged independently. Do not recognize the booked part twice.

**Failure:** validation/lock failure should roll back and retain the usable draft/form state. Do not repeatedly create new forms while a prior request may still be processing.

Evidence: `_direct_sales_add_direct_sale.py`, `sales_core.py`, `pricing.py`, `accounting.py`, `drafts.py`.

## 7. UC-06 · Receive, waive, refund or return

| Operation | Actual business meaning | Principal effect |
|---|---|---|
| Client receipt | Money received | Increase selected money account and settle eligible client debt/advance |
| Waive-off | Concession without money | Reduce obligation through an explicit loss/concession event, not cash |
| Material return credit | Goods returned | Restore eligible stock and credit the correct supplied obligation/cost |
| Refund | Money returned to client | Decrease money account; must not be confused with a non-cash credit |

For a normal/booked return, identify source sale/bill where possible, validate returnable quantity and reverse attributable discounts/cost once. Booked-material returns must also affect booked-versus-delivered projections correctly.

**Exception:** a settled bill is not evidence that the original source disappeared. Removing its payment should reopen the proper debt, not create a second source bill. Delete/void behavior belongs to the domain service.

Evidence: `sales/returns.py`, `payments_crud.py`, `return_discounts.py`, `void_rebuild.py`.

## 8. UC-07 · Convert cement bags and sell/count loose cement

**Actor:** Authorized stock user.

1. Link an Open Cement KG master to its explicit bagged source in Materials.
2. Choose a linked, active source and date; preview bag availability and traceable FIFO cost layers.
3. Enter positive bags and KG/bag (source default or configured fallback); save once.
4. Post source bag OUT and destination KG IN, preserving transferred cost in conversion layers.
5. Sell loose cement in KG. A keg helper converts `kegs × KG per keg` to KG; it does not change the inventory unit.
6. Record a real loss/physical discrepancy through Lost Ledger, not by changing conversion quantity after consumption.

**Conservation example:** 1 bag × 50 KG creates 50 KG; 45 KG sold + 5 KG loss + 0 KG remaining = 50 KG. Transferred cost is not new income/expense; sale COGS and loss recognize the appropriate shares. Reversal is refused once the destination quantity/layers have been consumed.

## 9. UC-08 · Reconcile physical stock and financial accounts

**Stock:** choose the as-of material/date; compare counted quantity with movement-derived stock; save a sourced LOSS/SURPLUS adjustment with reason and cost basis. Do not count services. A physical count is a mutation and can affect P&L.

**Daily cash/bank:** inspect opening + inflows − outflows and transfers; enter real counted amount; the service synchronizes the difference and paired reconciliation-counter postings on save. Locking the day freezes positions and propagates subsequent opening logic. Current locking defaults uncounted accounts to expected — that default is **not proof a count occurred**. Unlocking alone does not remove valid saved counts/postings.

**Account period reconciliation:** finalized account periods can independently prohibit financial posting/edit/void. An admin backdate allowance does not override these domain integrity constraints.

Evidence: `stock_adjustments.py`, `cash_day_recon.py`, `recon_counter.py`, `payments_crud.py`.

## 10. UC-09 · Manage delivery work without posting a sale

Tasker workflow:

```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> NOTED: signed-in user
  NOTED --> LOADED: signed-in user
  LOADED --> DISPATCHED: signed-in user
  DISPATCHED --> DELIVERED: signed-in user
  NEW --> CANCELLED: admin
  NOTED --> CANCELLED: admin
  LOADED --> CANCELLED: admin
  DISPATCHED --> CANCELLED: admin
  CANCELLED --> NEW: reopen to saved prior stage (NEW shown illustratively)
```

The saved previous state, not always NEW, is restored on reopen. Two manual deadlines drive alarms; plan-versus-actual timing derives intermediate stages from the defined window. Admin can reset deadlines or permanently delete tasks of any state with confirmation/cleanup evidence.

After delivery, a user with Sales permission may use **Open in Sale**. That stores a Tasker event and opens a prefilled existing sale screen. Only saving that sale posts trading effects. An “opened” marker is not proof that a sale was saved.

## 11. UC-10 · Track promises, collections and private follow-ups

- **Payment Promises:** admin selects Supplier/Party, sees a read-only ledger balance and existing pending promise totals, sets positive amount/future Pakistan deadline. Completion changes tracker state only. Cash payment still requires Accounts.
- **Collections notifications:** operate on unpaid, positive, non-cash pending bills with risk/contact/reminder records. These belong to the receivables workflow.
- **Private Client Follow Up:** allowlisted identity selects/creates a tab, records name/subject/follow-up time, snoozes or completes. Missed-client reasons are independent of OPEN/DONE. Overdue items show a blocking dialog/siren while the permitted app/browser is active. New prospects can be free text.

All three need separate training because their similarly named “done/paid/resolved” actions do not have interchangeable financial meanings.

## 12. UC-11 · Review, share and close the day

1. Compare source documents and source-aware All Entries Register to account movements; inspect orphan/unposted/mismatch indicators.
2. Compare client financial ledgers/current payables, supplier/driver payables and gross open bills using their documented semantics.
3. Review P&L warnings: actual, estimated and unresolved cost; supplied bookings only; no duplicated payments.
4. Verify physical stock and cash/bank discrepancies with accountable reasons.
5. Print intended English/Urdu layout; scan QR from a recipient device; confirm public client ledger sharing is intended.
6. Check backup artifact age and independent storage, not just application settings.

## 13. UC-12 · Import or recover data

**Snapshot import:** owner authorization → source checksum/verify → staging boot of target schema → separate target backup → pause writers → import → review per-table counts, defaults, FK/integrity and indexes → restart → sign in using the intended retained/imported users → reconcile and approve.

**Controlled workbook migration:** template → validation/errors → dry run → import only supported master adapters → mapping/duplicate evidence. Transaction templates do not become supported merely because a workbook validates.

**Recovery:** follow the [DR runbook](16_BACKUP_DISASTER_RECOVERY.md); never substitute “delete instance and restart.”
