# 00 · Document control and reading guide

**Product:** AMS v6 / “AMS SYSTEM FOR EASE”  
**Repository:** `rizwanahmedsora9-pixel/amsv6`  
**Documentation baseline:** 1.0 · 8 December 2026 (UTC)  
**Application baseline:** `812919194a1c8a521750973399089c5742cf2076`  
**Working branch:** `arena/2d46d9bb-amsv6`  
**Classification:** Internal — architecture, operational and security information  
**Approval:** Draft reconstructed from implementation; business, security and operations sign-off outstanding.

## Purpose

This is a code-grounded documentation baseline for the complete application lifecycle: product definition, requirements, business processes, design, development, verification, release, operation, maintenance and handover. It documents the application that exists, not a hypothetical replacement ERP.

“All SDLC documents” has no universal fixed list. This set covers the principal engineering and operational artifacts appropriate to this repository, with reusable change, defect, test, incident, maintenance and approval templates. It does not constitute legal, accounting, accessibility, penetration-test or regulatory certification.

## Authority and evidence labels

| Label | Meaning | What it does not mean |
|---|---|---|
| **Observed** | Directly present in current source, configuration or schema metadata | Exercised successfully in every environment |
| **Validated** | A named command/test/probe was run during this scan | Production or exhaustive assurance |
| **Historical** | A retained audit/report says this happened previously | The result is current or independently repeated |
| **Proposed** | A recommended policy, acceptance target or future improvement | An implemented feature, agreed SLA or approved commitment |
| **Open** | Requires a decision, ownership assignment or external validation | Safe to assume a default answer |

Source and current executable behavior take precedence over older reports. A passing test demonstrates its assertions only. Requirements using “shall” describe the reconstructed acceptance contract; they still need stakeholder approval and may have an explicitly documented gap.

## Baseline facts

- Product marker: `VERSION` = **6.0**. Runtime schema family: **v44**. Applied numbered migration maximum in the disposable scan: **18**. These are three different version concepts.
- Full tracked baseline inventory: **748 files**; **403 Python files** attempted for AST parsing. **401** parse under Python 3.11; two archived audit scripts use f-string syntax unsupported by that interpreter.
- Runtime application roots (`app`, `blueprints`, `models`, `utils`, `full_db_sync`): **303 Python files / 99,354 lines**. Root entry points and maintenance scripts are additionally inventoried, not included in that subtotal.
- Registered runtime blueprints: **19**. Route rules including legacy endpoint aliases: **666**; distinct path/method-set groups: **417**; distinct URL patterns: **413**. Registered does not mean enabled or safe to invoke.
- ORM: **98 tables / 1,327 columns**. A fresh disposable physical database contains **99 application tables**, including the non-ORM `migration_history` table.
- Main templates: **153**. One historical HTML preview brings the tracked HTML total to **154**.
- Full pytest execution: **250 passed, 2 skipped**. The two optional jsdom checks then passed separately. All **252 distinct collected cases** therefore have a passing result across those executions; this was not one uninterrupted 252-pass full run.

See [scan report](24_SOURCE_SCAN_REPORT.md), [test strategy](10_TEST_STRATEGY.md), and machine-readable [appendices](appendices/README.md) for scope and evidence.

## How to read the set

| Reader | Start with | Then use |
|---|---|---|
| Owner/product manager | PRD; business processes; charter | UAT; risk register; handover |
| Developer | Architecture; detailed design; database | API; development standards; traceability |
| Designer | UX/UI design; business processes | Public-link privacy; UAT |
| QA | Software requirements; test strategy | UAT; traceability; validation results |
| Operator/maintainer | Deployment; operations; backup/DR | Maintenance; incidents; migration lifecycle |
| Reviewer/auditor | Scan report; document control | Security; risks; evidence inventories |

## Critical operational notices

1. **Maintenance CLI is currently broken:** `python tools/maintenance.py --help` exits with `NameError: name 'os' is not defined`. Do not assume a cron entry using it creates any backups. See **AUD-001**.
2. An existing SQLite file retains its journal mode even when `SQLITE_JOURNAL_MODE` changes. This was reproduced using a disposable WAL database and a DELETE configuration. See **AUD-002**.
3. WSGI startup failure handling can return a traceback to the browser; initial admin credentials have a source-code fallback. These require hardening before untrusted exposure.
4. The repo contains historical database snapshots and an old app ZIP. Treat them as restricted artifacts, not current source or safe public fixtures.
5. Nothing in this documentation authorizes running wipes, repairs, imports, tests or restoration on a production database.

## Ownership and review

Named people, budgets, support arrangements and service objectives are **not established by repository evidence**. Assign roles before approval:

| Artifact family | Accountable role to assign | Review trigger |
|---|---|---|
| Product/SRS/business rules | Product owner + finance owner | Behavior, recognition or scope changes |
| Architecture/design/data/API | Technical lead | New tables, services, routes or integrations |
| QA/UAT/traceability | QA lead + business approver | Every release |
| Security/privacy | Security reviewer + data owner | Access, public links, exports, credentials |
| Deployment/DR/maintenance | Operations owner | Hosting, storage, backup or incident changes |

Use [handover](27_HANDOVER_CHECKLIST.md) for approval records. Documentation maintenance and regeneration are specified in [document maintenance](31_DOCUMENT_MAINTENANCE.md).

## Change record

| Version | Date | Description | Approval |
|---|---|---|---|
| 1.0 | 2026-12-08 | Repository-wide inventory, implementation review, isolated verification and initial lifecycle document set | Pending |

**Implementation changes in this task:** none to business/runtime behavior. Additions are documentation, documentation tooling, a local-scratch ignore entry and a root navigation README. Findings are recorded, not silently fixed.
