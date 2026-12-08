# 23 · User and administrator operating guide

**Status:** Implementation-based quick reference, not stakeholder-approved training. Screen placement can vary with custom sidebar/permissions. Use synthetic staging data for practice.

## 1. Before using the system

Sign in with your own approved account; never share the initial administrator login. Check store/build/date and ensure the expected data appears. Ask an administrator if menus are missing; do not request broad permissions just to hide a workflow issue. A read-only account is not allowed normal save/delete actions, though some alarm/QR GET paths can still update state.

**Stop and report:** unexpectedly empty data, wrong business date, duplicated save, unexplained stock/debt/cash, repeated errors or missing backups. Do not “repair” by recreating records or running imports.

## 2. Daily workflow quick map

| Job | Where / what to do | Avoid |
|---|---|---|
| Add/update a customer | Clients; select stable code; contact/category/opening as authorized | Picking a similar name without checking code; using opening balance to hide a new payment |
| Receive purchases | GRN; supplier/items/qty/rate/date; allocate charges and supplier-billing choices | Recording payment simply because goods arrived |
| Pay supplier/transporter | Accounts purchase-payable/GRN payment screens; selected obligation and real account | Paying the same charge through two separate forms |
| Take an advance order | Bookings; lines/discount/Paid Now and receiving account | Treating full order as supplied revenue or adding a second advance receipt |
| Supply booked/new goods | Sales; correct category and booked/extra split; verify stock and account | Calling all deliveries Cash; manually duplicating stock OUT |
| Receive customer money | Payments/Accounts client receipt; verify client and source/account/date | Treating a waive-off or promise completion as cash |
| Return material/refund | Source-aware return; record cash refund separately only if money actually leaves | Deleting original sale and recreating net quantity |
| Count/lose stock | Stock/Lost Ledger physical adjustment with reason | Editing material total directly; counting services |
| Convert cement | Cement Conversion: linked bag source→Open Cement KG destination; preview/date/weight | Cross-brand guess, missing source cost or reversing consumed conversion |
| Pay delivery person | Delivery outstanding/Accounts driver payment; correct person/account | Confusing allocated rent with money already paid |
| Close cash/bank | Daily Reconciliation; enter physical count, inspect difference/counter, then lock deliberately | Locking uncounted positions and calling them physically verified |
| Review results | Financial/party/Decision ledgers, P&L, All Entries Register | Adding projection and source amounts as separate transactions |

For numeric examples and detailed exceptions use [business processes](03_BUSINESS_PROCESSES.md), [UAT fixtures](11_UAT_ACCEPTANCE.md) and [glossary](26_GLOSSARY_DATA_POLICY.md).

## 3. Sale categories and draft handling

- **Cash:** cash-style sale with actual collection as entered and appropriate receiving account.
- **Credit Customer:** identified customer's new chargeable supply and remaining debt.
- **Open Khata:** designated open-account workflow; do not substitute for a real client's coded history without policy.
- **Booking Delivery:** supplies the order's eligible booked quantities.
- **Mixed Transaction:** supplies booked quantities plus additional newly chargeable goods.

Verify line material/unit/quantity/rate, discounts, posting date, booked allocation, actual Paid Now/account and delivery allocations before saving. Hold Draft is not a posted sale. Resume/review before Save; delete an unused draft through the draft action. If a save is slow, wait/check the saved reference before opening another new form; duplicate prevention is not universal.

## 4. Understanding balances

**Client financial balance** can reflect opening credit/debt, booking obligations/advances, supplied goods, receipts, returns and waives. **Delivered-goods due**, **undelivered booking value**, **gross open bills** and **net current payable** answer different questions. Review detail/as-of/filter labels; never demand they all equal the same figure without checking meaning.

Supplier liability is material supplier amount plus selected supplier-billed charges. Landed inventory cost also includes capitalized third-party charges regardless of who is owed. A payment settles debt; it does not create a second purchase/expense.

Positive loan principal means the business owes the party; negative means the party owes the business. Transfers and principal are not operating revenue/expense. P&L warnings identify cost evidence quality; unresolved cost is not zero cost.

## 5. Corrections and deletion

Use the operation matching the business event: edit, void, cancel/revert booking, reverse conversion, return credit, refund, suspend master or authorized delete. They have different effects. Provide a reason for restricted/backdated correction and respect locked/finalized periods. Administrator access does not make an invalid stock/source operation safe.

If a dependent document/payment/allocation exists, consult the domain workflow or support. Never use Data Lab/raw SQL/wipe to bypass a guard. Keep the original reference for support and audit.

## 6. Documents and QR sharing

Choose intended English/Urdu layout, terms and single/duplicate copy. Preview totals, labels and company configuration; verify PDF/browser fallback and physical printer margins. Use the saved source document, not an unsaved form screenshot, as transaction evidence.

Bill QR shares a signed source document. Client QR shares a **live ledger** with anyone holding it. Confirm recipient and authorization; avoid sending it in public groups/tickets. Reprint should retain a working current client link; explicit rotate/revoke invalidates previous access. Key changes may require reissue. Public data unavailable after revoke/inactive/transfer is deliberate.

## 7. Trackers are not accounting

**Tasker:** follow NEW→NOTED→LOADED→DISPATCHED→DELIVERED. Admin manages tasks/deadlines/cancel/reopen/delete. After delivery, Open in Sale pre-fills the sale screen; it does not save the sale. Check actual saved sale before assuming goods/accounting posted.

**Payment Promises:** amount/deadline/party tracker. Completing it acknowledges tracking state only; record the real payment in Accounts.

**Private Client Follow Up:** restricted username-based board. Select correct tab; record client/prospect, subject and future time; snooze/done/reopen and missed reason independently. Overdue dialog/siren needs valid resolution. Audio may fail in muted/background/autoplay-blocked browsers; use a manual operational follow-up process too.

**Collections notifications:** open receivable contact/reminder/risk queue, separate from the private board. Understand the screen's resolution meaning before changing it.

## 8. Administrator responsibilities

- Assign named users and least privileges; review active sessions/suspension and read-only access.
- Manage company/currency/terms, safe public origin, account classification, materials/services/linking and stable codes.
- Explain theme preference (browser can override server) and sidebar customization; hidden menu is not access enforcement.
- Restrict logs, Data Lab/import/export, raw data, backups and repair/wipe access.
- Verify actual backup artifacts and independent restoration with operations. The maintenance CLI is currently broken; a configured daily backup screen or cron entry is not proof of protection.
- Stage all imports/repairs and require finance approval; clean snapshot import can replace users/data.
- Review personal-data retention/public photos/public ledger links and sensitive historical artifacts.

## 9. Safe support report

Include screen/action, timestamp/timezone, build, reference/error code, selected date/range/unit, expected/actual and whether the operation may have saved. Provide sanitized screenshots only. Never send password, private client balances/full database or a raw QR token in an ordinary ticket. See [problem/incident process](19_INCIDENT_PROBLEM_MANAGEMENT.md).

## 10. Training acceptance

A trainer should observe a synthetic purchase→sale/booking→payment→return→close flow, plus correct use of trackers and a permission-denied/error scenario. Finance validates interpretation; operator demonstrates safe escalation. Record practice evidence and unresolved questions; this guide alone does not certify a trained user.
