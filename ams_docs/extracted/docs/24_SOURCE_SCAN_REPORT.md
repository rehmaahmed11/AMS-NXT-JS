# 24 · Repository scan report and evidence assessment

**Date:** 8 December 2026 UTC. **Source baseline:** `812919194a1c8a521750973399089c5742cf2076`.  
**Scope:** Whole tracked repository inventory, broad domain/source review and isolated executable verification. **Not** an exhaustive line-by-line semantic review, production audit or vulnerability certification.

## 1. Scan method

1. Establish branch/baseline and inventory every tracked baseline path, bytes, SHA-256 and readable text/line count. Exclude Git internals, installed dependencies and generated documentation/tooling.
2. Parse Python with AST for imports/classes/functions/decorators/routes/environment accesses and test functions. Index Jinja structures/forms/scripts. Hash binary/vendor/font files rather than claiming semantic review.
3. Review entry/factory/hooks/config, models, permissions, financial/inventory domain authorities, major route flows, templates/browser features, backup/import/recovery and deployment/audit reports.
4. Create a disposable TESTING app for effective routes/permissions-map annotations, ORM dictionary and fresh migrated schema. Separate ordinary non-TESTING boot/login/CSRF/page probes from test-mode introspection.
5. Execute full current pytest and focused optional DOM reruns; run standalone shared-siren and first-party JS syntax checks.
6. Open historical SQLite snapshots read-only/immutable for schema/count/technical checks and verify unchanged hashes. Inspect old ZIP central directory only, without extraction/execution.
7. Distinguish observations, new validation, historical reports, proposed acceptance and unresolved decisions in the lifecycle docs.

Reproducer: `tools/documentation_scan.py`; isolated probes: `tools/documentation_validate.py`. Neither is an authorized production health/repair tool. Generated appendices describe source metadata and synthetic validation, not business records.

## 2. Quantitative baseline

| Metric | Count / interpretation |
|---|---|
| Tracked baseline paths inventoried | **748**; includes historical evidence and vendored assets |
| Python files attempted / successfully parsed | **403 / 401** with Python 3.11 |
| Runtime-root Python | **303 files / 99,354 lines** across app, feature blueprints, models, utils and snapshot package |
| Main Jinja templates / tracked HTML | **153 / 154**, latter includes an archived preview |
| Static route declarations | **425**, including some disabled/legacy declarations |
| Effective registered blueprints | **19** |
| Runtime URL rules including aliases | **666**; not 666 independent features |
| Distinct path/method-set groups / URL patterns | **417 / 413** |
| ORM tables / declared columns | **98 / 1,327** |
| Fresh physical application tables | **99**, including non-ORM migration history |
| Numbered migrations | **18**; schema max 18 is not product 6.0 or family v44 |
| Test modules / static test functions / collected cases | **20 / 240 / 252**; parametrized cases differ from functions |
| Historical `.amsdb` snapshots | **3**, immutable technical inspection |
| Old app ZIP | **728 members / 23,028,652 bytes uncompressed**; metadata only |

`python_files` in scan-summary is the successful AST count; `python_files_attempted` includes failures. Source manifest is the tracked working tree at regeneration, so documentation-only README/ignore edits can change those text hashes/counts without a runtime-source change. Full metadata/counts and environment call-site extraction are in [appendices](appendices/README.md).

## 3. Source coverage map

