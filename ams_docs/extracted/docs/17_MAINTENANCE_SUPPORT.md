# 17 · Maintenance and support plan

**Status:** Proposed service-maintenance baseline for the observed application. No support contract, team, SLA or warranty is established by the repository.

## 1. Maintenance scope

| Type | AMS-specific examples | Approval/test requirement |
|---|---|---|
| Corrective | Maintenance CLI NameError, journal/config drift, calculation or reference defect | Reproduction + targeted regression + full risk impact |
| Adaptive | Python/dependency/native PDF/host filesystem/browser change | Compatibility, migration, print/QR and recovery rehearsal |
| Preventive | Dependency/security review, independent backup drill, retention/access audit, explicit imports | No unapproved financial cleanup; measurable risk reduction |
| Perfective | Usability/report speed, master selection, diagnostics and workflow clarity | Approved FR/NFR, no semantic finance changes hidden as refactor |
| Data repair | Fix proven source/effect corruption or mistaken historical action | Restricted change, backup, exact rows/invariants, dry run and finance sign-off |

Documentation is a maintained artifact, not a one-time generated report; see [document maintenance](31_DOCUMENT_MAINTENANCE.md).

## 2. Support tiers (assign real people)

- **L1 operator/admin:** reproduce safe UI steps, capture reference/date/filter/unit, check permissions/browser/config/artifact age; never wipe/import/SQL-fix.
- **L2 operations/finance:** diagnose host/path/backup/clock/posting differences; approve access and business interpretation; isolate incident and preserve evidence.
- **L3 developer/security:** characterize code/data failure, develop reviewed fix/migration/repair, run regression and security/recovery validation.
- **Business/data owner:** approve recognition policy, loss window, destructive correction, retention and confidential data sharing.

Support tickets must not include passwords, production DBs, raw QR tokens, detailed client ledgers or unredacted screenshots by default. Use a restricted evidence location with least-privilege access when real data is essential.

## 3. Maintenance calendar (proposed)

| Cadence | Task | Completion evidence |
|---|---|---|
| Daily | Service/error/path/disk review; actual independent backup; finance/stock/day-close exceptions | [Operations record](15_OPERATIONS_RUNBOOK.md), artifact checks, issue IDs |
| Weekly | Review repeated lock/500 errors, failed jobs/imports, unusual login/access and unresolved differences | Root-cause ticket and owner, not just restart count |
| Monthly | Verify restore samples, backup/retention/storage growth, user privileges and QR-sharing intent; review dependencies | Validation report, access approvals, staged update decision |
| Quarterly | Full staged DB+files+key recovery; UAT/high-risk source-chain sampling; capacity/browser/print review | Timed restore + reconciled controls, signed exceptions |
| Per release | Source/dependency/migration/inventory/traceability update; rollback and training review | Release evidence and go/no-go |
| After incident/change | Targeted fault tests and runbook refresh | Post-incident actions closed with verification |
| Annual/owner-defined | Retention/legal/accounting policy and business continuity review | Approved policy/version; do not invent legal retention periods |

## 4. Safe maintenance boundaries

The runtime DB path, uploads and secret key are **persistent assets**, not disposable build output. Startup itself writes schema/backfills. Never run old tests/audit/reset/volume harnesses on production or initialize the app against an unknown file for inspection.

Do not delete live SQLite WAL/SHM/journal, replace the DB under open pools, broaden directory permissions, disable CSRF or silence cost warnings as a workaround. Respect period locks and domain reversal services. Read-only diagnosis is not authorization for a repair.

`tools/maintenance.py` is not currently runnable; even `--help` fails. Do not publish scheduler commands as proven until AUD-001 has a separately reviewed fix and regression. The [risk register](21_RISK_TECH_DEBT.md) is the authoritative known-issue status for this baseline.

## 5. Change intake and impact checklist

Every maintenance request records symptom/business impact, affected FR/NFR, source/data/version, reproducible synthetic case, urgency, expected/actual, workarounds and owner. Assess:

- Source/party/account/stock/report identities and reversal.
- Dates, permanent numbers, money precision, units, closed periods.
- Authentication/module/local-role/read-only/QR and personal-data exposure.
- Migration/import/export/backup/restore/wipe/audit scope.
- Host filesystem/dependency/browser/native font and scheduled-worker behavior.
- Concurrency/idempotency/revision and error/failure handling.
- Training, documentation and rollback constraints.

Use [change request](templates/CHANGE_REQUEST.md), [defect](templates/DEFECT.md) and [release process](20_RELEASE_CHANGE_MANAGEMENT.md).

## 6. Data repair workflow

1. Freeze only the affected path (broader stop if integrity/duplicate risk); preserve original evidence and independent consistent backup.
2. Reproduce on a restricted staged copy; identify source of truth and exact proposed changes; compare period/filter/void/projection interpretation first.
3. Write a report/dry-run with explicit predicates/PKs and before/after invariant expectations. A name-only predicate is not sufficient financial identity.
4. Obtain finance/data/technical authorization, including irreversible effects and rollback boundary.
5. Execute once in an approved window with source-key/idempotency control, record operator/build/checksums and verify complete linked effects.
6. Independently reconcile and retain repair evidence; fix root cause/regression, not only totals.

Legacy `recon-audit --apply`, wipe/purge routes and repair utilities are destructive. Their existence is not a recommendation to use them for unexplained balances.

## 7. Dependency and configuration maintenance

Inventory Python ranges/optional extras and exact deployed versions. Review advisories/licensing from authoritative sources when planning updates; no current vulnerability database scan was performed here. Pin/test a release environment rather than assuming all allowed future versions behave identically. Record native PDF/font dependencies and effective PRAGMAs/cookie/origin/worker settings, not only environment files.

Test existing-schema journal behavior before changing host/filesystem. Separate encryption of emailed attachments from local backup/download security. Validate photos are in the backup's actual scope after storage changes.

## 8. Retirement and transition

Export an owner-approved final snapshot and reports with checksums, retain required data/key/config under approved custody, verify re-read/restore, revoke sessions/public links/SMTP/service access as appropriate, remove scheduled jobs and securely dispose of unneeded copies under retention policy. Do not assume a row wipe or Git deletion erases old snapshots, backups, mail attachments or repository history.

## 9. Service measures and reporting

Track incident recurrence, time to acknowledge/restore, unresolved high-risk issues, actual independent backup age/drill success, data mismatches, change failure rate and documentation currency. None has a measured production baseline in this scan. Proposed support response/restore targets must be approved and staffed; the documentation does not promise 24×7 support.
