# 11 · User acceptance test plan and sign-off

**Status:** Proposed business UAT. **All cases below are NOT EXECUTED in this documentation task.** Existing pytest results are a separate technical evidence set.

## 1. Entry criteria and test data

Use an isolated staging database, no real mail recipients, stable test secret/key, workers off except during a deliberate scheduling test, and a known-good staged backup. Assign product/finance/operations testers and record build SHA, host, browser/printer, test date and actual results.

Create clearly synthetic clients A/B, supplier S, transporter T, two bagged materials, linked Open Cement KG item, one non-stock delivery service, driver D, cash/bank accounts and limited/read-only users. Do not use historical customer names in screenshots/reports.

### Numeric fixtures (reset between independent scenario groups)

- **P (purchase):** 100 bags @ PKR 1,000; INVENTORY freight 10,000 paid to transporter separately; EXPENSE loading 2,000 selected for supplier billing. Expected supplier credit 102,000; total landed stock 110,000, rate 1,100/bag; separate P&L expense 2,000 at receipt. No payment on receipt.
- **S (credit sale):** using P stock, sell 20 bags @1,500, no discount; collect 10,000 now. Revenue 30,000; COGS 22,000; gross product margin 8,000 before other expenses; stock 80 bags; remaining bill amount 20,000. Later receipt 5,000 leaves 15,000. Return two source bags without cash refund credits 3,000/restores 2,200 cost and stock; resulting source debt 12,000 under this isolated fixture.
- **B (booking):** order 10 bags @1,500; advance 3,000; supply four. Order 15,000, supplied revenue 6,000, supplied cost 4,400, undelivered nominal value 9,000. Confirm client obligation/advance and delivered-only due labels separately; no extra advance receipt/revenue.
- **C (count):** cash opening 50,000 + actual receipts 10,000 − payments 7,000 = expected 53,000; counted 52,900 gives −100 difference and corresponding counter posting.
- **L (loan):** zero opening; receive 5,000 then repay/give 7,000. Closing principal −2,000 (party owes business); cash net −2,000; no operating income/expense from principal.

Figures assume no taxes, unrelated opening credits, other transactions, manual overrides or hidden filters. If the business disputes a formula, resolve and approve accounting policy before marking a test passed.

## 2. Case execution matrix

For each case record actual result, evidence location, tester/date and defect ID. “Expected” is not “observed.”

