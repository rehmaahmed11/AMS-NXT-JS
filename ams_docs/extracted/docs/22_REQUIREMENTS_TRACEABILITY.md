# 22 · Requirements traceability and coverage matrix

**Status:** Reconstructed source→design→verification map. **Presence in this matrix is not proof of full acceptance.**  
Requirements: [SRS](02_SOFTWARE_REQUIREMENTS.md); business cases: [UAT](11_UAT_ACCEPTANCE.md) (all pending); actual results: [tests](10_TEST_STRATEGY.md).

## 1. Reading conventions

Source paths below are relative to the repo. Services named without a directory are under `app/services/`; test names are under `tests/`. Design numbers refer to the numbered document titles in [the index](README.md). “Partial” means specific assertions exist, not end-to-end proof. “Observed” means source inspection without a dedicated current acceptance test. `VAL-*` refers to [validation probes](appendices/validation-probes.json).

## 2. Functional traceability

| ID / capability | Principal implementation | Design docs | Current verification / gap | UAT |
|---|---|---|---|---|
| FR-001 Access/session | `app/blueprints/auth.py`; `permissions.py`; `login_throttle.py`; `models/core.py` | 04,07,09 | VAL-BOOT login/CSRF; other suites authenticate fixtures; full suspended/session/throttle matrix open | 01 |
| FR-002 Permissions/read-only | `app/hooks.py`; `constants.py`; local route guards | 05,07,09 | Partial cash-flow/conversion/board access tests; no exhaustive alias/IDOR matrix; AUD-009 | 02 |
| FR-003 Clients/history | `app/blueprints/masters/`; `client_identity.py`; `finance_clients.py` | 03,05,06 | `test_client_record_visibility.py`, client ledger tests; transfer/reclaim full chain open | 03 |
| FR-004 Suppliers/shift | `app/blueprints/masters/shift_supplier_ledger.py`; `supplier_ledger_shift.py` | 03,05,06 | Observed; dedicated supplier-shift acceptance open | 04 |
| FR-005 Material masters | `app/blueprints/masters/`; `models/catalog.py` | 06,08 | `test_cement_conversion.py` category/link cases; broader master UAT open | 05 |
| FR-006 Non-stock services | `lookups.py` service resolver; sales/GRN/stock handlers | 03,05,26 | Partial conversion/service guard tests; broader service sale/book/return chain open | 05 |
| FR-007 GRN receiving | `app/blueprints/ops/grn.py`; `grn_svc.py` | 03,05,06 | VAL-BOOT empty page; purchase fixtures in conversion; full no-payment chain open | 06 |
| FR-008 Landed costing/billing | `grn_costing.py`; `grn_costs.py`; `models/stock.py` | 03,05,26 | Partial FIFO/conversion fixtures; independently numeric multi-charge UAT open | 07 |
| FR-009 Purchase settlement | `grn_payments.py`; `blueprints/accounts/grn_payments.py` | 03,05,07 | Observed + indirect financial fixtures; obligation/overpay/edit/void UAT open | 08 |
| FR-010 Sales | `app/blueprints/sales/_direct_sales_add_direct_sale.py`; `sales_core.py` | 03,05,07 | Partial date/chronology/conversion/register tests; full five-category chain open | 09,10,12 |
| FR-011 Booking/advance/supply | `app/blueprints/sales/bookings.py`; `pricing.py`; `financial_ledgers.py` | 03,05,26 | Client booking/pending tests and Decision Ledger; complete paid-now allocation UAT open | 11,12 |
| FR-012 Booking cancel/revert | `app/blueprints/ledgers/booking_cancel.py`; `booking_cancel_plan.py` | 03,05 | Partial cancelled/open ledger assertions; full cancel/revert finance chain open | 13 |
| FR-013 Draft/idempotency | Sales hold/resume/delete modules; `drafts.py`; sale handler | 05,07,08 | Some transaction flows exercised; dedicated full draft/failure/retry acceptance open | 14 |
| FR-014 Returns | `app/blueprints/sales/returns.py`; `return_discounts.py`; `void_rebuild.py` | 03,05,26 | Decision Ledger returns + conversion sale/return stock tests; full credit/refund UAT open | 15 |
| FR-015 Receipts/refunds | `app/blueprints/sales/payments.py`; `payments_crud.py`; `accounting.py` | 03,05,06 | Client ledger/register/chronology partial; full edit/void/closed-period/stale UAT open | 10,16 |
| FR-016 Pending bills/waives | Sales bills modules; `finance_clients.py`; `financial_ledgers.py` | 03,05,26 | Client pending/booking tests; manual/derived distinction partial | 16 |
| FR-017 Account hierarchy | `blueprints/accounts/account_form.py`, `classification.py`, `accounts_crud.py` | 05,06,08 | Observed; dedicated classification lifecycle matrix open | 17 |
| FR-018 Account transactions | `blueprints/accounts/transactions.py`; `accounting.py`; period/reconciliation services | 03,05,06 | Register/cash-flow fixtures partial; independent transfer/period UAT open | 17 |
| FR-019 Loans | `loan_register.py`; `blueprints/accounts/loans.py`; `models/cash.py` | 03,05,26 | Observed; sign-crossing principal/linked-leg UAT open | 18 |
| FR-020 Stock/count/loss | `stock_adjustments.py`; `blueprints/inventory/stock.py`, `lost_ledger.py` | 03,05,26 | Conversion/loss/report tests partial; broader physical-count batch UAT open | 19 |
| FR-021 Cement conversion | `cement_conversion.py`; `blueprints/inventory/cement_conversion.py`; conversion models | 03,05,06,07 | 50 conversion cases, incl. stock/cost/idempotency/reversal/concurrency assertions | 20 |
| FR-022 Dispatch/tracking | `app/blueprints/ops/_dispatch_*.py`; `ledgers.py` | 03,05,08 | Chronology/ledger fixtures partial; dispatch edit/delete chain open | 21 |
| FR-023 Delivery people | `driver_payments.py`; ledger/master handlers; sales allocation | 03,05,06 | `test_delivery_person_totals.py` + register partial; payment lifecycle open | 21 |
| FR-024 Client ledgers | `financial_ledgers.py`; `finance_clients.py`; client ledger routes | 03,05,26 | Client ledger booking/pending/row order, Decision Ledger, visibility suites | 22 |
| FR-025 Supplier/party ledgers | `financial_ledgers.py`; `ledgers.py`; `grn_costing.py` | 03,05,26 | Promise picker/register indirect checks; complete obligation/settlement UAT open | 22 |
| FR-026 Decision Ledger | `decision_ledger.py`; ledger handler | 05,08,26 | Category/return/time-filter suites: 22 cases | 23 |
| FR-027 Cash Flow masters/data | `cash_flow_svc.py`; cash flow routes/models | 03,05,06 | 61 Cash Flow master-data cases; consolidated flow totals not wholly covered | 24 |
| FR-028 Daily close/counter | `cash_day_recon.py`; `recon_counter.py`; `models/cash.py` | 03,05,26 | Register/source assertions partial; full count/save/lock/unlock/forward-day UAT open | 25 |
| FR-029 P&L | `profit_loss.py`, `profit_loss_breakdown.py`, `profit_loss_exports.py` | 03,05,26 | Conversion/service fixtures assert some COGS; broad recognition/confidence UAT open | 26 |
| FR-030 Unified register | `entries_register.py`; `blueprints/accounts/register.py` | 05,07,08 | 9 register cases including canonical money/projections/tombstones/CSV | 27 |
| FR-031 Bills/Urdu/PDF | `bill_urdu.py`; `urdu_receipt.py`; `files_pdf.py`; bill/public verification handlers | 07,08,09 | 8 Urdu receipt cases + partial source fixtures; physical browser/printer/QR UAT open | 28 |
| FR-032 Client QR | `client_qr.py`; `_client_ledger_qr.py`; public verification routes | 07,08,09 | Source reviewed; comprehensive lifecycle/recipient/host checks open | 29 |
| FR-033 Collections | Notification routes; `models/followup.py` | 03,08,09 | Observed; dedicated collection-queue/risk/contact/reminder UAT open | 30 |
| FR-034 Tasker | `blueprints/tasker/`; `models/tasker.py`; browser JS | 03,05,07,08 | 39 Tasker cases; real-device audio/plan UX still open | 31 |
| FR-035 Promises | `blueprints/payment_promises.py`; promises models; siren JS | 03,05,07,08 | 4 promise cases + standalone shared-siren JS | 32 |
| FR-036 Private follow-up | `blueprints/client_followup/`; `followup_access.py`; models/JS | 05,07,08,09 | 13 cases incl. focused jsdom rerun; VAL-FOLLOWUP predicate; policy gap AUD-008 | 33 |
| FR-037 Workbook/Data Lab | `blueprints/import_export/`; `blueprints/data_lab.py`; import job services | 05,07,18 | Partial import-progress/DOM assertions; broad workbook/Data Lab acceptance open | 34 |
| FR-038 SQLite snapshots | `full_db_sync/`; `_pages_full_db.py` | 05,06,07,18 | 8 snapshot cases + progress/dialog tests; production cutover not performed | 35 |
| FR-039 Controlled legacy | `legacy_migration.py`; `app/blueprints/migration.py` | 05,18 | Observed adapter restriction; current master-import UAT open | 36 |
| FR-040 Audit/log/presence | `activity_capture.py`, `system_logs.py`, `app/hooks.py`, `utils/audit.py` | 05,09,15 | Partial events/register tombstones; full raw-SQL/capture/retention assurance open | 37 |
| FR-041 Settings/theme/nav | System settings handlers; `sidebar_nav.py`; theme/UI JS | 08,09,14 | VAL-BOOT settings GET; broader persistence/access/browser UAT open | 37 |
| FR-042 Backup/restore | `maintenance.py`; `daily_backup.py`; `backup_crypto.py`; maintenance CLI | 14,15,16 | VAL-MAINTENANCE-CLI **fails**; restore/SMTP not executed; AUD-001/006/011/020 | 37 |
| FR-043 Diagnostics/repair | System/misc/admin/data-check/wipe tools | 09,15,17 | VAL-BOOT system report only; destructive paths deliberately not run | 38 |