| Area | Inventory / review performed | Qualification |
|---|---|---|
| `app/` | 208 Python files; factory/hooks/core model + major domain/route authorities reviewed | Broad semantic review, not every line/function manually audited |
| `blueprints/` | 62 Python files; dynamic module guards/routes and major feature flows reviewed | Disabled template/legacy surfaces still indexed |
| `models/` | 20 Python files; all table/column/FK metadata extracted; core and selected finance/stock models read | ORM schema does not enumerate every effective SQL-only index/behavior |
| `utils/`, `full_db_sync/` | 9 and 4 Python files; module wiring, money/audit and snapshot safeguards reviewed | Snapshot tests run, not all possible legacy states |
| `templates/`, `static/` | 153 templates/45 tracked asset files; layout/themes/major feature scripts/print flows sampled, first-party JS checked | No whole-browser visual/keyboard/performance acceptance; vendors/fonts metadata only |
| `tests/` | 20 Python + 3 JS tracked files; function inventory and 252 collected cases executed across two runs | No coverage percentage or complete requirement claim |
| `tools/` and root helpers | Inventory and selected maintenance/import/deploy/restore/source review | Potentially destructive harnesses deliberately not run |
| Historical audit folders | All paths inventoried; major findings/amendments/report provenance reviewed | Old results are historical, not revalidated by reading |
| Database snapshots | Technical checks/schema/table/row totals, before/after hashes | No business rows extracted; no production/financial certification |
| `amsv6.zip` | Member/suffix/database-extension metadata | Contents not individually reviewed, extracted or treated as active code |

## 4. Parse limitations

Two archived scripts, `_EXTRA_2026-11-18/audit/r2/tools/s7_recon.py` and `r3/tools/s7_recon.py`, fail Python 3.11 AST parsing at line 204 due to an f-string backslash restriction. They are not live application modules. No live-runtime AST parse failure was identified in the indexed baseline. Parsed source still needs semantic tests and review.

## 5. Executed results and important findings

Full pytest: **250 pass / 2 skip in 745.32 s**. Both optional jsdom cases separately passed in **10.37 s** after jsdom 26 installation. All distinct 252 cases have a pass across those runs; no single all-252-pass run is claimed. Standalone Node shared-siren and first-party JS syntax checks passed.

Disposable ordinary boot: integrity ok, 18 migration records, no bootstrap error; login GET 200, tokenless POST 400 and valid CSRF login 302; selected pages 200, disabled root/tenant paths 404. This is empty-state smoke, not all workflow/route acceptance.

Reproduced maintenance CLI NameError, existing-file journal/config mismatch and username-only private-followup predicate. Source review also found startup traceback disclosure, unsafe initial provisioning fallback, upload/backup scope mismatch and restoration-helper FK success limitation. Details/status/limitations: [risk register](21_RISK_TECH_DEBT.md).

## 6. Historical evidence reconciliation

Older reports refer to different Python/SQLAlchemy/test counts and some withdrawn/fixed financial allegations. They were not used as current green tests or open defects automatically. Historical snapshot integrity and row totals are recorded separately. A historical 1,066-row import rehearsal is not the same as these current read-only snapshot scans.

Root references to `tests/run_all.py`, `tests/README.md`, `tools/migrate`, `utils/tenants.py`, a `migrate tool` and optional v44 SQL bundle are absent in this checkout. Do not repeat them as runnable instructions. Tracked current source and the old ZIP have different packaging histories; no production-deployed version was established.

## 7. What was not done

No production DB/server/host/browser/SMTP/proxy access or changes; no destructive wipe/repair/import against business snapshots; no complete restore drill; no load/soak benchmark; no external dependency vulnerability/legal audit; no full penetration test; no formal accounting/accessibility/device certification. Current production size, topology, backup history, service targets and owners are unknown.

No Vercel or other hosting connector was used. The documentation tools and tests used disposable storage and synthetic credentials; runtime defects were documented, not repaired.

## 8. Evidence confidence and next actions

High confidence in inventory, effective disposable route/schema counts and exact recorded execution outcomes. Qualified confidence in reconstructed business behavior: grounded in shared authorities/tests, but finance acceptance and broader adversarial/failure scenarios remain open. No inference of production readiness.

Priority: operational CLI/recovery proof; actual path/journal; startup/credential hardening; upload/key/snapshot custody; effective access policy; full finance-source-chain and failure-path tests. Assign owners and approval through [handover](27_HANDOVER_CHECKLIST.md).
