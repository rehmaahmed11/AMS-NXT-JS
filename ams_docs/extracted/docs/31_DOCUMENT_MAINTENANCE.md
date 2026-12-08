# 31 · Documentation maintenance, reproduction and distribution

**Status:** Tooling/ownership instructions for this documentation baseline. Markdown is the editable source of truth; generated reading copies must be rebuilt after material changes.

## 1. Contents and responsibilities

- `docs/00_…31_*.md`: 32 numbered lifecycle narratives.
- `docs/appendices/`: metadata inventories, preserved test results/environment and isolated probes; no business rows.
- `docs/diagrams/`: source-controlled SVG diagrams plus PNG equivalents for Word.
- `docs/templates/`: reusable change/defect/test/incident/maintenance/restore/ADR/risk/approval records.
- `docs/word/` and `docs/pdf/`: generated reading volumes, not executable app assets.
- `deliverables/`: generated documentation-only download package.
- `tools/documentation_*.py`: scan, isolated validation and publication helpers; no runtime app patches.

Assign product/finance, technical, QA, security/data and operations reviewers as in [document control](00_DOCUMENT_CONTROL.md). Keep dates/approvals factual; an unsigned draft remains a draft.

## 2. Source/evidence refresh workflow

Use a disposable developer environment, not production. App initialization/migrations can write, so never point these tools at a live DB. The scanner and probes override DB/instance/worker paths into temporary storage; inspect changes before reusing after application changes.

```bash
# Core/full app dependencies as appropriate, plus developer test profile:
.venv/bin/python -m pip install -r requirements-dev.txt
# Rebuild tracked source metadata + disposable TESTING route/schema introspection:
.venv/bin/python tools/documentation_scan.py --runtime
# Run isolated ordinary boot/CSRF/selected pages and known-condition probes:
.venv/bin/python tools/documentation_validate.py
```

The scanner includes all tracked app baseline paths excluding generated docs/tooling; it indexes imports/symbols/routes/env getters/templates and immutable snapshot metadata. AST failure and extraction limitations remain explicit. Runtime rules include aliases; ORM dictionary is not a full deployed SQL dump. It never treats a missing central permission mapping as permission to call a route.

`documentation_validate.py` records observed conditions, including known defects, rather than silently fixing them. After a defect is repaired, review changed observations and update risks/tests; do not assume an old “expected” failure should persist forever.

## 3. Test evidence preservation

Run the exact approved full/targeted tests with workers off and disposable fixtures. Store sanitized JUnit/output and per-case records under `appendices/evidence/`/`test-results.csv`, label run/build/environment and skip reasons. Current full and two-case rerun are separate executions. Do not rewrite history as one all-pass run or regenerate a passing status from source inspection.

Raw caches, npm dependencies, full local logs and probe scratch do not belong in the package. Preserved artifacts contain only sanitized execution metadata/output, not full DBs or secrets. The exact original test environment is recorded independently from later documentation-build dependencies.

## 4. Build and package

Install documentation-only dependencies from `docs/requirements-documentation.txt`, then run:

```bash
.venv/bin/python tools/documentation_build.py
```

The builder validates local documentation links, requirement/UAT trace IDs, expected inventory counts and output structure; produces four editable Word volumes and matching PDFs with a document cover, contents, headings, tables and page numbering; writes build/validation reports; then packages **documentation only** into `deliverables/AMS_Documentation_Pack_2026-12-08.zip` with a checksum manifest. It does not rerun pytest or call production. Application-source links resolve in the repository; see distribution scope below.

Use `--check` to validate existing outputs/package without rebuilding; after evidence-only updates, `--package-only` refreshes validation and the ZIP while retaining reading copies. Rebuild fully if any numbered narrative changes.

Current build checks are structural/textual; representative PDF rendering/geometry review is separately recorded in the appendices, not a guarantee that every table fits every version of Word. Review the PDF reading copies and representative rendered pages after rebuild; investigate overflow, missing diagrams, empty pages or malformed tables. Word and PDF are separately generated from the same Markdown, so pagination may differ. PDF publication uses ReportLab with local DejaVu fonts, without a browser/Pango dependency; configure equivalent fonts when rebuilding on another OS.

## 5. Manual review checklist

- Confirm SHA/date/version and actual source/route/schema/test counts; distinguish parsed vs attempted files and full run vs rerun.
- Review changed domain statements against the canonical services, especially cost/advance/return/loan/count-posting rules.
- Confirm every FR/NFR has source/design/evidence/gap/UAT linkage and pending approvals stay pending.
- Check active/disabled modules, config-vs-environment distinctions and all published commands against current files.
- Remove actual credentials, customer rows, business contact defaults, QR URLs and unnecessary host identifiers from generated evidence.
- Verify all local links/assets, diagrams, CSV encoding, DOCX XML and PDF text/page rendering.
- Verify package contains no DB/snapshot/archive source bundle/key/cache/dependency/business upload.
- Confirm no runtime behavior or historical snapshot changed under a docs-only task.

## 6. Distribution and confidentiality

Classify as internal engineering/operational/security material. The documentation ZIP includes Markdown, templates, diagrams, appendices and Word/PDF copies; it excludes application source and historical business artifacts. `../app/...` and similar source links work in the repository but not in a standalone documentation-only extraction; use the recorded source path/SHA to locate them in an authorized checkout. Never include the old `amsv6.zip` as a “dependency.”

Before external distribution, perform an additional owner-led redaction/access review; source paths, schema and security findings can themselves be sensitive. Deleting sensitive data from the new package does not erase existing Git history/backups/mail copies.

## 7. Change and supersession policy

Keep requirement/risk/ADR IDs stable. Add rows/versions rather than reusing an ID for an unrelated concept. Update linked docs and tests together. Record source baseline, reviewer, date and approvals per release. Archive historical results with provenance, clearly mark superseded guidance and keep known limitations visible. Regeneration alone does not approve business policy or close defects.
