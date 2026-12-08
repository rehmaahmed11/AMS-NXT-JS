# Machine-readable evidence appendices

**Source baseline:** `812919194a1c8a521750973399089c5742cf2076` · **Scan date:** 2026-12-08 UTC. Internal engineering metadata; no business records are intentionally reproduced. Review for sensitivity before external sharing.

## Static repository inventories

| File | Meaning / coverage |
|---|---|
| [scan-summary.json](scan-summary.json) | Counts, branch/commit, AST failures and scan limitations; `python_files` = successful parses, `python_files_attempted` includes failures |
| [file-manifest.csv](file-manifest.csv) | Every tracked baseline path, kind/size/lines/SHA-256 and actual scan method/depth |
| [python-modules.csv](python-modules.csv) | Successfully parsed module doc summary, imports, classes/functions and wildcard count |
| [source-symbols.csv](source-symbols.csv) | Nonhistorical functions/methods, source line span, doc summary and decorators; not full source code |
| [route-declarations.csv](route-declarations.csv) | Static decorator routes including some inactive/legacy paths; not effective authorization |
| [environment-variables.csv](environment-variables.csv) | Literal getter/setdefault/helper call sites and source defaults, secrets/host defaults suppressed; not deployed values or an exhaustive dynamic env/config inventory |
| [templates.csv](templates.csv) | Tracked HTML/Jinja extends/blocks/forms/scripts; includes one archived preview |
| [test-functions.csv](test-functions.csv) | 240 static Python test functions; parametrization produces 252 collected cases |

Static inventories use tracked working-tree paths excluding `docs/` and `tools/documentation_*`; dependencies/Git/cache are excluded. Documentation-only README/ignore changes can alter their hashes without changing runtime code. Source indexing is not exhaustive manual semantics or security assurance.

## Disposable runtime metadata

| File | Meaning / coverage |
|---|---|
| [runtime-summary.json](runtime-summary.json) | TESTING factory, blueprint/rule counts, fresh physical schema/PRAGMAs/migration list; no production validation |
| [runtime-routes.csv](runtime-routes.csv) | 666 rules incl. legacy aliases, path/method/endpoint/unwrapped source and central permission-map annotation |
| [entities.csv](entities.csv) | 98 ORM tables, FKs/constraints/index summaries; SQL-only `migration_history` appears in runtime summary |
| [data-dictionary.csv](data-dictionary.csv) | All 1,327 ORM columns: type/null/PK/unique/index/FK/Python default, with sensitive/branding/host defaults omitted |
| [validation-probes.json](validation-probes.json) | Separate non-TESTING disposable boot/login/CSRF/page probe and journal/username/CLI observations |

An unmapped central permission is an instruction to inspect local guards, not proof of public access. Column-level unique flags do not replace table/partial constraints. Fresh schema checks do not certify old-schema business correctness.

## Preserved executable verification

| File | Meaning |
|---|---|
| [test-execution-summary.json](test-execution-summary.json) | Two execution records: full 250 pass/2 skip, focused two-case pass; 254 executions/252 distinct cases |
| [test-results.csv](test-results.csv) | One row per case execution: run/module/name/duration/outcome/reason |
| [validation-environment.txt](validation-environment.txt) | Python/Node/SQLite and installed package versions; not a production lock |
| [javascript-validation.json](javascript-validation.json) | File list/result for Node syntax checking of first-party tracked JS, vendor excluded |
| [evidence/full.xml](evidence/full.xml) | Sanitized full pytest JUnit; host identifier removed, original counts/timing retained |
| [evidence/optional-dom-rerun.xml](evidence/optional-dom-rerun.xml) | JUnit for the two jsdom tests separately rerun |
| [evidence/full-output.txt](evidence/full-output.txt) | Full-run console result; local scratch path normalized |
| [evidence/optional-dom-rerun-output.txt](evidence/optional-dom-rerun-output.txt) | Focused-run console result |
| [evidence/shared-siren-output.txt](evidence/shared-siren-output.txt) | Standalone shared-siren Node regression output |

No single all-252-pass full run is asserted. Optional jsdom 26 was installed only in ignored scratch; no npm dependencies are included. Logs/fixtures contain no production run evidence.

## Historical artifact metadata

- [historical-snapshots.json](historical-snapshots.json): three read-only/immutable SQLite schema/count/quick-check/FK summaries with before/after hashes. No business rows are exported; total rows include metadata.
- [archive-summary.json](archive-summary.json): old app ZIP central-directory counts only, not extracted/reviewed code and not a file included in this documentation pack.

## Publication checks

[publication-review.json](publication-review.json) records PDF page-geometry and representative visual review; it does not claim that every page was visually inspected or that Word pagination was rendered.

[documentation-validation.json](documentation-validation.json) and [build-report.json](build-report.json) are generated by the documentation builder: local links, requirement/UAT references, counts, DOCX structure/PDF outputs and package hygiene. They are **not** application/UAT/recovery certificates. See [reproduction instructions](../31_DOCUMENT_MAINTENANCE.md).
