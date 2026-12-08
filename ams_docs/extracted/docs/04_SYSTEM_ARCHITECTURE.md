# 04 · System architecture / high-level design

**Type:** As-is software design description (HLD).  
**Evidence:** `main.py`, `wsgi.py`, `app/__init__.py`, `app/hooks.py`, `utils/module_loader.py`, `utils/pkg_wire.py` and [runtime inventory](appendices/runtime-summary.json).

## 1. Architectural style and context

AMS is a **server-rendered modular monolith**, not a SPA/microservices system. Flask handles HTML pages, form posts, JSON polling/lookups, downloads and capability-protected public links. SQLAlchemy ORM and direct `sqlite3` operations share file-backed SQLite storage. Business logic is split across explicit domain services and substantial legacy route implementations.

![System context and execution boundaries](diagrams/system-context.svg)

```mermaid
flowchart TB
  Staff[Staff browser: forms, tables, print, polling] --> Web[Flask application]
  Public[QR recipient browser] --> QR[Public bill / client capability routes]
  Proxy[Optional host / reverse proxy] --> Web
  QR --> Web
  Web --> Domain[Domain services and projections]
  Domain --> ORM[SQLAlchemy ORM]
  Domain --> Raw[sqlite3 migration / snapshot services]
  ORM --> DB[(SQLite runtime file)]
  Raw --> DB
  Domain --> Files[Uploads, fonts, logs, temporary artifacts]
  Job[Explicit maintenance process] --> Backup[Validated backup / optional email]
  Backup --> DB
  Backup --> SMTP[Configured SMTP server]
```

Boundaries: browser↔app; public recipient↔capability endpoint; web process↔filesystem/database; maintenance↔backup destination; outbound SMTP; optional external proxy. Repository artifacts do not establish the actual live host configuration.

## 2. Deployment units

| Unit | Responsibility | Important limitation |
|---|---|---|
| `main.py` | Creates app and development server on `0.0.0.0:$PORT` | Sets background-workers flag to 1 only if absent; keep explicit 0 for a safe developer scan; not a production WSGI server |
| `wsgi.py` | Hosted entrypoint; sets default runtime DB/origin and exposes `application` | Forces web background work off; startup fallback exposes traceback (AUD-003) |
| Explicit maintenance process | Daily DB or manifest-directory backup, validation, cleanup, repair/report | `tools/maintenance.py` currently fails on missing `os`; scheduled jobs cannot be trusted until fixed |
| `python -m full_db_sync` | Stdlib snapshot/export/verify/import/backup CLI | Write operations require confirmation and operate on explicit files |
| Host storage | Runtime DB, uploads, logs/caches and separate backup location | SQLite locking/journal depends on filesystem; same-host backup is not disaster independence |

## 3. Source structure and responsibility

| Location | Layer / content |
|---|---|
| `app/__init__.py` | Factory, config/paths, authentication manager, registration, schema/migrations, logging and scheduler gates |
| `app/hooks.py` | CSRF, permissions/read-only gate, headers/cache, request/audit/presence capture, shared context |
| `app/blueprints/` | Core/auth, masters, sales, ops, ledgers, reports, settings/system, miscellaneous admin, legacy migration |
| `blueprints/` | Auto-loaded Accounts, Inventory, Import/Export, Data Lab, Admin, Tasker, Payment Promises, Client Follow Up |
| `app/services/` | Accounting, pricing, FIFO/costing, financial projections, documents, backup/import, errors, access, audit and maintenance |
| `app/services/api.py` | Explicit compatibility/public service export surface |
| `models/` | ORM registry grouped by domain, shared PK time and normalization/events |
| `full_db_sync/` | Pure-stdlib SQLite portable snapshot engine + CLI |
| `utils/` | Audit/session/money/reconciliation/export/module/package helpers |
| `templates/`, `static/` | Jinja pages/partials and browser JS/CSS/vendor/fonts; no JS bundler required |
| `tests/` | 20 Python test modules and three JS helper/test files |
| `tools/` | Mixed operational and legacy E2E/reset tools; do not assume all are safe/read-only |
| Historical folders and `amsv6.zip` | Prior evidence/snapshots/source bundle, not loaded application modules |

See [Python module inventory](appendices/python-modules.csv) and [source symbol inventory](appendices/source-symbols.csv) for full file/function coverage.

## 4. Registration and legacy wiring

Factory registers 11 core blueprints first, adds unprefixed endpoint aliases for legacy `url_for('...')` calls, then auto-loads eligible modules from `blueprints/`. The loader reads `MODULE_CONFIG`, honors `enabled=False` and prevents duplicate blueprint registration. `module_template` is disabled scaffolding.

Split packages still use `from ... import *` and `wire_package()` to copy missing symbols between submodules. Individual functions retain their original module globals; package wiring adds compatibility names without replacing already-defined symbols. Therefore the explicit service export module and post-wiring route map are more reliable than guessing imports from one facade file.

**Consequences:**

- 666 rules are not 666 independent features. Duplicate endpoint aliases account for much of the count.
- Static route declarations do not capture factory-added import-job routes and aliases perfectly.
- Import order and shared global state matter; regression tests should create more than one app when changing initialization.
- New code should prefer explicit domain imports over expanding wildcard coupling.

