# 27 · Handover, acceptance and ownership checklist

**Status:** Handover checklist, **not completed acceptance**. Named people, dates, approvals and production state remain open.

## 1. Documentation delivery boundary

Delivered documentation should include PRD/SRS, process/design/data/API/UI/security, SDLC/QA/UAT, deployment/operations/recovery/maintenance/incidents/migration/release, findings/traceability/glossary/training/charter, reusable templates, reproducible inventories and editable Word/downloadable package. The Markdown index is the source of navigation; generated volumes are reading copies.

No application bug fix, production deploy/import/restore, business-data change, external hosting configuration or legal/finance/security certification is included. Historical snapshots/old ZIP are **not** part of the documentation download.

## 2. Ownership to assign

| Area | Required accountable role | Name/contact | State |
|---|---|---|---|
| Product scope and priorities | Business/product owner | Open | Pending |
| Finance/recognition/reconciliation | Accountant/finance approver | Open | Pending |
| Code/design/dependency/migrations | Technical lead | Open | Pending |
| Tests/UAT/evidence | QA owner | Open | Pending |
| Hosting/storage/schedule/recovery | Operations owner | Open | Pending |
| Data/access/privacy/secrets | Data/security owner | Open | Pending |
| Training/support and escalation | Support coordinator | Open | Pending |

Use a restricted contact record for personal contact details; do not invent them.

## 3. Business and technical review

- [ ] PRD scope/personas/non-goals match actual business need.
- [ ] FR-001–043 and NFR-001–014 reviewed, priorities/acceptance signed.
- [ ] Finance approves GRN cost/billing/expense recognition, advances/supply/returns/refunds/loans/day differences.
- [ ] Architecture/schema/route/template inventories reviewed by maintainers; inactive root/tenant/rental surfaces understood.
- [ ] Actual tests vs source observations vs historical evidence and pending UAT are understood.
- [ ] Supported host/browser/printer/locale/native dependency matrix approved.
- [ ] Baseline risk register assigned owners/dates; no assumed closed/accepted findings.

## 4. Operational readiness — mandatory before production acceptance

- [ ] Maintenance CLI fixed in a separate reviewed change and verified help/status/create/verify/restore/failure paths.
- [ ] Actual runtime DB identity/path/journal and filesystem compatibility checked; missing-path/new-install policy approved.
- [ ] WSGI startup disclosure and initial admin provisioning hardening resolved or explicitly controlled.
- [ ] Effective actual upload paths match recovery scope; key/config custody is separate and recoverable.
- [ ] Independent verified backups and alerting/scheduler exit checks exist; defaults/short retention not mistaken for policy.
- [ ] Full staged DB+files+key restoration timed/reconciled; RPO/RTO approved and met or exception accepted.
- [ ] Access/username allowlist/public links/party balance lookup/read-only GET policy reviewed.
- [ ] Sensitive historical repo artifacts/public photos/log retention reviewed; secrets kept out of documentation.
- [ ] Negative permission/CSRF, critical finance chain and representative UAT executed.
- [ ] Rollback/loss/re-entry authorization and incident contacts ready.

## 5. Knowledge transfer sessions (proposed)

| Session | Demonstration | Acceptance evidence |
|---|---|---|
| Product/finance | Purchase→book/supply→settle→return→P&L/ledger explanation | Numeric UAT and documented policy questions |
| Developer | Factory/wiring, canonical services, migration/test/inventory refresh | Safe synthetic change walkthrough and review |
| Operations | Config/path/actual journal, worker topology, logs and backup artifacts | Correct diagnosis and staged recovery, not only UI settings |
| User/admin | Correct category/master/account/date, draft/corrections/QR and tracker isolation | Observed synthetic practice and escalation |
| Security/data | Named privileges, public sharing, key/backup/log retention | Access review and approved custody/retention |

## 6. Documentation acceptance vs system acceptance

Documentation acceptance confirms usable artifacts and source-grounded accuracy with known gaps. System acceptance requires actual business/host/security/recovery verification and risk decisions. They are separate signatures. The scan's test evidence does not approve live trading or replace finance reconciliation.

| Decision | Actual approver | Date | Outcome / exceptions |
|---|---|---|---|
| Documentation baseline accepted | Unassigned | — | Pending |
| Business requirements/UAT accepted | Unassigned | — | Pending |
| Security/data policy accepted | Unassigned | — | Pending |
| Operational/recovery readiness accepted | Unassigned | — | Pending |
| Production release authorized | Unassigned | — | Pending |

Use [approval](templates/APPROVAL.md) and [risk acceptance](templates/RISK_ACCEPTANCE.md). Keep unresolved questions in the register with a review date rather than fabricating approval.
