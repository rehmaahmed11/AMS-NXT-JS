# 12 · SDLC and delivery management plan

**Status:** Proposed process for the existing AMS codebase. Current repository does not establish an approved methodology, team or schedule.

## 1. Delivery approach

Use a risk-based iterative lifecycle: a small change goes through the same evidence gates as a large one, with documentation proportional to risk. Financial/data/recovery changes need finance and operations review in addition to developer review. Treat the as-is documentation as a baseline, not a warrant to change business policy.

![Lifecycle and feedback gates](diagrams/sdlc-flow.svg)

## 2. Lifecycle gates and artifacts

| Phase | Inputs / activities | Required outputs in this set | Exit criteria / approver |
|---|---|---|---|
| Initiation | Problem, stakeholders, options, constraints and budget | [Charter/feasibility](29_PROJECT_CHARTER_FEASIBILITY.md), risk register | Named sponsor/owners and bounded scope |
| Discovery | User workflow and source/data review, finance rules | [PRD](01_PRODUCT_REQUIREMENTS.md), [processes](03_BUSINESS_PROCESSES.md), glossary | Business problem/rules accepted; unknowns explicit |
| Requirements | Functional/NFR acceptance and privacy classification | [SRS](02_SOFTWARE_REQUIREMENTS.md), [traceability](22_REQUIREMENTS_TRACEABILITY.md) | Testable criteria and priority approved |
| Design | Architecture/data/API/UI/security/change impact | HLD, LLD, DB, API, UX, security, ADRs | Technical + finance/security review by risk |
| Implementation | Isolated branch work, migration/service tests, code review | [Standards](13_DEVELOPMENT_STANDARDS.md), change record, code/tests/migration | Reproducible local result; no hidden data/behavior changes |
| Verification | Automated regressions, independent invariant checks, threat/failure tests | [Test strategy/results](10_TEST_STRATEGY.md), [QA plan](30_QUALITY_ASSURANCE_PLAN.md), defect records | Relevant gates pass; skips/defects dispositioned |
| Validation | Representative user/finance operations and device checks | [UAT](11_UAT_ACCEPTANCE.md), acceptance record | Owner accepts intended outcomes and exceptions |
| Release | Backup, migration rehearsal, rollout/rollback plan and communication | [Deployment](14_CONFIGURATION_DEPLOYMENT.md), [release process](20_RELEASE_CHANGE_MANAGEMENT.md) | Change authority go/no-go; recoverability ready |
| Operation | Monitoring, close, backup checks, incident response | Ops, DR, incident runbooks | Service state visible; owner/support route available |
| Maintenance | Corrective/adaptive/preventive/perfective change | [Maintenance plan](17_MAINTENANCE_SUPPORT.md), work log, refreshed docs | Regression/recovery risk contained and docs current |
| Retirement/transition | Approved data export/archive/decommission | Data lifecycle and handover checklist | Verified archive/export, revoked access and retention approved |

No phase should be marked “done” because a template exists; approval requires evidence from that phase.

## 3. Definition of ready (proposed)

A change is ready for implementation when it has: business problem; stable FR/NFR IDs; scope/non-goals; source/data impact; acceptance examples including signs/units/dates; access/privacy policy; owner/priority; migration/backup/reversal implications; test approach and rollback feasibility. Unclear financial recognition rules go back to the finance owner before coding.

## 4. Definition of done (proposed)

- Implementation on the assigned working branch, reviewed and narrowly scoped.
- Characterization/regression and negative-path tests passed with exact environment/results.
- Source, inventory, account and report invariants independently checked for relevant paths.
- Migration rehearsal and backup/restore impact reviewed; no unverified destructive step.
- Security, permissions, read-only and public data exposure reviewed.
- PRD/SRS/traceability/design/API/UI/runbooks updated for material changes.
- Release notes, support instructions, known issues and rollback constraints included.
- Business acceptance and operational approval recorded where risk requires it.
- No keys, real customer data, database snapshots or generated dependency directories added accidentally.

## 5. RACI by role (assign real names before use)

R = responsible, A = accountable, C = consulted, I = informed.

| Work | Product/finance owner | Technical lead/developer | QA | Operations | Security/data owner |
|---|---|---|---|---|---|
| Product scope / finance policy | A/R | C | C | I | C |
| Architecture/implementation | C | A/R | C | C | C |
| Verification / test evidence | C | R | A/R | C | C |
| Business UAT | A/R | C | R | C | C |
| Data migration / rollback | A (business) | R | C | A/R (execution) | C |
| Access/privacy review | C | R | C | C | A/R |
| Release authorization | A (business) | R | C | A (operations readiness) | C |
| Incidents/recovery | C | R | C | A/R | C/R if security |
| Documentation | A by artifact family | R | R | R | R |

Where two approvals are shown, both business and technical/operational approval are required; this is not ambiguous ownership of one action. On a small team, explicitly document compensating independent review.

## 6. Work breakdown and estimation

Estimate discovery, code, data/migration, tests, UAT, security, deployment/rollback, documentation and support separately. Include a staged-data rehearsal and incident contingency for financial/schema changes. Do not derive delivery dates from source line count or number of tests.

Suggested initial work packages: maintenance CLI/operational smoke; journal observation/enforcement design; credential/bootstrap error hardening; uploads/backup scope; privacy/access policy; finance-chain characterization; dependency/CI baseline; incremental service/identity cleanup. These are proposed backlog items, not tasks already implemented.

## 7. Environments and segregation

Developer: disposable local DB and synthetic data, no production SMTP. CI: ephemeral environment and artifacts, no production credentials. Staging: approved/redacted snapshot copy with access controls and nonproduction keys/recipients; public links must not disclose production data. Production: one approved host topology and explicit maintenance schedule, no test/reset/volume harness workloads.

A restored production dataset is still production-sensitive even on staging; redaction, access and retention need owner approval. Do not publish it with the documentation.

## 8. Risk/decision/change management

Maintain the [risk register](21_RISK_TECH_DEBT.md) and [ADR log](25_ADR_DECISIONS.md). Separate observed design from newly approved choices. Any change to booking recognition, source identity, financial sign, deletion, public sharing, migration or backup scope is a business-risk change even if its code diff is small.

Use issue/change templates with severity, owner, evidence, due/review date and release gate. Do not fabricate approvals, sprint velocity, production metrics or implementation progress.

## 9. Quality and communication cadence (proposed)

- Each change: impact review, targeted tests, reviewer and documentation update.
- Each release: risk/defect review, full suite, recovery evidence and go/no-go.
- Weekly active development: high-risk backlog and unresolved business questions.
- Monthly operations: backup/restore/retention/access/dependency review.
- After incident: timeline, root cause, corrective/preventive actions and runbook update.

Use [release/change management](20_RELEASE_CHANGE_MANAGEMENT.md) for actual approval and [handover](27_HANDOVER_CHECKLIST.md) for transition.
