# AMS v6 · Product, design and lifecycle documentation

**8 December 2026 · Revision 1.0 · Internal · Review/approval pending**  
Reconstructed from source baseline `812919194a1c8a521750973399089c5742cf2076`. Read the [evidence labels and limitations](00_DOCUMENT_CONTROL.md) first.

## Download / reading copies

**[Download the complete documentation pack](../deliverables/AMS_Documentation_Pack_2026-12-08.zip)** — editable Markdown, four Word volumes, matching PDFs, diagrams, CSV/JSON evidence and nine reusable templates. **No business databases, credentials, old app ZIP or uploads are included.**

| Volume | Editable Word | PDF reading copy | Contents |
|---|---|---|---|
| 01 · Product and requirements | [DOCX](word/AMS_01_Product_Requirements.docx) | [PDF](pdf/AMS_01_Product_Requirements.pdf) | Control, charter, PRD, SRS, workflows, glossary, user guide and training |
| 02 · System design | [DOCX](word/AMS_02_System_Design.docx) | [PDF](pdf/AMS_02_System_Design.pdf) | Architecture, LLD, data, API, UI, security and ADRs |
| 03 · SDLC and quality | [DOCX](word/AMS_03_SDLC_Quality.docx) | [PDF](pdf/AMS_03_SDLC_Quality.pdf) | Delivery/dev standards, QA, tests, UAT, traceability, release and handover |
| 04 · Maintenance and operations | [DOCX](word/AMS_04_Maintenance_Operations.docx) | [PDF](pdf/AMS_04_Maintenance_Operations.pdf) | Deployment, operations, DR, support, migration, incidents, findings and scan |

Word and PDF are generated from the same Markdown; pagination can differ. This is a documentation-only distribution: source links are intended for an authorized repository checkout, not bundled application source. Use the preserved source path/SHA when reading offline.

## At a glance

- **32 lifecycle documents**, **43 functional / 14 non-functional requirements**, **38 proposed UAT cases**, full requirement traceability and **20 findings/risks**.
- Scan: **748 tracked baseline paths**, **403 Python parse attempts / 401 successes**, **666 registered rules including aliases**, **413 URL patterns**, **98 ORM tables / 1,327 columns**, **18 SQL migrations**.
- Actual testing: **250 passed / 2 skipped** in the full run; **both optional DOM cases then passed separately**. Not one single 252-pass run.
- Three historical snapshots inspected read-only/immutable; source hashes unchanged. Old ZIP metadata only.
- **No runtime behavior changes or production-data operations.** This is broad code-grounded documentation, not an exhaustive semantic proof, accounting certification or production readiness sign-off.

## Priority findings

**Maintenance CLI is broken** on a missing `os` import; existing SQLite journal mode can disagree with configuration; WSGI startup can expose a traceback; initial credential provisioning, upload/backup scope and sensitive artifact custody need review. The [finding register](21_RISK_TECH_DEBT.md) has evidence, impact, recommendations and explicit gaps. A passing application suite does not close these issues.

## All 32 source documents

### Product and business

| No. | Document | Purpose |
|---|---|---|
| 00 | [Document control](00_DOCUMENT_CONTROL.md) | Baseline, evidence labels, ownership and review |
| 01 | [Product requirements / PRD](01_PRODUCT_REQUIREMENTS.md) | Scope, personas, goals, capabilities, rules and roadmap |
| 02 | [Software requirements / SRS](02_SOFTWARE_REQUIREMENTS.md) | FR-001–043 / NFR-001–014 and acceptance qualifications |
| 03 | [Business processes/use cases](03_BUSINESS_PROCESSES.md) | Purchase/sale/booking/settlement/return/close/tracker flows |
| 23 | [User/admin guide](23_USER_ADMIN_GUIDE.md) | Safe operational quick reference |
| 26 | [Glossary and accounting/data semantics](26_GLOSSARY_DATA_POLICY.md) | Formulas, signs, units, chronology and governance |
| 28 | [Training and rollout](28_TRAINING_ROLLOUT.md) | Role-based practice and adoption gates |
| 29 | [Charter and feasibility](29_PROJECT_CHARTER_FEASIBILITY.md) | Proposed governance, alternatives and milestones |

### Design

