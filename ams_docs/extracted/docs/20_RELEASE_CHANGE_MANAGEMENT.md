# 20 · Release, configuration and change management

**Status:** Proposed controlled process. No commit, deployment, PR approval or business acceptance is implied by this documentation delivery.

## 1. Version/provenance model

Track product version (`VERSION` currently 6.0), exact source commit, runtime schema family (`v44`), applied migration files/max (`18` in the fresh scan), dependency lock/environment and documentation revision independently. A filename “v44” does not prove schema/data compatibility. Historical release metadata, ZIP bundle, manifest and current checkout can describe different artifact sets.

Every released package should include source SHA, build date, dependency profile, migration checksums, sanitized verification results, known issues, rollback constraints and documentation revision. Do not ship runtime DBs, keys, uploads, historical snapshots, caches or old audit artifacts without an explicit restricted-distribution reason.

## 2. Change classes

| Class | Examples | Minimum review |
|---|---|---|
| Documentation-only | Clarification, inventories, runbook/templates | Source accuracy, links/build, privacy; no hidden runtime edits |
| Ordinary application | UI/report display with no policy/data shift | FR/NFR impact, regression/access, user review |
| Financial/domain | Pricing/FIFO/booking/returns/reconciliation/identity | Finance + technical + QA; invariant/reversal/period tests |
| Schema/data/repair | Migration, snapshot import, wipe/purge, historical correction | Data owner + operations + finance; rehearsed backup/rollback |
| Security/hosting | Permissions, public links, keys/cookies/proxy, dependencies/filesystem/workers | Security + operations + technical and recovery impact |
| Emergency | Incident containment/restoration | Incident authority, minimal scoped action, preserved evidence, retrospective review |

## 3. Source/configuration discipline

Use the assigned working branch and reviewed diffs; keep production data/secrets out of Git. Do not rewrite applied migrations. Environment/config changes deserve a change record even without a code diff, particularly DB path, origin, cookie security, worker flags, journal mode, encryption and retention.

Repository `requirements-lock.txt` is historical; source ranges can resolve differently. Capture/approve exact deployed versions and native PDF dependencies. The documentation scan's environment is not an automatic production lock.

## 4. Pre-release evidence checklist

- [ ] Approved problem/FR/NFR/change and scope/non-goals.
- [ ] Source/design/data/API/UI/security/ops impact reviewed; relevant ADR updated.
- [ ] Targeted and full tests exact outcomes, skips, environment; failure/permission/idempotency/reversal coverage.
- [ ] UAT/finance controls, real browser/print/QR where impacted; unresolved cost warnings understood.
- [ ] Fresh + old-copy migration/restart/integrity/FK/index/count checks where applicable.
- [ ] Maintenance CLI and schedule actually work (AUD-001 currently open); independent DB+files+key backup and staged restore evidence.
- [ ] Effective DB path/journal/host/proxy/cookies/worker configuration verified.
- [ ] Open risk/defect exceptions authorized with compensating control, expiry and retest.
- [ ] Release notes/training/support/monitoring/rollback ready; writer freeze and operators named.

No box is marked complete merely by producing this checklist.

## 5. Go/no-go and rollout

Product/finance accepts business outcomes and loss risk; QA reports verification without concealing gaps; operations accepts recovery/process/storage; security/data owner accepts access/sharing risks as applicable; technical lead confirms compatibility and known issues. Record decisions by actual people. Current baseline contains unresolved operational/security findings; it is not a blanket production-ready release.

Use the [deployment runbook](14_CONFIGURATION_DEPLOYMENT.md). Start with staging and one controlled process; freeze writers for risky changes; inspect boot/migration/effective data before reopening; monitor source/financial invariants and errors during an agreed observation window. Do not run bulk tests/audit harnesses on production.

## 6. Rollback and forward-fix policy

Define last safe rollback point before deploying. If new schema/data or accepted transactions make old code unsafe, rollback requires controlled data recovery or a forward fix, not just a Git checkout. Preserve the failed state and reconcile the lost/intervening window. Never delete migration history, overwrite a live DB under open pools or run a wipe as an “upgrade.”

Emergency changes use the same evidence principles with minimal safe scope and retrospective review. A temporary workaround has an owner/expiry; it is not permanent closure.

## 7. Release record and communication

Use [change request](templates/CHANGE_REQUEST.md) + [approval](templates/APPROVAL.md). Record build/SHA, environment/dependencies, migration files, test/UAT evidence, risks/exceptions, backup/recovery point, actual start/finish, operator, approvals, post-release checks and rollback outcome if used. User notes should explain changed workflow, calculations, access, known limitations and safe support contact without exposing sensitive details.

## 8. This documentation release

Revision 1.0 is reconstructed from baseline `812919194a1c8a521750973399089c5742cf2076` on 2026-12-08. It adds lifecycle documents, evidence inventories, safe documentation tools and navigation, plus ignores local scratch. It does **not** repair the app, change financial behavior, modify historical snapshots or certify production readiness. Generated Word/PDF/ZIP files are documentation deliverables only.
