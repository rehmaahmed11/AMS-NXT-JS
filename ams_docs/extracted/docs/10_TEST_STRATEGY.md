# 10 · Test strategy, verification and validation report

**Status:** Strategy plus actual isolated execution results from 2026-12-08.  
**Evidence:** [per-case results](appendices/test-results.csv), [validation probes](appendices/validation-probes.json), [test function inventory](appendices/test-functions.csv).

## 1. Actual execution results

| Execution | Result | Scope |
|---|---|---|
| `python -m pytest --collect-only -q` | 252 cases collected | 20 Python test modules; parametrization expands 240 test functions |
| Full `python -m pytest -q` | **250 passed, 2 skipped**, 745.32 s | Full configured `tests/` suite on disposable SQLite files |
| Rerun the 2 skipped DOM cases with jsdom available | **2 passed**, 10.37 s | Private follow-up save-tab DOM and full-DB import progress DOM |
| `node tests/test_payment_promises_siren.js` | Passed | Shared siren ownership regression |
| `node --check` on first-party tracked JS | Passed | Static JavaScript syntax, not browser execution |
| Isolated TESTING factory introspection | Passed | Routes, 98 ORM/99 physical tables, 18 migrations; FKs on, quick check ok, zero FK violations |
| Isolated non-TESTING factory + selected page smoke | Passed for tested pages | Login/CSRF, dashboard/settings/accounts/stock/sales/bookings/GRN/system report; root/tenant expected 404 |
| `python tools/maintenance.py --help` | **Failed: NameError `os`** | CLI cannot construct parser; no app/backup command ran |
| Existing WAL file with configured DELETE on second boot | **Mismatch reproduced** | Config says DELETE, database still WAL |
| Private follow-up predicate with allowlisted authenticated non-admin identity | Accepted | Confirms actual username gate, not an admin-role gate |

**Interpretation:** all 252 distinct collected pytest cases have a passing result **across** the full run and focused rerun. Do not report this as a single 252-pass full execution. The two original skips were solely optional jsdom availability, not waived failures. A green application suite did not detect the broken maintenance CLI.

## 2. Environment and reproducibility

Validated here with Python **3.11.2**, Node **22.22.3**, Flask **3.1.3**, Werkzeug **3.1.9**, SQLAlchemy **2.1.10** and pytest **8.4.2**. Dependencies were installed from `requirements-dev.txt` ranges, not the older exact lock file. Exact installed versions are recorded in [validation environment](appendices/validation-environment.txt).

Optional PDF/data Python packages were installed. Native Pango is absent in this sandbox, so WeasyPrint cannot import here; the receipt tests exercise their supported ReportLab/fallback paths, not a working native WeasyPrint deployment. Documentation PDFs use ReportLab. jsdom 26 was installed in ignored local scratch storage with scripts disabled; Node used `NODE_PATH` for the focused rerun. No runtime package manifest/build system was added to the app.

**Safety:** run on a developer machine/CI only, with throwaway DBs and workers off. Never run tests or historical harnesses on a live shared host. Fixtures explicitly set `APP_DB_PATH`, instance paths and synthetic users. No production credentials, SMTP messages, live proxy calls or business-data mutations were used by the scan.

## 3. Existing automated coverage profile

| Area | Collected cases | What those tests primarily characterize |
|---|---:|---|
| Cash Flow master data | 61 | Rename/suspend/delete/purge rules, stale forms, history and permissions |
| Cement conversion | 50 | Category/linking, stock/cost conservation, loss/sale, reversal, idempotency, one concurrency path, CSRF |
| Tasker | 39 | Stages/deadlines/isolation/cleanup/numbering/idempotency/handoff/plan-vs-actual |
| Private follow-up | 13 | Access, tabs/isolation, lifecycle, save-tab DOM and missed flags |
| Decision Ledger | 22 | Categories, units, returns, as-of periods and balances |
| Transaction chronology | 11 | Sort before pagination and dated history across lists |
| Client ledger/visibility | 17 | Opening credits, pending/booking balances, chronological blocks, identity preservation |
| Unified register | 9 | Canonical money vs projections, exceptions, tombstones, CSV/filters/order |
| Snapshot import/dialog/progress | 12 | Compatibility/rollback/count checks, users/session, measured upload DOM |
| Urdu receipt | 8 | Inline PDF/attachment/browser fallback and mapped font behavior |
| Payment promises | 4 | Lifecycle/isolation, permissions, balances and overdue behavior |
| Sales date filter | 4 | Range handling and navigation |
| Delivery-person totals | 2 | Table/footer arithmetic |

Counts include all original cases, even where focused rerun was required. Statement/branch coverage was **not measured**. Existing files are primarily Flask integration/regression tests; count is not evidence of balanced coverage of all 43 features.

## 4. Test levels and responsibilities (proposed)