## 5. Startup sequence

1. Resolve instance root and runtime schema family/path; create required runtime directories.
2. Create a missing DB and selected journal mode, or reuse the existing file. Reusing does **not** enforce the new journal selection (AUD-002).
3. Load `SECRET_KEY` from environment or persisted instance key; configure sessions and template helpers.
4. Initialize ORM, per-connection FKs/busy timeout, central error handlers and Flask-Login loader.
5. Register blueprints/aliases/modules, request hooks, mutation busy retries and import-job routes.
6. Warm Jinja templates, with persistent bytecode cache when appropriate.
7. Test-mode path creates ORM tables and selected compatibility fields; ordinary path runs health guards/ORM compatibility/bootstrap/backfills. The optional `v44/SCHEMA_v4_4.sql` bundle is not shipped and is skipped.
8. Apply numbered migrations; failures abort startup. Earlier bootstrap exceptions are stored/logged as `AMS_BOOTSTRAP_ERROR`, so absence of a boot exception alone is insufficient health evidence.
9. Install permanent entry-number listeners and purge stale reconciliation state.
10. Start maintenance/daily threads only if the relevant explicit worker gates allow them. WSGI removes that permission.

Boot is not purely read-only: migrations, defaults, normalization/backfills and cleanup may write. Use a staged copy when inspecting unknown data.

## 6. Major business components

| Component | Authority / principal files | Key coupling |
|---|---|---|
| Inventory and FIFO | `Entry`, `GRNItem`, `grn_consumption.py`, `sales_core.py` | Sales, booking supply, returns, conversions, loss valuation |
| Purchase costing/payables | `grn_costing.py`, `grn_payments.py` | Supplier/party ledgers, Accounts and P&L |
| Pricing | `pricing.py`, `return_discounts.py` | Sale/booking/return discounts and cost split totals |
| Source financial posting | `accounting.py`, `payments_crud.py`, `driver_payments.py`, `loan_register.py` | Account balance mirrors and audit |
| Party projections | `financial_ledgers.py`, `finance_clients.py`, `ledgers.py` | Current payables, documents, dashboard, Decision Ledger |
| P&L projection | `profit_loss.py`, breakdown/export modules | Recorded/fallback FIFO sources and recognition policies |
| Cash/close | `cash_flow_svc.py`, `cash_day_recon.py`, `recon_counter.py` | Canonical money legs, saved counts, locks and forward openings |
| Source-aware register | `entries_register.py` | Business events, supporting projections and accounting audit tombstones |
| Documents/public capabilities | `bill_urdu.py`, `urdu_receipt.py`, `files_pdf.py`, QR services | Fonts, native PDF dependencies, secret key, public origin |
| Independent boards | Tasker, Payment Promises, Client Follow Up | Read-only name/balance lookups; isolated domain tables and tracking events |
| Data movement | `full_db_sync`, import/export engine, controlled migration | Backups, mapping, schema state and artifact retention |
| Telemetry/governance | activity/audit/presence/logs/error services | Some best-effort post-commit writes; not external tamper-proof storage |

## 7. Persistence and consistency strategy

- One SQLite file is the operational database, with FK enforcement on ORM connections and a 15-second busy timeout.
- Critical sales/conversions acquire a write transaction before stock validation; retry layers handle eligible contention, with exclusions for expensive/destructive flows.
- Newer account/payment amounts have integer minor-unit authority; legacy Float mirrors remain.
- Stable IDs/codes coexist with legacy name/bill-reference joins. A rename is a multi-projection integrity event, not a simple display change.
- Source documents generate effects and projections; P&L and All Entries Register deliberately avoid mutating commercial state while reporting.
- ORM revisions offer optimistic concurrency for selected financial entities; not every model is versioned.
- Numbered SQL migrations supplement ORM `create_all()`/manual column additions; applied file names live in `migration_history`.

## 8. Availability, performance and security characteristics

There is no tracked HA topology, distributed queue/cache, automatic failover, shared rate limiter or production monitoring configuration. SQLite and shared host constraints favor small single-store deployment, bounded writes and off-peak data movement. Local template/dropdown caches reduce repeated work but can be stale briefly and are not invalidation-proof distributed caches.

Request security includes login, CSRF, module flags, read-only gate, local guards and default response headers. Public QR routes intentionally bypass normal login with capability checks. Cross-origin iframe/CORS switches weaken default framing protections and should be used only in controlled environments.

## 9. Recommended evolution (not implemented)

1. Add CLI/startup/restore/failure-path characterization before refactoring.
2. Make runtime DB existence/journal/config state observable and fail closed according to an approved production policy.
3. Replace implicit package wiring and duplicate accounting formulas incrementally with explicit services.
4. Normalize stable identity and money fields through additive migrations and verified reconciliation.
5. Benchmark before adding workers or moving databases; PostgreSQL is not a drop-in because snapshot/migration/PRAGMA code is SQLite-specific.

Architectural decisions and trade-offs are recorded in [ADRs](25_ADR_DECISIONS.md).
