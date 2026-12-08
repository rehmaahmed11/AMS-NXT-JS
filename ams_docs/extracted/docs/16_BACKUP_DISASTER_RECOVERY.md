# 16 · Backup, restoration and disaster recovery plan

**Status:** Code-grounded design + proposed controlled runbook. **A complete restore drill was not performed in this task.**  
**Critical:** `tools/maintenance.py` currently fails before parsing any command (missing `import os`, AUD-001). Commands from that CLI are **unavailable**, including status/verify/restore, until separately fixed and tested.

## 1. Recovery objectives and authority

**Proposed only:** RPO ≤24 hours; RTO ≤4 hours for a single-store incident. Neither is approved, measured or guaranteed. Finance must approve acceptable loss/re-entry of transactions; operations must prove the target using staged restoration and reconciliation. Assign incident commander, recovery operator, finance validator, secret custodian and communications owner.

A backup on the same host protects some operator mistakes, not host loss/ransomware/account compromise. Keep independently controlled copies and separately protected key/config recovery. Database integrity alone is not recoverability.

## 2. Four distinct artifact families

| Artifact / service | Contains and validates | Exclusions / restoration boundary |
|---|---|---|
| Daily `.db` (`daily_backup.py`) | Online SQLite copy; probe tables + integrity; staged publish; default one-day file retention; optional SMTP | **DB only**; `include_uploads` setting is not used to include files; local/download copy remains plaintext; not a manifest restore input |
| Manifest directory (`maintenance.py`) | `database.sqlite3`, `manifest.json`, configured `uploads/`; table/integrity/hash/size validation; staged publish; known-valid retention default 3 | No application source, dependencies, logs, secret key/config or arbitrary files; upload path mismatch must be resolved |
| Portable `.amsdb` (`full_db_sync`) | Online-copy DB + metadata; clears legacy plaintext password field in copy only; verification/count/FK report; single-file sealing | Still includes hashes, financial/contact data and settings; import replaces rows under target schema, not complete host restore |
| Encrypted `.amsenc` mail attachment | AMSENC1 salt + authenticated encrypted payload, derived passphrase key | Encrypts outbound attachment only when enabled; must decrypt to DB before compatible DB recovery; no implicit uploads/config |

No format includes an automatic fully configured runnable server. Match input to the right restore/import service, do not rename file extensions to make it fit.

`tools/restore_drill.py` can decrypt an AMSENC1 copy and print integrity/FK/count checks, but its exit-success decision currently uses integrity only, not the reported FK violations (AUD-020). It is not a full DB+uploads+key/application recovery drill; inspect every result and independently enforce FKs/finance checks.

## 3. Observed backup safety design

Manifest service uses SQLite online backup, captures configured uploads, writes manifest/hash metadata, validates staged contents, publishes then prunes known-valid older backups. It has conservative mkdir lock recovery based on age **and** owner liveness. It skips symlink uploads and rejects unsafe manifest paths. Upload copy and DB snapshot are not one cross-filesystem atomic transaction; freeze relevant writes for a consistency-critical recovery point.

Daily service creates one backup per Pakistan calendar day (or configured scheduled time), stages/verifies it and rotates after success. Mail/encryption error is separate from disk-copy success; verify both results. `keep_days`/file-retention semantics need confirmation against the current UI before approving a retention schedule. Defaults are too short to assume long-term protection.

## 4. Required recovery set

- Consistent DB copy with checksum, source path/build/date/schema/migrations and validation result.
- Actual permanent upload paths and file inventory/checksums, not merely a configured path that the writer ignores.
- Stable `SECRET_KEY`/instance key in a separate secret store; SMTP/encryption/public-origin and host configuration custody without putting secrets in reports.
- Matching source/build/dependency versions, native PDF/fonts and process/scheduler configuration.
- Recovery instructions, approved RPO/RTO, last drill results and business control totals.

Store keys/passphrases separately from encrypted attachments and mailboxes. If a key is compromised, preserving old public links is secondary to the incident revocation plan.

## 5. Establishing backups (controlled procedure)