| Level | Purpose / owner | Required evidence |
|---|---|---|
| Unit/property | Money allocation, dates, signs, FIFO conservation, normalization / developers | Deterministic edge cases and generated/property invariants |
| Domain integration | Post/edit/void/delete source and linked effects / developers + QA | Independent SQL checks, rollback and idempotency |
| HTTP contract/access | Forms, JSON, aliases, CSRF, role/read-only/active status / QA | Positive and negative endpoint checks with CSRF on |
| Browser/visual | DOM lifecycle, keyboard, print, QR, audio, themes / QA + users | Actual supported browsers/devices; screenshots/traces without personal data |
| Migration/recovery | Old→new, incompatible imports, backups, restore/restart / operations + QA | Before/after checksums, row parity, key/config preservation and finance checks |
| Performance/concurrency | Representative target-host workload / technical lead | Latency/memory/query/lock metrics and data invariants |
| Security/privacy | Attack/failure paths and least privilege / security reviewer | Threat-model-driven tests and dispositioned findings |
| UAT | Business rules/operations / finance and product owner | Signed case outcomes and exception acceptance |

## 5. Core test invariants

1. Source operation failure leaves source/effects unchanged; no partial stock/account posting.
2. Client/supplier/driver balance matches authoritative dated ledger, not a sum of duplicate projections.
3. Account closing minor units = approved opening + active incoming − active outgoing.
4. Active material closing = IN − OUT, respecting units/voids; services are excluded.
5. FIFO consumed/restored quantities conserve lot capacity across direct, booked, legacy and converted supply.
6. Conversion bag cost transferred equals destination layer cost; KG sold + loss + remaining equals KG produced for the tested source set.
7. Discount shares sum exactly to intended amount and reversals cannot exceed attributable source discount.
8. P&L recognizes supply/returns/expenses once and clearly distinguishes cost confidence.
9. Retry of supported identical request does not duplicate economic effect; changed payload/stale revisions are handled deliberately.
10. Full snapshot incompatible import does not change target; compatible import preserves target schema/migration state and declared source facts.
11. Independent reminder lifecycle does not alter financial/stock tables; lookup reads do not create parties.
12. Report rendering does not repair/rebuild financial state implicitly; documented telemetry/alarm/cleanup writes are considered separately.

## 6. Regression suites required for future changes

- Any money/stock edit: create→partial settle/supply→edit→void→restore→delete in valid order; compare independent before/after facts.
- Any identity change: two similar/duplicate names, stable codes, inactive and transferred records; verify no cross-client history claim.
- Any migration: fresh DB, each available old snapshot copy, repeated restart, partially applied file, failure rollback/recovery and FK/index checks.
- Any access change: anonymous, all-flags-off, single relevant flag, unrelated flag, read-only, suspended existing session, admin, allowlisted/not-allowlisted.
- Any public link: valid/invalid/tampered/revoked/rotated/inactive/transferred, key change, no-cache/no-referrer/log masking.
- Any import UI: one upload request, measured byte progress, server still processing, timeout/disconnect, status recovery, oversize file, bad report.
- Any backup change: CLI help/status, lock contention, no space, corrupt copy, retention after success only, uploads and encryption/decryption, failed email.

## 7. Performance plan (not executed)

Use synthetic/restricted staged datasets representing actual record counts, line counts and user actions. Measure warm/cold startup, P50/P95 save and report latency, query count, response bytes, peak RSS, busy retries, write lock duration, import/backup time and concurrent operator correctness. Repeat on local disk and the actual hosting filesystem under controlled conditions. Do not extrapolate a tiny empty-state smoke to production capacity.

Proposed initial evaluation budgets (must be approved): ordinary warm views P95 ≤2 s, ordinary saves P95 ≤3 s without artificial lock contention, bounded report/export duration documented per dataset, zero invariant failures in two-operator contention/retry tests. These are goals, not current measurements.

## 8. Gaps and acceptance gates

Not performed: real-browser visual/accessibility/print/audio/phone QR; broad security scanning or penetration testing; production filesystem/proxy/cookies/SMTP; full old-audit replay; representative load; recovery drill and backup CLI remediation. The suite has one explicit conversion concurrency scenario but is not a general concurrency certification.

Release requires a named owner, relevant targeted regressions, whole-suite result with documented skips, critical operational/failure-path smoke, finance UAT and verified recovery evidence. Known blockers cannot be closed solely because unrelated tests pass.

## 9. Commands (developer/CI only)

```bash
python -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
AMS_ENABLE_BACKGROUND_WORKERS=0 AMS_DAILY_BACKUP_SCHEDULER=0 \
  BACKUP_EMBEDDED_SCHEDULER=0 .venv/bin/python -m pytest -q
node tests/test_payment_promises_siren.js
```

For a repeatable optional DOM run, install an approved jsdom version in a disposable prefix and set `NODE_PATH` to that prefix's `node_modules`; do not commit dependencies. Documentation inventory: `.venv/bin/python tools/documentation_scan.py --runtime` (disposable test app; requires dependencies). These commands do not replace production-safe backup planning.
