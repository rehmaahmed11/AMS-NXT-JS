# 29 · Project charter and feasibility assessment

**Status:** Proposed governance for maintaining the existing product, not a newly approved project.  
**Evidence:** [PRD](01_PRODUCT_REQUIREMENTS.md), [scan](24_SOURCE_SCAN_REPORT.md), [risks](21_RISK_TECH_DEBT.md).

## Charter

| Item | Baseline |
|---|---|
| Initiative | Establish a controlled AMS v6 product/engineering/operations baseline |
| Business problem | Protect trading, stock and money records while making behavior and support procedures explicit |
| Sponsor / budget holder | Open — appoint business owner |
| Product/finance approver | Open — appoint owner of booking, costing, return and reconciliation rules |
| Technical/operations/QA owners | Open — assign accountable people; one person may hold multiple roles but approvals must be recorded |
| In scope | Requirements and as-is design; quality/release controls; support, maintenance and recoverability |
| Excluded | Unapproved rewrites, production data changes, accounting certification and external infrastructure changes |
| Deliverables | Indexed lifecycle docs, source/schema/route/test inventories, findings, acceptance and handover checklists |
| Success | Reviewers can trace a business requirement to code and validation; operators can diagnose and recover with an approved plan |
| Completion condition | Documentation review and ownership assigned; remediation is a separate prioritized workstream |

## Stakeholder register

| Role | Interest | Required involvement |
|---|---|---|
| Business owner | Trading continuity, correct dues, controlled access | Scope, exception acceptance, go/no-go |
| Accountant | Reconciliation, recognition, traceable corrections | Numeric UAT and recovery validation |
| Sales/yard staff | Quick, reliable entry and understandable errors | Workflow and browser UAT |
| Administrator | Permissions, master data, imports and document printing | Access matrix and training |
| Developer | Safe changes, reproducibility and maintainability | Design, tests, release evidence |
| Operations owner | Hosting, backups, monitoring and incidents | Environment, schedule, restore drill |
| Data owner | Personal and commercial information | Retention, export/sharing and artifact access |

No repository evidence establishes stakeholder names or formal service contracts.

## Feasibility

| Dimension | Assessment | Evidence and qualification |
|---|---|---|
| Technical continuation | Feasible for controlled single-store use | Fresh boot, migrations, selected pages and 252 distinct tests validated in isolation |
| Hosting portability | Conditional | Core dependencies are small; PDF/Urdu native libraries and SQLite filesystem behavior need host validation |
| Operations | Not yet independently proven | Maintenance CLI is broken; cron/off-site backup/restore were not exercised on a real host |
| Financial correctness | Partially characterized, not certified | Strong domain rules and targeted tests; no comprehensive fresh finance UAT or statutory assurance |
| Security/privacy | Hardening needed | Default admin fallback, boot traceback disclosure, sensitive artifacts and access-policy decisions |
| Scale | Unknown | No current load benchmark or production workload/profile available |
| Schedule/resource | Open | No estimates or named capacity in repository; prioritize proof of recoverability before enhancements |
| Legal/licensing | Review required | No top-level project license found; bundled font/vendor redistribution obligations need owner review |

## Alternatives (proposed, not selected decisions)

1. **Stabilize the present modular monolith:** lowest near-term migration risk; add operational tests and reduce high-risk debt incrementally. Recommended first step.
2. **Move persistence to a client/server database:** potentially improves multi-writer operations but requires replacing SQLite-specific SQL, PRAGMAs, snapshots and deployment assumptions. Not a configuration-only change.
3. **Adopt a different ERP:** requires verified export/mapping/reconciliation, business retraining and parallel close; no replacement product was evaluated in this scan.
4. **Rewrite the application:** highest risk to encoded booking/return/costing history; defer until domain characterization and migration acceptance are complete.

## Proposed milestones and exit criteria

| Milestone | Exit evidence, not a promised date |
|---|---|
| M1 Baseline | Reviewed PRD/SRS/design, approved scope and named owners |
| M2 Recoverability | CLI remediation, independent backup, restore rehearsal with reconciliation |
| M3 Hardening | Security findings dispositioned, negative access and failure-path tests |
| M4 Release control | Reproducible environment, automated gates, traceable change approval |
| M5 Business acceptance | Representative UAT including partial fulfilment, returns, close and printing |
| M6 Steady-state handover | Support contacts, monitoring, maintenance schedule and retention approved |

## Constraints, assumptions and decisions needed

The installed production version, host account configuration, data volume, backup history and support arrangements are unknown. Historical audit output is useful context but cannot be used as current sign-off. Financial identities and source backups are more important than achieving a cosmetic “all green” report. Budget, dates, host capacity, service objectives, data retention and segregation of duties must be approved through the [change process](20_RELEASE_CHANGE_MANAGEMENT.md).
