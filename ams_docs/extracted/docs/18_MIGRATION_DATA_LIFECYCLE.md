# 18 · Migration, import/export and data lifecycle plan

**Status:** As-is capability boundaries + proposed controlled execution process. No production import, wipe or migration was performed. Historical snapshots were inspected immutably only.

## 1. Do not confuse the data-movement paths

| Path | Implemented purpose | Important boundary |
|---|---|---|
| Automatic startup migrations | Pending numbered `app/migrations/*.sql`, ORM compatibility and bootstrap | Writes on startup; no general downgrade; rehearsal/backup needed |
| Full `.amsdb` snapshot | SQLite export/verify/clean-replace or append import | Target schema retained; users replaced by default; append is PK-based |
| Raw/full legacy import UI | Compatibility paths in Import/Export and registered job services | Different checks/reporting/permission gates; do not equate all with snapshot engine guarantees |
| Spreadsheet preview/import/export | Domain/master data with pandas/openpyxl support | Optional dependencies and per-route transaction handling |
| Controlled legacy templates | Upload/validate/dry-run/error/duplicate mapping | Only CLIENTS/SUPPLIERS/MATERIALS/ACCOUNTS adapters enabled; transaction templates do not post |
| Data Lab | Restricted dynamic review/correction/export | Broad table access is powerful and requires explicit change controls |
| Manifest restore | Database + configured uploads directory recovery | Different input and safety workflow from row import |

## 2. Numbered migration catalog

| Migration | Purpose / concern |
|---|---|
| 0001 | Restore Entry auto-bill uniqueness if compatible |
| 0002 | Remove that uniqueness to permit valid multi-line receiving entries |
| 0003 | GRN landed-cost and payment structures |
| 0004–0005 | Supplier charge-billing and per-expense flags |
| 0006 | Daily reconciliation paired counter postings |
| 0007–0009 | General/reference/booking receipt terms |
| 0010 | Company-address default update (business text; not reproduced here) |
| 0011 | Client ledger QR token state |
| 0012 | Public origin setting |
| 0013 | Missing performance/reference indexes |
| 0014 | Stock adjustments / Lost Ledger |
| 0015 | Two-way loan principal |
| 0016 | Permanent sale entry sequence |
| 0017 | Structured activity logging |
| 0018 | Bagged-to-open-cement conversion |

Applied filenames live in `migration_history`; numeric maximum updates schema version. ORM create/add-column/backfill helpers are additional to this list. The optional `v44/SCHEMA_v4_4.sql` bundle is absent; fresh ordinary boot was validated through ORM fallback and all 18 migrations.

Migration execution can partially apply before a failure and uses idempotent replay for already-present objects. Do not erase history/alter deployed migration contents to force rerun; preserve failed state and use a reviewed forward migration/recovery.

## 3. Snapshot engine contract

Source: `full_db_sync/README.md`, `engine.py`, `cli.py`.

**Export:** creates an online consistent SQLite copy, snapshot metadata and verification report; clears `user.password_plain` in the copy only and fails export if required redaction cannot be completed. Password hashes and other sensitive columns remain. The snapshot is sealed into DELETE journal/single-file form with no required sidecars; source remains unchanged.

**Import:** validates source/schema compatibility; creates a target backup by default; imports supported columns/defaults with original PKs; preserves target schema/migration state; performs integrity, FK and parity checks. Populated unsupported source-only gaps are not permission for silent omission. Some target-only tables may remain empty and recognized missing legacy target fields are filled explicitly. Review the report, not only a PASS headline.

**Users:** clean replace includes users by default. Keep-users behavior is an explicit option and not a generic semantic merge; plan post-import credentials/session invalidation and access review.

**Append:** existing PKs are skipped, not matched by real-world identity. Two records with the same ID may be different people; two IDs may describe the same person. Approve mapping or use a controlled adapter instead of assuming append reconciles them.

**Indexes:** compatibility loading may relax named unique indexes, then recreate where possible. Retain/report relaxed/recreated/lost/blocked indexes; unexplained lost constraints require resolution before go-live.

**Source approval:** CLI plain `.db` import expects a `RESULT: PASS` sidecar unless bypass explicitly chosen; `.amsdb` is exempt. Admin upload uses different validation and `require_sidecar=False`. Sidecar existence is provenance, not a guarantee that source business facts are correct.