Glob-like source paths in this overview are grouping notation; the [file manifest](appendices/file-manifest.csv) resolves exact names. Test names in the coverage column identify existing suites, not a claim every requirement clause was asserted.

## 3. Non-functional traceability

| ID | Design / principal evidence | Current qualification / acceptance gap |
|---|---|---|
| NFR-001 Integrity | 05/06; FK listener, transactions; snapshot/conversion tests; VAL-BOOT | Fresh technical checks clean; broad crash/fault/source invariants open |
| NFR-002 Money | 05/26; `utils/money.py`, `pricing.py`, costing/payment minor fields | Shared helpers observed; legacy float consumers need incremental reconciliation |
| NFR-003 Concurrency | 05/10; busy/error services, source keys, conversion concurrency test | One path validated, general workload/capacity/retry side effects unproven |
| NFR-004 Time/order | 07/26; chronology/date/Decision Ledger suites | Targeted current regressions passed; mixed legacy types still require care |
| NFR-005 Security | 09; hooks/auth/local guards; CSRF-on VAL-BOOT | AUD-003/004/008/009/010; no penetration test or complete access matrix |
| NFR-006 Privacy | 09/18; export redaction, QR headers/log masking | Historical sensitive artifacts/photos/settings/host logs need review |
| NFR-007 Recovery | 14/16/17; manifest/daily/crypto services | CLI broken; full drill and approved RPO/RTO open |
| NFR-008 Portability | 13/14; dependency profiles, local Python 3.11 validation | Actual host/native/browser support not certified |
| NFR-009 Performance | 04/10/15; caches/lazy fragments/SQLite budgets | No P95/load benchmark or approved budget |
| NFR-010 Observability | 05/15/19; safe app handler, log references | WSGI boot disclosure and external-monitor coverage gaps |
| NFR-011 UX/accessibility | 08/11/28; receipt/DOM tests | No complete keyboard/WCAG/device/audio/physical-print sign-off |
| NFR-012 Maintainability | 12/13/20/31; module/symbol/route inventories | Proposed governance; wildcard/large-file debt and absent tracked CI |
| NFR-013 Upgrade safety | 06/18; 18 migrations + snapshot regression suite | Partial SQL application/index relaxation/recovery require rehearsal |
| NFR-014 Isolation | 04/14; WSGI/main/worker gates; disposable scanner/probes | WSGI off observed; main defaults on unless explicitly disabled; host schedule unverified |

## 4. Coverage maintenance rule

On every relevant change update requirement, source, test, UAT, risk and runbook references together. Add exact case IDs/assertions for new tests. Keep results per execution/build; never convert historical passes, source observations or proposed UAT into validated acceptance. Use [quality plan](30_QUALITY_ASSURANCE_PLAN.md) for release gating.
