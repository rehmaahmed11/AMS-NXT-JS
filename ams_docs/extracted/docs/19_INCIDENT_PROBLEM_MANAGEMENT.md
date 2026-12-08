# 19 · Incident response and problem management

**Status:** Proposed runbook; named contacts and staffed response targets are open. Do not infer an existing 24×7 team.

## 1. Severity and authority

| Severity | AMS examples | Initial response |
|---|---|---|
| SEV-1 Critical | Suspected data loss/duplicated financial posting, confidential snapshot/public exposure, corrupt DB with no proven recovery, complete trading outage | Incident commander; stop affected writes/exposure; preserve evidence; operations + finance + engineering/security |
| SEV-2 High | Critical workflow unavailable, backups not running, repeated lock/I/O errors, unexplained balances/stock, startup path/journal mismatch | Escalate immediately during staffed hours; contain risk; controlled workaround only |
| SEV-3 Moderate | Isolated print/report/UI issue with verified safe alternative | Capture exact scope; avoid financial workaround; planned correction |
| SEV-4 Low | Cosmetic/documentation/request without integrity/access impact | Backlog with owner/priority |

Impact can elevate severity regardless of frequency. Response/restore times are to be agreed and staffed; no SLA is promised here.

## 2. Incident workflow

Detect → triage/declare → contain → preserve/analyze → recover → independently validate → communicate/close → root-cause/prevent recurrence. Use [incident record](templates/INCIDENT.md). Separate facts, hypotheses, actions and outcomes; record timezone and exact build.

### Immediate safeguards

- Stop only the affected path if safe; freeze all writers for suspected DB/source integrity loss.
- Disable exposed public route/host through approved controls if confidentiality is at risk; preserve logs before rotation.
- Record effective DB path, file sizes/sidecars, process/worker/scheduler state, actual error/reference and last good action.
- Acquire a consistent/offline evidence copy with main DB and active sidecars; hash it. Preserve uploads/config/keys separately with restricted custody.
- Never delete SQLite sidecars, reset instance, import over evidence, run automatic recon/repair or retry destructive operations blindly.
- Do not place customer records, credentials or bearer QR links in public tickets/chat.

## 3. Playbooks

### INC-A · Empty store after restart/deployment

1. Freeze new entries before users recreate masters/orders.
2. Compare configured/effective DB path and retired-name redirect with pre-change records; inspect parent/mount/permissions and expected file existence.
3. Preserve the newly created blank DB and locate original DB/sidecars without overwriting either.
4. Establish the authoritative copy/recovery point with operations/finance. Reconfigure/recover on staging first; clean restart and reconcile.
5. Re-enter any intervening entries only after duplicate/lineage review and approval. Add detection/fail-closed regression as follow-up.

### INC-B · Database lock, disk I/O or cannot-open error

Capture disk/mount permissions, actual journal mode, long writer/import/backup and process topology. WAL can be unsuitable on network storage, and changing the environment alone does not convert an existing DB. Stop conflicting operations and use approved offline maintenance/recovery if needed. Raising retry budgets or adding workers can hide/amplify the fault; deleting WAL/SHM can lose data.

### INC-C · Duplicate/wrong money, debt, stock or profit

Freeze affected posting/repair path. Record source IDs/bill/date/party/unit, void/revision/key/reference state and exact filters. Compare canonical source/settlement/account/allocation evidence, not a sum of register rows. Check advances vs delivered debt, gross vs net payables, expense recognition vs settlement and returns vs refunds before assuming corruption. Reproduce on a restricted copy; approve exact reversible repair and validate related projections. Never make an unexplained balancing entry to close the ticket.

### INC-D · Backup absent or invalid

Check AUD-001, actual job exit/log and artifact source/time/checksum, lock liveness/free space and independent copy. File saved and email sent are separate states; enabled encryption can intentionally block mail. Preserve last known-good copies; suspend destructive deployments/imports until recovery confidence is restored. Do not prune first to “free space” without risk review.

### INC-E · Public/credential exposure

Restrict exposure, preserve access logs under controlled custody and involve security/data owner. Determine affected routes/files/time/recipients and key/token scope. Revoke affected client QR links or rotate keys only through a deliberate plan; assess bill links, sessions and printed-document reissue. Remove unsafe defaults/disclosures through reviewed changes; exposed secrets need revocation, not just hiding a file. Assess notification/legal duties with authorized advisers — this document does not assert a jurisdictional deadline.

### INC-F · Import timed out / uncertain result

Do not start another import. Inspect `/import_export/full_db_import_status`, latest restricted report and server/job liveness to distinguish upload, validation, active import, completed success or rollback. Freeze competing writers. Compare target state and pre-import backup before recovery; report count/index/default details. Browser failure does not prove database rollback.

### INC-G · Print/QR/alarm failure

Use approved browser/PDF fallback and manual operational alert, not a second sale/payment. Check fonts/native extras, recipient origin/eligibility/key and browser audio policy. A completed board item is not evidence that money/stock changed. Log device/browser/layout and sanitized sample without real QR token.

## 4. Recovery decision and validation

Use [DR](16_BACKUP_DISASTER_RECOVERY.md) for verified restoration. Decide whether to resume, revert code, restore data or use a restricted workaround based on schema compatibility and intervening writes. Finance must approve data loss/re-entry. Preserve failed state and independent safety copies. Verify integrity/FKs/indexes, account/stock/source/booking/loan controls, access, uploads/key/public origin and clean restart before reopening.

## 5. Communication plan

Record audience, owner, channel, timestamp, confirmed impact, affected functions, safe user instruction, next update time and recovery decision. Do not claim “no data loss” until independent reconciliation supports it. Public/user communication should exclude internal traces, passwords, customer balances and raw token links. Contact details and notification duties must be filled by the operator/business owner.

## 6. Problem management / post-incident review

Within an owner-approved review window record timeline, trigger, technical/root/contributing causes, control/detection gaps, actual loss/downtime, why tests/backup gates did or did not detect it, corrective action and preventive regression. Assign each action a real owner, due date and verification. Distinguish a workaround from permanent resolution. Update risks, ADRs, tests, runbooks and training; close only after independent evidence.

Current scan findings are not live incidents. The reproduced maintenance/journal/predicate observations are isolated verification evidence, not claims of an actual breach or production data loss.
