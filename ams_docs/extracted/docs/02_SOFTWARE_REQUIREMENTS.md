# 02 · Software requirements specification (SRS)

**Status:** Reconstructed acceptance baseline. “Shall” requires owner approval and is not a claim of complete test coverage.  
**Authority:** [document control](00_DOCUMENT_CONTROL.md) · [traceability and evidence](22_REQUIREMENTS_TRACEABILITY.md).

## 1. System boundary and conventions

The system is the current single-store Flask web application, its SQLite runtime database, permanent uploaded images, generated/exported artifacts and explicitly scheduled maintenance. Browser printing/audio, the host filesystem, SMTP and any public reverse proxy are external dependencies.

- **PKR** is the default currency; financial presentation normally uses two decimals.
- Most application timestamps are naive `Asia/Karachi` local time. Some transport/maintenance metadata uses UTC; each interface must state which.
- `entry_seq` is a permanent display identifier, **not** the primary chronological sort key. Posting timestamp is ordered before sequence/ID where the current tests prescribe it.
- Legacy endpoint aliases are compatibility entry points to existing handlers, not separate business functions.
- `is_void`, cancellation, suspension, archival and hard delete are different operations.
- A global permission mapping is only one layer; authentication decorators and local admin/policy guards also apply.

## 2. Functional requirements