1. Resolve AUD-001 via a separately reviewed change; add help/status/create/verify/restore failure-path smoke on disposable data. A cron entry with exit 1 is not a backup.
2. Confirm effective runtime DB path, actual journal/filesystem, configured and actual uploads and adequate staging/free disk.
3. Select daily DB plus independent upload/key process, or a verified manifest backup plus independent copy; document retention/frequency and custody.
4. Schedule an external explicit process under the right service identity/environment. Web WSGI does not run workers; daemon-thread fallback is not downtime protection.
5. Inspect return code, artifact content/size/hash, freshness and independent transfer; test detection of disk/lock/mail/encryption failure.
6. Restore to staging and reconcile before declaring the schedule operational.

Until repaired, use only an **owner-approved, separately tested** SQLite-consistent backup process. The stdlib `full_db_sync backup/export` utilities exist, but do not cover uploads/key/config and are not a substitute for proving restoration. Never raw-copy only a live WAL main file.

## 6. Manifest restoration procedure (service design; CLI currently blocked)

**Authorization:** incident/change approval, trusted verified source, documented loss window, stopped application writers/schedulers, adequate disk and recovery access.

1. Preserve current failed DB and **all active sidecars**, uploads, key/config and logs using an approved consistent/offline acquisition; record checksums and incident timeline. Do not clean up evidence.
2. Copy source backup to protected recovery workspace; verify manifest version, DB integrity/table set/hash and every declared upload path/size/hash.
3. Rehearse on an isolated target using matching source/config and nonproduction origin/mail settings. Do not publish restored public links accidentally.
4. The implemented `restore_backup` stages a pinned source, creates a pre-restore safety backup, online-copies into the target, validates DB and then publishes uploads. On failure it attempts DB/upload safety rollback and reports recovery failure distinctly.
5. Review safety copy independently; the service can prune old valid backups when making safety copies. Keep the chosen source and incident evidence independently pinned, not only in rotating retention.
6. After approved restore, restart cleanly to avoid stale pooled handles and inspect migration/bootstrap output. Do not claim service-level hash checks prove application compatibility.
7. Run technical, finance, stock, access, document and public-link validation below. Resume writers only with named go decision.

Restoring a plain DB/snapshot is a **different** controlled path: stage a target schema and use the compatible engine import or approved offline host restoration. It may preserve target schema state and replace users. It is not equivalent to `restore_backup` on a manifest directory.

## 7. Validation and business reopening

Technical: exact effective path; expected file/table/migration/schema; full integrity and zero FK violations; intended indexes and no unreviewed lost unique indexes; successful restart/login and suspended/limited-user behavior.

Finance: source counts and recent references; account opening + active in/out; client/supplier/driver/loan balances; booking advance/supply/undelivered; daily counts/counter postings; P&L confidence/recognition. Stock: each unit/material movement total; GRN/converted allocation conservation; returns/loss.

Files/security: upload samples; stable key/config; intended QR origin/validity/revocation; fonts/print; no mail to real recipients from staging. Reconcile transactions between recovery point and freeze time from independent evidence, with finance-approved re-entry and duplicate detection.

## 8. Failure branches

| Failure | Required action |
|---|---|
| Hash/integrity/FK/index inconsistency | Quarantine candidate; try known-good prior copy; no partial production publish |
| Missing key/passphrase | Escalate secret custody; no invented reset; assess QR/session/reprint impact |
| Missing uploads | Preserve DB evidence and disclose incomplete recovery; obtain correct file source before sign-off |
| Safety rollback fails | Keep writers stopped, preserve both states, escalate engineering/operations; do not loop blindly |
| Backup source potentially malicious | Treat manifest/database as untrusted input; inspect and isolate; never execute embedded SQL from arbitrary source |
| Restored totals differ | Finance incident, compare source filters/date/voids and lost window; no automatic balancing entries |
| RPO/RTO exceeded | Communicate actual loss/downtime and approval decision; update objectives/control investment |

## 9. Drill and retention record

Proposed cadence: monthly artifact validation; quarterly staged full recovery and after major schema/backup/host/key changes. Retention schedule, off-host protection and legal period require approval. Use [restore drill](templates/RESTORE_DRILL.md) to record exact source/build/hash, start/finish, actual RPO/RTO, technical/finance checks, failures and signatures. No drill has been marked passed by this documentation.
