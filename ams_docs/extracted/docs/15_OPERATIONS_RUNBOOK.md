# 15 · Operations and monitoring runbook

**Status:** Proposed operating procedure based on observed code. Roles, hours and alert targets are unassigned. No production monitoring was inspected.

## 1. Service responsibilities

Operations owns host/storage/process/scheduler state, independent backup and restoration. Finance owns business reconciliation and approval of corrections. Administrators own named access and intended public sharing. Developers own implementation defects. One person may fill several roles, but high-impact data changes still require a recorded independent check where feasible.

## 2. Daily start checklist

1. Confirm the intended process/build is serving and the expected runtime DB exists, is plausible in size and contains the expected store data. An empty dashboard after restart is a possible missing/wrong-path DB incident.
2. Review restricted startup/error logs for bootstrap/migration exceptions and repeated database contention. WSGI's “workers disabled” line is helpful but not backup evidence.
3. Confirm yesterday/today's **actual artifact**: correct source, timestamp, size/checksum/validation and independently stored copy. Check scheduler exit code and latest restore-drill age.
4. Check available disk on DB, temp and backup filesystems; growth of WAL/logs/uploads/import artifacts.
5. Verify clock/timezone, intended external origin/TLS and access from staff browsers.
6. Review overdue operational boards and collection queue. These rely on app/browser operation, not guaranteed background push.

Until AUD-001 is fixed, a maintenance cron command cannot be treated as working. Escalate absence of validated recovery artifacts, even when trading pages look healthy.

## 3. End-of-day finance checklist

- Reconcile actual source receipts/payments and transfers with money-account movements.
- Compare physical cash/bank figures with Daily Reconciliation. **Saving counts can post differences immediately**; inspect paired counter effects and next-day openings.
- Do not lock uncounted accounts merely to make all rows green; current code defaults them to expected, not physical evidence.
- Review supplied/unfulfilled bookings, net client outstanding vs gross open bills, supplier/driver obligations and unexplained credits.
- Review stock movement/physical adjustments by material/unit and source-linked conversion/loss.
- Inspect P&L actual/estimated/unresolved-cost warnings and GRN EXPENSE charges independently of payment dates.
- Use the All Entries Register role/status and canonical-money totals; do not sum source and supporting rows together.
- Record unresolved differences with owner/reason, not an automatic balance “fix.” Verify the next backup independently.

## 4. Observability surfaces and limits

| Surface | Use | Limitation / confidentiality |
|---|---|---|
| `/logs/<tab>` | User/activity/page/presence/technical review with filters | Login/settings/local access; personal and financial context; not a public health probe |
| Technical error references | Correlate user report with restricted traceback/context | Never paste full trace to recipient/public channels |
| `errorlog.txt`, `request.log`, `server.log` | Bounded rotating process/request/error diagnosis | Actual path and retention must be verified; reverse-proxy logs are separate |
| Activity/accounting audit tables | Actor/event/diff and financial tombstone investigation | Selected models and best-effort paths, not immutable complete audit |
| `/system_report`, diagnostics/data check pages | Runtime/source/schema condition | Administrator-only context; may be expensive; not a complete business certificate |
| Daily backup UI/status | Settings/history/files/email result | Distinguish stored config, file creation and actual delivery/restore success |
| Manifest `maintenance_status` service | Valid/invalid backups, age, size/free disk, health | CLI front end is broken; service status is not already wired to external alerts |
| Import status/report | Determine server verification after browser timeout | In-process running marker is worker-local; newest disk report supplements it |

The normal hooks suppress raw client-ledger capability paths, but host/proxy logs may not. Never include real QR tokens in monitoring labels or issue URLs.

## 5. Proposed signals and thresholds

These are **initial proposals**, not a delivered monitor or agreed SLA.