| No. | Document | Purpose |
|---|---|---|
| 04 | [Architecture / HLD](04_SYSTEM_ARCHITECTURE.md) | Context, layers, startup, components and constraints |
| 05 | [Detailed design / LLD](05_DETAILED_DESIGN.md) | Transactions, costing, projections, failure/reversal boundaries |
| 06 | [Database design](06_DATABASE_DESIGN.md) | Entity relationships, authority, precision and migrations |
| 07 | [API/interface specification](07_API_AND_INTERFACE_SPEC.md) | Browser/form/JSON/download contracts and caveats |
| 08 | [UX/UI specification](08_UX_UI_DESIGN.md) | Screen map, tokens, states, print/QR/alarms and accessibility gaps |
| 09 | [Security/privacy/threat model](09_SECURITY_PRIVACY.md) | Assets, trust, controls, exposure and hardening |
| 25 | [Architecture decision records](25_ADR_DECISIONS.md) | Observed trade-offs and proposed decisions |

### Development, QA and release

| No. | Document | Purpose |
|---|---|---|
| 10 | [Test strategy/results](10_TEST_STRATEGY.md) | Exact current executions, coverage and open validation |
| 11 | [UAT and sign-off](11_UAT_ACCEPTANCE.md) | Synthetic fixtures, 38 pending cases and approvals |
| 12 | [SDLC/delivery plan](12_SDLC_DELIVERY_PLAN.md) | Lifecycle, gates, definition of ready/done and roles |
| 13 | [Development standards](13_DEVELOPMENT_STANDARDS.md) | Environment, canonical services, tests and safe change |
| 20 | [Release/change management](20_RELEASE_CHANGE_MANAGEMENT.md) | Provenance, go/no-go, configuration and rollback |
| 22 | [Requirements traceability](22_REQUIREMENTS_TRACEABILITY.md) | All 57 requirements → code/design/evidence/gaps/UAT |
| 27 | [Handover/acceptance](27_HANDOVER_CHECKLIST.md) | Named owners, operational readiness and separate approvals |
| 30 | [QA plan](30_QUALITY_ASSURANCE_PLAN.md) | Reviews, quality gates, measures and exceptions |

### Operations, maintenance and evidence

| No. | Document | Purpose |
|---|---|---|
| 14 | [Configuration/deployment](14_CONFIGURATION_DEPLOYMENT.md) | Effective settings, persistent assets, rollout/rollback |
| 15 | [Operations/monitoring](15_OPERATIONS_RUNBOOK.md) | Daily/close checks, signals and triage |
| 16 | [Backup/disaster recovery](16_BACKUP_DISASTER_RECOVERY.md) | Artifact families, recovery scope, procedure and unproven targets |
| 17 | [Maintenance/support](17_MAINTENANCE_SUPPORT.md) | Calendar, support tiers, safe repair and retirement |
| 18 | [Migration/data lifecycle](18_MIGRATION_DATA_LIFECYCLE.md) | Snapshot/workbook boundaries, cutover and retention |
| 19 | [Incident/problem management](19_INCIDENT_PROBLEM_MANAGEMENT.md) | Containment, evidence, recovery and root cause |
| 21 | [Findings/risks/technical debt](21_RISK_TECH_DEBT.md) | Current observations, reproduced issues and remedies |
| 24 | [Full source scan report](24_SOURCE_SCAN_REPORT.md) | Method, counts, review depth, evidence and limitations |
| 31 | [Document maintenance](31_DOCUMENT_MAINTENANCE.md) | Reproduction/build/privacy/distribution and review rules |

## Appendices and reusable records

[Machine-readable appendix index](appendices/README.md): per-file hash/scan depth, modules/symbols, static/effective routes, environment call sites, templates/tests, entities/columns, snapshot/archive summaries and per-case test/probe evidence. [Build and documentation validation](appendices/documentation-validation.json) records publication checks; it does not replace app tests or UAT.

Templates: [change](templates/CHANGE_REQUEST.md) · [defect](templates/DEFECT.md) · [test execution](templates/TEST_EXECUTION.md) · [incident](templates/INCIDENT.md) · [maintenance log](templates/MAINTENANCE_LOG.md) · [restore drill](templates/RESTORE_DRILL.md) · [ADR](templates/ADR.md) · [risk acceptance](templates/RISK_ACCEPTANCE.md) · [approval](templates/APPROVAL.md).

## Review boundary

Observed implementation, validated isolated checks, historical reports, proposals and open decisions are labeled separately. Business owners must approve accounting policy/UAT; operations must prove recovery and effective host configuration; security/data owners must approve access/sharing/retention. None is implied by generated documents.