| ID | Requirement and principal acceptance criterion | Current qualification |
|---|---|---|
| FR-001 | Authenticate an active user, reject invalid/suspended credentials, support logout, and reject unsafe login redirects. Successful legacy-password authentication upgrades the stored representation. | Observed; current-status loader applies to existing sessions; production cookies need host validation. |
| FR-002 | Enforce module permissions and read-only mode on normal mutating methods; denied API calls shall not return protected data. | Central map + local guards; not every endpoint is mapped; GET-side effects and username-specific access need review. |
| FR-003 | Maintain client codes, categories, contact data, opening balances, activation and controlled transfer/reclaim without another client's coded history being reassigned. | Targeted ownership/visibility and ledger tests exist. |
| FR-004 | Maintain suppliers/opening balances and preview/execute/reclaim supplier-ledger reassignment while preserving document/payment linkage. | Observed; comprehensive current shift UAT remains required. |
| FR-005 | Maintain material categories, codes, units, Urdu names and active status. Open Cement destination items shall retain an explicit bagged-source link. | Reserved Open Cement category and link tests exist. |
| FR-006 | Maintain billable non-stock services; prevent them from entering physical stock, receiving, counting or conversion paths. | Name-based compatibility resolver; service price is entered per transaction line. |
| FR-007 | Post a multi-item GRN and matching inventory movements with supplier, reference and posting date; receiving itself shall not create a new payment. | New LANDED path differs from legacy imported paid fields. |
| FR-008 | Allocate INVENTORY charges to GRN lots by supported basis; separate EXPENSE charges; compute supplier billing per charge independently of landed cost. | Authoritative `grn_costing`; exact minor-unit allocations. |
| FR-009 | Settle GRN material, supplier-billed expenses or third-party charges from Accounts; prevent settlement exceeding the selected obligation and reverse voided payment effects. | Observed; full finance-chain acceptance still required. |
| FR-010 | Post Cash, Credit Customer, Open Khata, Booking Delivery and Mixed Transaction sales with validated item identity, quantities, prices, stock/cost and linked accounting effects. | Paths use distinct booking/chargeable treatment; negative-stock policy is configuration-dependent. |
| FR-011 | Create/edit bookings, store per-line discounts, record Paid Now in the receiving account, and allocate supplied quantities without treating the advance as a second receipt/revenue. | Targeted due/fulfilment tests; edits preserve referenced item IDs. |
| FR-012 | Cancel eligible unfulfilled booking quantities/value and allow controlled reversal, retaining original/cancelled quantities for explanation. | Observed; delivered allocations and financial effects must be preserved. |
| FR-013 | Hold/resume/delete sale drafts without posting trading effects; same supported idempotency key/payload shall not duplicate a sale. | Idempotency is path-specific, not a universal HTTP guarantee. |
| FR-014 | Return normal or booked goods within eligible quantities, restoring stock and reversing the correct revenue/discount/cost once; actual refund shall remain distinct. | Conversion tests exercise a stock chain; Decision Ledger return regressions exist; wider return UAT required. |
| FR-015 | Create/edit/delete/void client receipts/refunds with stable identity, correct cash/bank account, settlement, waive-off separation and closed-period protection. | Minor units, revisions and idempotency are implemented in payment services. |
| FR-016 | List and manage manual/derived pending bills and bill documents without creating duplicate receivables from projection rows. | Net current payables and gross open-bill totals intentionally differ. |
| FR-017 | Classify accounts through the controlled category→subcategory→type registry with compatible channel/entity details and active/inactive/archived state. | Account master operations have local admin restrictions. |
| FR-018 | Post receipts, expenses, payments/transfers and controlled corrections; balances shall reconcile to opening plus active ledger movements; finalized periods shall be respected. | Not a certified statutory double-entry general ledger. |
| FR-019 | Track two-way principal borrowing/lending, positive/negative opening principal and linked cash movements without recognizing principal as operating income/expense. | Canonical movement types `received` and `repaid`; terminology depends on running sign. |
| FR-020 | Display per-material stock and valuation; record physical counts/loss/surplus as sourced adjustments; exclude services and preserve cost/source evidence. | Material mirrors and movement ledger must reconcile; stock count writes are not harmless report actions. |
| FR-021 | Convert traceable bagged stock into its linked Open Cement KG item atomically and idempotently; conserve transferred cost; block reversal after destination consumption. | 50 parametrization-independent test functions cover conversion and related behavior. |
| FR-022 | Record/edit/delete dispatch movements and provide dated tracking/material history with source references and policy enforcement. | Legacy textual bill/material linkage remains relevant. |
| FR-023 | Allocate delivery rent to one or more delivery people, record payments and expose consistent per-person outstanding ledger totals. | Delivery ledger and table-total regressions exist. |
| FR-024 | Render client financial/material ledgers and current payables consistently, including opening credit, advances, bookings, undelivered information and as-of filtering where supported. | Several targeted current tests; do not sum `PendingBill.amount` as net client debt. |
| FR-025 | Render supplier and third-party ledgers from obligations/settlements with matching payment and payable summaries. | Supplier material/charge billing is driven by one costing authority. |
| FR-026 | Produce the category-wise Decision Ledger for the selected time window, including opening/movement/closing and booked returns; keep quantity buckets per unit. | Dedicated date/category/return tests. |
| FR-027 | Consolidate cash flow from canonical sources, permit sourced manual entries, and manage category/subcategory/party masters without losing linked history. | Used-master delete restrictions and explicit purge behavior are tested. |
| FR-028 | Save physical cash/bank counts, calculate differences, post paired counter-account effects, lock/unlock days and propagate forward opening changes without duplicate postings. | Counts can post differences before lock; locking defaults uncounted amounts to expected but is not physical evidence. |
| FR-029 | Produce read-only P&L/detail/export projections with supplied-booking recognition, FIFO/recorded/estimated/unresolved cost disclosure and no double-counted settlements. | Current GRN EXPENSE charges accrue at receipt; old blanket cash-basis descriptions are not authoritative. |
| FR-030 | Expose source, subledger, account posting, projection, exception and deleted-audit rows in the unified register while counting each canonical money movement once. | Dedicated register tests include filters, CSV, tombstones and chronology. |
| FR-031 | Render supported English/Urdu receipts, configurable Urdu terms, browser/PDF alternatives and signed public bill links. | Native dependencies/fonts and physical print/QR readability need acceptance on target devices. |
| FR-032 | Generate/reprint/revoke/rotate client ledger QR links with eligible-client checks, private no-cache response and unavailable invalid/revoked links. | Staff dialog GET may generate/rotate an undisplayable QR; key persistence matters. |
| FR-033 | Manage the open-credit collections queue, contacts, reminders, risk override and resolution with appropriate module access. | This changes collection state; it is not the isolated follow-up or promises board. |
| FR-034 | Track Tasker stages/deadlines/timing/cleanup; restrict create/reset/cancel/reopen/delete to admin; let signed-in users advance valid stages; hand off to Sales only after delivery with sales permission. | Isolated task data; board/alarm reads may update alarm/cleanup state. |
| FR-035 | Track supplier/party payment promises and overdue alarms independently of accounting; admin creates/reschedules/deletes and signed-in users can complete a pending promise. | Completion never records payment; picker reads authoritative balances. |
| FR-036 | Restrict the private tabbed follow-up board to the implemented allowlist, isolate notes by tab, support snooze/done/reopen/missed reason and blocking overdue alarm. | Actual predicate checks username, not admin role or immutable user ID; approval needed. |
| FR-037 | Support documented spreadsheet preview/import/export and Data Lab review with clear validation/progress and restricted access. | Optional pandas; separate legacy/full-raw/job routes have different contracts and gates. |
| FR-038 | Export/verify/import SQLite snapshots with pre-import backup, source validation, target schema preservation, explicit legacy defaults and integrity/FK/count reporting. | Clean replace replaces users too unless excluded; append is PK-based, not semantic merge. |
| FR-039 | Supply controlled legacy templates, row validation/errors/duplicate mapping and import only the currently enabled master types. | Transaction templates remain import-blocked pending approved adapters. |
| FR-040 | Capture auditable mutations, logins, aggregated page views, technical errors and presence with restricted log viewing and bounded file logs. | Coverage is model/path-specific and best-effort in parts; not immutable external evidence. |
| FR-041 | Maintain business/display settings, terms, theme preference and permission-aware custom sidebar with safe fallback. | Sidebar visibility is not authorization; server theme can be overridden by saved browser preference. |
| FR-042 | Create validated backup artifacts, apply safe retention, expose status and perform controlled restoration/cleanup. | **Known gap:** maintenance CLI fails before execution; daily DB-only backup is distinct from uploads-inclusive backup. |
| FR-043 | Expose integrity diagnostics, preview controlled wipes and perform authorized repair/reset with explicit safety evidence. | Dangerous paths excluded from this scan's execution; diagnosis must not be confused with automatic safe repair. |

