# 13 · Development environment and engineering standards

**Status:** Existing conventions plus proposed mandatory review rules.  
**Related:** [architecture](04_SYSTEM_ARCHITECTURE.md), [LLD](05_DETAILED_DESIGN.md), [tests](10_TEST_STRATEGY.md).

## 1. Safe local setup

Python 3.11+ is documented; this scan used 3.11.2. Use an isolated virtual environment. Node is not needed to serve the product, only selected DOM/siren checks.

```bash
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
# Select optional features deliberately:
.venv/bin/python -m pip install -r requirements-data.txt
.venv/bin/python -m pip install -r requirements-pdf.txt
# Or the complete developer/test environment:
.venv/bin/python -m pip install -r requirements-dev.txt
```

Set an **absolute disposable** `APP_DB_PATH`, safe synthetic initial admin and stable nonproduction secret through your local environment, with `AMS_ENABLE_BACKGROUND_WORKERS=0`, `AMS_DAILY_BACKUP_SCHEDULER=0`, `BACKUP_EMBEDDED_SCHEDULER=0`. Do not paste real secrets into tracked files or shell commands that will be shared. `python main.py` binds `0.0.0.0`, uses `PORT` (default 5000), no reloader and no debugger unless `AMS_DEBUG=1`.

The older `requirements-lock.txt` describes a historical exact core environment; this scan installed the current allowed ranges. Updating a lock is a reviewed dependency change, not permission to claim historic verification covers new versions.

## 2. Dependency profiles

| File | Purpose |
|---|---|
| `requirements.txt` | Flask/Login/SQLAlchemy/Werkzeug, openpyxl, segno core |
| `requirements-data.txt` | pandas/analysis/spreadsheet optional features |
| `requirements-pdf.txt` | ReportLab, Flask-WeasyPrint, Urdu shaping, fontTools, QR dependencies; some native system libs needed |
| `requirements-full.txt` | Core + data + PDF profiles |
| `requirements-dev.txt` | Full + pytest/pypdf/PyMuPDF verification support |
| `requirements-crypto.txt` | Optional authenticated backup attachment encryption |
| `requirements-migrate.txt` | Historical XLSX migration dependencies; referenced removed scripts are not available |

No tracked application package-lock, frontend bundler or CI workflow was found. Local documentation build dependencies do not become runtime requirements.

## 3. Coding principles (proposed)

- Put new business rules in named services; keep HTTP parsing/formatting in views and rendering in templates.
- Prefer explicit imports and `app.services.api`'s intended surface; do not expand `wire_package()`/star imports casually.
- Reuse pricing, GRN costing, financial ledger, account sync and FIFO authorities. Never copy a formula into a new report/UI.
- Parse money with Decimal/minor-unit helpers, reject nonfinite/invalid values, and preserve exact allocation totals. A float-compatible model field is not a reason to do new finance arithmetic in float.
- Treat dates as explicit Pakistan local input or explicitly labeled UTC metadata; validate nonempty invalid dates before fallback resolvers.
- Resolve stable IDs/codes before legacy names; ambiguous text matching must not claim another entity's history.
- Return safe actionable validation errors; technical exceptions belong in restricted logs with reference, not flashes/JSON/public boot output.
- Avoid GET business mutations; if legacy alarm/QR/cleanup behavior is retained, document/test it and protect access/cache behavior.

## 4. Transactions, idempotency and reversibility

Declare who owns begin/commit/rollback. Helpers should not unexpectedly commit a caller's larger operation. Hold write locks only for required consistency work; build expensive read-only projections outside the lock where safe.

For new money/stock mutations require explicit source references, idempotency key/payload policy, revision/stale edit handling, closed-period/backdate checks, matching reverse/delete behavior and accounting audit. Do not retry an entire mutation around external file/email side effects without duplicate protection. Tests must inspect unchanged state after failure, not only a friendly response.

Use void/cancel/suspend/hard-delete according to domain semantics. Some model comments describe immutability while actual routes support editing/deletion; characterize the implemented service contract instead of relying on a comment.

## 5. Schema and model changes

1. Update model definition and inspect all import/export/backup/projection/deletion readers.
2. Add a new numbered SQL migration; never edit already-applied migration contents to change deployed behavior.
3. Guard retry/idempotence and explicitly assess destructive SQL. A migration can partially apply before failure.
4. Rehearse fresh and old database copies, repeated restart and incompatible input.
5. Verify FKs, row counts, indexes and finance/stock identities. Preserve evidence if any uniqueness relaxation occurs.
6. Update dictionary/inventory/ER notes, retention, wipe registry, audit coverage and recovery runbooks.

## 6. Frontend standards

Use shared theme variables/components and existing Bootstrap/UI-v2 primitives rather than independent hard-coded colors. Serialize dynamic text safely into HTML/JSON; avoid unsafe innerHTML. Do not use sidebar visibility as access enforcement. Preserve filters and pagination context; lazy fragments must not be cached stale. One user save must produce one request; progress must reflect measured bytes/server phases, not timers.

Alarms must coordinate shared ownership and provide a visible state; browser audio is not guaranteed. Test keyboard focus, ordinary modal Escape/backdrop behavior and intentional blocker behavior independently. Printed Urdu/English sheets require font/layout and physical-device checks.

## 7. Tests and code review

Before a refactor, add a characterization test for the exact old behavior. For a bug, demonstrate failing reproduction on disposable data, then pass the regression and related invariants. Run targeted tests first, full suite before release, CSRF-enabled negative paths and optional DOM checks where relevant.

Reviewer checklist:

- FR/NFR IDs and finance examples correct?
- Stable identity, source keys and money/stock/period invariants preserved?
- Retry/idempotency/stale edits and reversal covered?
- No hidden data-loss “repair,” silent duplicate skip or default-on background writer?
- Permissions, read-only, secrets/public output reviewed?
- Migration/import/export/backup/wipe/audit impact complete?
- Docs, release notes, tests and rollback evidence updated?

## 8. Tool and repository hygiene

Treat `tools/e2e_*`, reset/wipe scripts and archived audit harnesses as potentially destructive. Inspect DB/base-URL defaults before use; never run them merely to inventory routes. Prefer the safe documentation scanner for inventories. Do not execute app initialization on an unknown live DB for a read-only inspection — bootstrap writes.

Keep local instance, dependencies, caches, customer images, DB/WAL/SHM files, credentials and generated volume datasets out of version control. The existing tracked `.amsdb`/ZIP/audit artifacts need separate owner-led sensitivity cleanup; this task did not remove or alter them.

## 9. Current operational blockers

`tools/maintenance.py` lacks `import os`; CLI smoke fails before any command. Existing-file journal mode is not enforced by the factory. WSGI can disclose startup tracebacks. Do not copy old run instructions uncritically. Track these through [risk/remediation](21_RISK_TECH_DEBT.md) and require regression tests before changing code.
