# 28 · Training, rollout and adoption plan

**Status:** Proposed plan, not delivered training or scheduled rollout. Owners, dates, staffing and device scope need approval.

## 1. Audience and learning outcomes

| Audience | Must demonstrate on staging | Reference |
|---|---|---|
| Sales/cashier | Correct client/item/unit/category/date; draft/resume; Paid Now account; partial booked supply; no duplicate retry; correct print | User guide; UC-04–07; UAT-09–16 |
| Purchasing/yard | Multi-line GRN; INVENTORY vs EXPENSE vs supplier-billing; dispatch; source-linked conversion and physical loss/count | UC-02/08/09; UAT-06–08/19–21 |
| Accountant/owner | Distinguish money/debt/advance/undelivered; loans and transfers; count-save counter postings; gross vs net; supported P&L cost | Glossary; UAT-17–27 |
| Administrator | Least privileges, master identity/history, QR disclosure/revoke, settings/sidebar, import staging and dangerous-tool boundaries | Security; user/admin guide; UAT-01–05/29/34–38 |
| Operations/support | Actual path/journal/worker/log diagnosis; independent artifact checks and full recovery; safe evidence/escalation | Deployment/ops/DR/incident runbooks |
| QA/developer | Requirement trace, shared authorities, regression/failure/restore tests and migration release gates | HLD/LLD/SRS/traceability/QA plan |

## 2. Training approach

Use synthetic named examples, separate staging keys/origin/recipients, approved screens and real intended printer/browser. Demonstrate a normal flow, validation failure, permission denial, duplicate/slow save and safe support report. Users perform the flow themselves, explain the balance/unit/date and identify the saved source reference.

Do not train with real customer ledgers in shared screenshots or active public capability links. A copied production database remains restricted and requires access/redaction/retention approval.

## 3. Proposed session sequence

1. **Domain orientation:** source document vs obligation vs actual money vs projection; GRN does not pay; advance does not equal revenue; return does not necessarily refund.
2. **Trading practice:** purchase fixture P, sale S, booking B, returns and service line, using [UAT examples](11_UAT_ACCEPTANCE.md).
3. **Control practice:** physical stock and cash count, lock/unlock behavior, register/P&L warnings and independent reconciliation.
4. **Independent boards:** Tasker transitions/handoff, promise completion and private note tabs/missed/snooze; prove no auto-posting. Test overlapping siren ownership and manual fallback.
5. **Admin/security:** permissions, active/suspended accounts, QR sharing/revoke, logs and data movement approval.
6. **Operations:** known defects, actual backup/scheduler evidence, staged recovery and incident simulation.

Durations and dates depend on staff availability/competence and are intentionally not fabricated.

## 4. Rollout stages and gates

| Stage | Activity | Exit gate |
|---|---|---|
| Preparation | Assign owners, accepted scope/rules, resolve/contain critical findings, safe data/config/device setup | Training and recovery ready |
| Staging pilot | Representative staff execute end-to-end UAT and support scenarios | Finance/operations accept evidence; defects dispositioned |
| Controlled cutover | Writer freeze, verified backup/migration plan, go/no-go, approved release | Actual path/data/permissions/finance controls verified |
| Observation period | Named support, daily source/stock/cash/backup checks, error review | Stable agreed period with no unaccepted high-impact issue |
| Steady-state | Handover to support/maintenance schedule | Owners/contacts/drills/documentation current |

Any parallel paper/old-system operation needs a clear authoritative source, controlled re-entry and duplicate prevention; do not post both histories blindly. No cutover is approved by the existence of this plan.

## 5. Adoption and competence measures (proposed)

Measure successful independent task completion, correct interpretation of balances/units/alerts, save-error recovery without duplicate posts, reconciliation time, support incident types and actual restore competence. Establish a real baseline before numeric adoption goals. Attendance is not proof of competence; screenshots are not proof money/stock reconciled.

## 6. Training record and feedback

Record participant role (restrict personal details), build/environment, scenario IDs, observed results, trainer/date, mistakes, corrective practice, open policy questions and approval. Feed unclear labels/rules into requirements and UAT, not undocumented workarounds. Refresh training for finance semantics, permissions, QR, migration/restore or count-posting changes.

**Current status:** guide and plan prepared; no staff session or production rollout conducted.