## 3. Non-functional requirements

| ID | Acceptance contract | Baseline / target distinction |
|---|---|---|
| NFR-001 Integrity | Failed transactional posting shall not leave partial source, stock or ledger state; active FKs shall validate. | Fresh DB FK/quick/integrity checks validated; exhaustive crash/fault testing open. |
| NFR-002 Monetary accuracy | Authoritative minor-unit fields and Decimal half-up helpers shall preserve cents/paisa and exact allocation totals. | Legacy float columns remain; all new calculations should reuse canonical helpers. |
| NFR-003 Concurrency/retries | Supported idempotent flows shall not duplicate effects; SQLite contention must fail safely and clearly. | Retry/BEGIN IMMEDIATE mechanisms and a conversion concurrency test exist; general multi-user capacity unmeasured. |
| NFR-004 Time/order | Selected valid posting dates shall be honored and history sorted chronologically before pagination; permanent numbers shall not be renumbered by edits. | Current chronology/date regression tests exist; normalize legacy mixed date types explicitly. |
| NFR-005 Security | Server-side authorization, CSRF and secure transport/cookie policy shall protect all confidential/mutating paths. | CSRF-on fresh probe validated; startup traceback/default credentials/access gaps remain. |
| NFR-006 Privacy | Secrets, raw QR bearer tokens and unnecessary personal data shall not be exposed through documents/logs/exports. | Some redaction exists; snapshot hashes remain sensitive and photo paths may be public. |
| NFR-007 Recoverability | Independent validated DB + uploads + key/config recovery must meet approved RPO/RTO. | Proposed RPO ≤24h/RTO ≤4h; neither approved nor demonstrated. CLI blocker remains. |
| NFR-008 Portability | Core shall run with documented Python/core deps; optional PDF/data functions shall fail/degrade clearly. | Python 3.11 local validation; historical Python 3.13 claims are not this run. |
| NFR-009 Performance | Representative target-host workloads shall meet approved latency/memory/lock budgets. | Proposed measurement plan only; no current P95 production benchmark. |
| NFR-010 Observability | Failures shall be diagnosable by reference/status/logs without disclosing internals to untrusted users. | In-app handler exists; WSGI bootstrap fallback violates the desired disclosure boundary. |
| NFR-011 Usability/accessibility | Forms, dense tables, Urdu/English printing and alarms shall work with keyboard, responsive layouts and intended devices. | Shared primitives observed; formal WCAG/device/audio acceptance not performed. |
| NFR-012 Maintainability | Each change shall identify impacted requirements, data, tests, operational controls and release provenance. | This documentation baseline enables the process; no CI configuration is currently tracked. |
| NFR-013 Upgrade safety | Migrations/imports shall preserve evidence and refuse unsupported gaps without silently dropping populated data. | 18 migrations and snapshot regression tests; migration files can partially apply, so backups/rehearsal remain mandatory. |
| NFR-014 Operational isolation | Web workers shall not run unrequested scheduled balance/backup work; test/harness workloads shall use disposable stores off production. | `wsgi.py` removes worker flag; `main.py` enables it by default unless operator sets 0 first. |

## 4. Interface and data requirements

- Browser HTML forms, JSON fetch/XHR and binary downloads are the current interfaces; no universal response envelope/version is promised.
- Mutating HTTP requests use session `_csrf_token` form input or `X-CSRF-Token` / `X-CSRFToken` header.
- Default request body cap is **64 MiB** (`MAX_UPLOAD_MB`), subject to lower host/proxy constraints.
- New reference-bearing effects should identify `source_module/source_table/source_id/source_bill_no` or the equivalent source type/id marker; older name/bill text remains supported.
- Backup/export/import formats are distinct: SQLite `.amsdb` snapshot; daily `.db`; manifest-directory backup; optional `.amsenc`; spreadsheet workbook. They are not interchangeable restore inputs.
- A full schema field dictionary and every registered route are supplied in [appendices](appendices/README.md).

## 5. Acceptance and open decisions

Use [UAT](11_UAT_ACCEPTANCE.md) and [traceability](22_REQUIREMENTS_TRACEABILITY.md), not a blanket “feature complete” label. Minimum business acceptance includes partial booking supply, opening credits, returns, GRN charge billing, reconciliation counter effects, snapshot restart and independent restoration.

Open decisions: finance policy ownership; configurable private-board identity; broad reminder-board balance visibility; approved retention; performance/service targets; backup scheduling and key custody; allowed destructive operations; supported browser/printer/host matrix. All are recorded as **unapproved** until signed by the appropriate owner.