## 4. Safe inspection commands

These run the stdlib engine, not the Flask factory. Use explicit verified copies and a protected report directory; do not paste sensitive command output publicly.

```bash
# Help does not mutate a database:
.venv/bin/python -m full_db_sync --help
# Metadata-bearing snapshot verification (copy path is an example):
.venv/bin/python -m full_db_sync verify --db /approved/staging/source.amsdb --verbose
# Ordinary DB verification requires the explicit no-metadata option:
.venv/bin/python -m full_db_sync verify --db /approved/staging/source.db --no-expect-meta
```

Export/backup commands create sensitive files even though they do not replace source rows. `clean` and `import` are destructive to the target and require `--confirm`. This document deliberately does not provide an unattended production wipe command. Inspect actual `--help`, approved change plan and engine report options before controlled execution. Never use `--no-backup` or sidecar bypass casually.

## 5. Migration project stages and checklist

1. **Discover:** inventory source SHA/format/schema/counts/units/identities/duplicates/date and money semantics. Preserve original and sidecars, immutable/read-only inspection where appropriate.
2. **Map:** record old→new identities/codes, account hierarchy and opening policy; identify unsupported populated tables/fields and missing constraints. Assign finance/data owners to decisions.
3. **Prepare:** independent target backup + files/key/config, empty staged target of approved build, nonproduction mail/origin, sufficient space/time and frozen staged writers.
4. **Rehearse:** validate/dry-run; execute once on a copy; retain per-table insert/delete/skip/default/sequence/index reports and all errors. Do not hide skipped rows as success.
5. **Reconcile:** technical integrity/FKs/counts plus independent accounts, source documents, bookings/advances, stock/allocations/returns, supplier/driver/loan and P&L checks.
6. **Restart/access:** clean boot applies only intended migrations; sign in with intended imported/retained accounts; review flags/active status and key/public-link implications.
7. **Approve cutover:** freeze live writers/schedulers, record final source and recovery point, confirm rollback/loss/re-entry plan and finance approval.
8. **Execute/monitor:** named operator, one import job, actual upload/status report and server completion. Browser timeout is not proof of failure; inspect job/report before retrying.
9. **Accept:** finance + operations sign-off; independent backup of accepted result; resume writes, training/support and retention of restricted evidence.

An older documented rehearsal imported 1,066 business rows across 81 shared tables and passed backup/check/restart in its context. This is **historical evidence**, not a new production migration or proof that all three current snapshots are compatible with every route.

## 6. Historical snapshot inspection in this task

| Snapshot date (filename) | Bytes | Tables | Total rows including metadata | Technical observation |
|---|---:|---:|---:|---|
| 2026-11-16 | 2,158,592 | 84 | 1,088 | quick check ok; FK violations 0 |
| 2026-11-21 | 4,182,016 | 87 | 5,570 | quick check ok; FK violations 0 |
| 2026-12-02 | 5,976,064 | 97 | 9,094 | quick check ok; FK violations 0 |

All were read-only/immutable, DELETE journal, and SHA-256 unchanged after scan. See [snapshot metadata](appendices/historical-snapshots.json). No records, credentials or customer balances are reproduced. Technical checks do not validate historical accounting or upgrade compatibility.

## 7. Data lifecycle and retention (approval required)

| Stage | Required policy/control |
|---|---|
| Create/update | Named actor, stable identity, date/unit/money validation, domain permission/source/audit |
| Use/share | Least privilege; QR links intentionally disclose live data; avoid sensitive free text |
| Correct/void/transfer | Preserve source lineage and linked effects; suspend/void differs from hard delete |
| Archive/backup | Independent validated copy, approved retention, encryption/access and key custody |
| Import/stage | Restricted copies, mapping/evidence, nonproduction routing/recipients and disposal date |
| Purge/retire | Finance/legal/data-owner approval, scope across DB/files/exports/mail/Git history; preserve required audit |

The repository does not establish legally required retention periods or privacy compliance. Current defaults (daily keep 1, manifest keep 3, import artifacts 7 days, activity purge defaults) are implementation settings, not approved record-retention policy. Never invoke a purge solely because a default exists.