| Signal | Suggested trigger | Action |
|---|---|---|
| Unexpected empty/missing DB or changed path | Any production occurrence | Freeze writes, preserve files and investigate P0/P1 data-loss risk |
| Database integrity/FK failure | Any new failure | Stop affected mutations; preserve copy; finance + engineering incident |
| Backup age/independence | Exceeds approved RPO; no valid independent copy | Recovery-readiness incident; verify job failure/storage/key availability |
| Disk free | Forecast below DB + backup staging/rollback requirement | Stop nonessential imports/exports; expand storage/owned cleanup, not live-file deletion |
| Repeated 500/503/lock | Sustained above agreed baseline | Check writer/process topology, transaction duration, filesystem/journal; do not just raise retries |
| Money/stock mismatch | Any unexplained nonzero controlled difference | Freeze affected path and compare source/reference/void state |
| Failed login spike | Abnormal per IP/user | Trusted-proxy/rate-limit review, access investigation |
| Expired TLS/invalid origin/QR | Any intended recipient failure | Correct approved host/config; verify key/source without sharing token |
| Import/report unexpectedly long | Above measured approved workload duration | Check status/log/liveness before retry/cancel; no parallel destructive rerun |

`maintenance_status` marks no/very old backup CRITICAL and intermediate age/invalid-count conditions WARNING using its configured interval; these internal labels are not a measured service SLO.

## 6. Common failure triage

### A. Login redirects back to login

Check client scheme and Secure/SameSite cookies; a secure cookie is not sent on plain LAN HTTP. Check trusted proxy scheme/host, clock and current key continuity; user active status and permissions; login throttle; actual DB identity. Do not disable CSRF or expose credentials to “fix” it.

### B. Database locked / unable to open / disk I/O

Identify process/thread writing, active import/backup, file parent permissions/free space, actual journal and host filesystem compatibility. Preserve evidence. Do not delete WAL/SHM/journal or DB, run concurrent repair, or enable more workers as a reflex. See incident procedures.

### C. Blank data after upgrade

STOP writes. Compare effective absolute DB path and retired-name redirect behavior with pre-change record; locate original DB and sidecars safely; preserve both. Fresh boot auto-creates an empty store. Do not import over the suspected original or restore until ownership/path is established.

### D. Backup configured but no file/email

Check known CLI NameError first, actual scheduler logs/exit code and worker gates/settings enabled. Then destination access/free disk/lock liveness/last artifact. Separate file failure from SMTP/recipient/attachment/encryption error. Never solve enabled encryption failure by silently allowing cleartext email.

### E. Financial mismatch

Record exact entity/date/filter/unit; use source-aware register, canonical ledgers, source/void/reference and allocation paths. Gross bills, net debt, undelivered value and cash are different measures. Do not run `recon-audit --apply`, wipes or raw SQL updates without approved reproduction and backup.

### F. Urdu/PDF/QR/audio issue

Check optional dependencies/font cache, browser fallback, configured public origin/key, recipient eligibility and browser audio gesture/volume/visibility. A visible completed promise or delivered task is not proof a payment/sale posted.

## 7. Capacity and housekeeping

Measure DB/table/WAL/upload/backup/temp/log size trends and long-query/save times before capacity decisions. Retention only acts on recognized owned categories; preserve unknown or invalid backups for investigation. Audit technical-log rotation and activity retention separately. Do not blanket-delete `instance/`, `/tmp`, uploads, locks or sidecars. Confirm owner PID/liveness and age before recovering a stale application-owned lock.

## 8. Operations record

Record timestamp/timezone, build, operator, actual artifact age/checksum/location, disk, errors, close exceptions, incidents and approvals. Keep secrets/capability URLs out. Use [maintenance log](templates/MAINTENANCE_LOG.md) and [incident template](templates/INCIDENT.md). Proposed recovery objectives and escalation are in [DR](16_BACKUP_DISASTER_RECOVERY.md) and [incidents](19_INCIDENT_PROBLEM_MANAGEMENT.md).