| Case | Requirement / actor | Steps and expected result | Current UAT status |
|---|---|---|---|
| UAT-01 | FR-001 / admin + user | Correct login works; wrong credentials fail; suspend a logged-in user and verify subsequent access denied; logout clears access. | Not run |
| UAT-02 | FR-002 / limited + read-only | Check allowed/denied module + API; POST without CSRF fails; read-only cannot post; verify documented GET side effects and least-privilege decisions. | Not run |
| UAT-03 | FR-003 / directory admin | Create A/B; give similar names; rename/suspend A; coded history remains A's and B's history is untouched; opening-credit ledger correct. | Not run |
| UAT-04 | FR-004 / admin + finance | Preview/shift supplier obligations and selected payments; check affected tables/balances; reclaim in staging and reconcile before/after. | Not run |
| UAT-05 | FR-005–006 / stock admin | Add material/category/Urdu name and service; inactive pickers correct; service can be billed but not received/counted/converted as stock. | Not run |
| UAT-06 | FR-007 / purchasing | Save multi-line receiving with date/reference; all IN rows exist; shared bill reference valid; no new cash/supplier payment. | Not run |
| UAT-07 | FR-008 / finance | Execute P; check supplier 102,000 vs landed 110,000 and EXPENSE 2,000; change billing selection in a fresh scenario without changing landed cost. | Not run |
| UAT-08 | FR-009 / Accounts | Pay material, supplier-selected expense and transporter charge separately; no overpayment/duplicate; void payment restores correct payable/cash. | Not run |
| UAT-09 | FR-010 / cashier | Full cash sale posts one money receipt/stock OUT and printable source document; stock/money/P&L reconcile. | Not run |
| UAT-10 | FR-010,015 / cashier | Execute S receipt portion; later receive 5,000; account and source balance agree; retry same supported key does not duplicate. | Not run |
| UAT-11 | FR-011,024 / booking clerk | Execute B; verify advance not duplicated; partial supply recognizes only delivered revenue/cost; material balance and undelivered note correct. | Not run |
| UAT-12 | FR-010–011 / cashier | Mixed sale consumes remaining booked quantity then adds chargeable excess; no duplicate revenue, discount or FIFO consumption. | Not run |
| UAT-13 | FR-012 / booking operator | Cancel eligible undelivered quantity, inspect retained/cancelled values; revert; delivered allocations/history remain valid. | Not run |
| UAT-14 | FR-013 / cashier | Hold/resume/delete draft; no posted stock/money effect until Save; double-click/network retry posts once for supported key. | Not run |
| UAT-15 | FR-014 / sales + finance | Execute S two-bag return and a booked return in a fresh scenario; stock/cost/debt reverse once; over-return refused atomically. | Not run |
| UAT-16 | FR-015–016 / finance | Distinguish return credit, actual refund and waive-off; delete/void the receipt and verify correct original bill reopening, not phantom new debt. | Not run |
| UAT-17 | FR-017–018 / admin + accountant | Valid account hierarchy accepted; contradictory fields refused; cash→bank transfer has correct two legs and no income; finalized period rejects prohibited edit. | Not run |
| UAT-18 | FR-019 / accountant | Execute L; labels change correctly when crossing zero; principal/cash links reconcile; edit/delete follows policy/audit. | Not run |
| UAT-19 | FR-020 / stock counter | Count material below/above system, record sourced loss/surplus with reason; movement, mirror and P&L effect align; services excluded. | Not run |
| UAT-20 | FR-021 / stock user | Convert 1 bag to 50 KG, sell 45, lose 5; validate layer/source conservation; no cross-brand link; no reversal after consumption; duplicate save once. | Not run |
| UAT-21 | FR-022–023 / yard + Accounts | Dispatch and allocate driver rent; pay part/FIFO, inspect driver ledger/footer; void payment reverses money, not supplied goods. | Not run |
| UAT-22 | FR-024–025 / finance | Compare client/supplier/party ledgers, net payables and gross open bills using opening credit and advance scenarios; source drill-down explains difference. | Not run |
| UAT-23 | FR-026 / owner | Set Decision Ledger range; opening + movement = closing; late return excluded/included by cutoff; quantities separated by unit; balance matches as-of detail. | Not run |
| UAT-24 | FR-027 / accountant | Rename/suspend used Cash Flow masters; history retained, stale new-entry form refused; explicit purge vs void behavior understood. | Not run |
| UAT-25 | FR-028 / accountant | Execute C; save count posts −100 paired difference once; repeat/save/lock/unlock/edit/clear and next-day opening behave consistently. | Not run |
| UAT-26 | FR-029 / finance owner | Reconstruct revenue/cost/expense from independent source facts; booking advance/payment excluded; GRN EXPENSE at receipt; estimated/unresolved cost visible and correctly treated. | Not run |
| UAT-27 | FR-030 / accountant | Trace one event across register source/subledger/account/projection; money counted once; inspect mismatch/tombstone; CSV matches filtered all-page rows. | Not run |
| UAT-28 | FR-031 / operator + recipient | English/Urdu single/duplicate sheets, terms and PDF/browser fallback; font/digit/margin readability; scan bill QR and reject tampered token. | Not run |
| UAT-29 | FR-032 / client admin + recipient | Print/reprint same current client QR; observe live ledger; revoke/rotate old link unavailable; inactive/transferred client unavailable; no app controls/cache. | Not run |
| UAT-30 | FR-033 / collections user | Queue contains eligible open credit bills; log contact/reminder/risk; resolve/mark with correct financial meaning and access limits. | Not run |
| UAT-31 | FR-034 / admin + clerk | Full Tasker stages, invalid transition, overdue/reset, plan-vs-actual, cleanup, delivered Open in Sale; no sale/stock/money until actual sale Save. | Not run |
| UAT-32 | FR-035 / admin + clerk | Create future promise using live-balance picker; overdue/audio/complete/reset permissions correct; completing does not post a payment. | Not run |
| UAT-33 | FR-036 / allowlisted + other | Tabs and names isolated; save into newly created tab; snooze/done/missed reason; blocker resolves only by valid action; other users denied. | Not run |
| UAT-34 | FR-037 / admin | Master workbook preview/import/export + Data Lab correction on staging; invalid rows/report and missing pandas behavior clear; no silent misselection. | Not run |
| UAT-35 | FR-038 / admin + operations | Verify source, separate backup, snapshot import, real progress/status, schema/count/index/FK verification, restart/login; incompatible source preserves target. | Not run |
| UAT-36 | FR-039 / migration owner | Template headers/required/reference errors and duplicates; supported masters import; transaction template import remains deliberately blocked. | Not run |
| UAT-37 | FR-040–042 / admin + operations | Audit actor/diff/log visibility; sidebar/theme; independent DB+uploads/key backup, encrypted email/decryption if enabled, staged restore and reconciliation. CLI blocker must first be fixed. | Blocked pending AUD-001 + staging |
| UAT-38 | FR-043 / admin + finance | Read-only diagnosis repeated without financial mutation; preview/authorized wipe/repair only on disposable copy with backup and invariant evidence. | Not run; destructive staging approval required |

## 3. Non-functional acceptance sessions

Separate sessions are required for two-operator saves and lock contention, realistic record volumes, partial failure/rollback, disk full, backup failure, restored key/QR continuity, TLS/proxy cookies, private/public access review, real keyboard/mobile/printing/audio/zoom and target-host journaling. Existing integration/DOM tests do not substitute for these sessions.

## 4. Exit criteria

- All business-critical relevant cases executed with retained evidence and finance owner approval.
- No unaccepted critical/high issue affecting money, stock, confidential data or recovery.
- Confirmed backup schedule and independently restorable copy; known CLI/journal hazards resolved or approved compensating procedure tested.
- All deviations identify business impact, workaround, owner and expiry/retest date.
- Training/support contact list and rollback/incident ownership ready.

## 5. Sign-off record

| Approver | Name | Decision/date | Evidence / exceptions |
|---|---|---|---|
| Product/business owner | Unassigned | Pending | — |
| Finance/accounting owner | Unassigned | Pending | — |
| Operations/recovery owner | Unassigned | Pending | — |
| Technical/QA owner | Unassigned | Pending | — |
| Security/data owner | Unassigned | Pending | — |

Use [test execution](templates/TEST_EXECUTION.md) and [approval](templates/APPROVAL.md). No signatures or acceptance have been fabricated.
