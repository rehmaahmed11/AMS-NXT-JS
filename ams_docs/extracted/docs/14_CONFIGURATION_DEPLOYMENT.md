# 14 · Configuration, installation and deployment runbook

**Status:** As-is configuration reference and proposed controlled rollout procedure. No production deployment was performed.  
**Precondition:** Read [security](09_SECURITY_PRIVACY.md), [DR](16_BACKUP_DISASTER_RECOVERY.md) and open [findings](21_RISK_TECH_DEBT.md).

## 1. Supported shape and environment requirements

Current code is a file-backed SQLite, server-rendered Flask application. Local/LAN and WSGI/shared-host use are evidenced by source and older guidance. Actual supported host, Python minor version, filesystem, browser/printer and uptime objectives still need owner approval. This scan validated Python 3.11.2 locally; it did not validate PythonAnywhere, a public proxy, SMTP or a live database.

Use separate developer, staging and production paths, users, keys, databases and mail recipients. A conventional WSGI server can load `wsgi:application`; the repository does not supply a production process manager or a Gunicorn dependency. Do not invent a `gunicorn` deployment as if it were included. `main.py`'s built-in Flask server is for controlled local/development use.

## 2. Installation procedure

1. Record the approved application SHA and dependency profile. Verify available disk, writable runtime parent and approved backup destination.
2. Create a virtual environment; install core or explicitly selected full/PDF/data dependencies. See [developer setup](13_DEVELOPMENT_STANDARDS.md). Native PDF/font libraries are host-specific and must be rehearsed.
3. Configure an **absolute** runtime DB path and stable secret using the host's secure environment. Never replace an existing runtime folder with the source bundle's `instance/` or delete it during an upgrade.
4. Confirm that an expected existing DB actually exists and has plausible size/tables before starting the app. Current factory can create a fresh DB if it is absent; `ALLOW_EMPTY_DB` is not a reliable production fail-closed safety control.
5. Install trusted public origin, cookie/HTTPS and directory configuration. Do not rely on source WSGI's environment-specific fallback URL.
6. Start a staging copy first. Startup applies schema/bootstrap/backfills/migrations; it is not a read-only smoke test.
7. Inspect boot logs/config, `AMS_BOOTSTRAP_ERROR`, actual schema/migration state, database path and journal mode before testing transactions.
8. Complete staged smoke/UAT and recovery readiness before the approved production maintenance window.

For local preview only, with synthetic data and workers explicitly disabled: `.venv/bin/python main.py` (`PORT` default 5000, bind 0.0.0.0). Keep `AMS_DEBUG` off on any untrusted interface. Browser-facing service URLs must be reachable from that browser, not sandbox-local loopback addresses.

## 3. Critical configuration matrix

Environment names and extraction locations: [environment-variables.csv](appendices/environment-variables.csv). Expressions there are source defaults, **not deployed values**, and do not include arbitrary host-environment contents.

| Setting | Observed default/behavior | Deployment decision / caution |
|---|---|---|
| `APP_DB_PATH` | Factory defaults to `instance/ahmed_cement_v44_fresh.db` | Absolute path; v44 rejects two retired basenames by redirecting to the default; verify effective URI |
| `AMS_SCHEMA_VERSION` | `v44` | Not migration number or product version; changing string is not an upgrade plan |
| `SECRET_KEY` | Environment, else persistent `instance/secret_key`, else generated | Stable secret with restricted independent recovery; affects sessions and printed QR capabilities |
| `DEFAULT_ADMIN_USER`, `DEFAULT_ADMIN_PASSWORD` | Bootstrap uses environment with unsafe source fallback | Supply securely for approved new installs; rotate/review users; never document actual defaults |
| `SQLITE_JOURNAL_MODE` | Resolver chooses WAL/DELETE based on explicit setting/host/path | **Existing-file mode not enforced (AUD-002)**; verify actual PRAGMA offline/staged; network storage may not support WAL |
| `AMS_ENABLE_BACKGROUND_WORKERS` | Factory off unless explicit truthy; `main.py` sets default 1 | Explicit 0 for dev/inspection; `wsgi.py` removes it; never depend on web traffic for backups |
| `BACKUP_EMBEDDED_SCHEDULER` | 0, also forced off by WSGI | Separate process preferred; CLI broken until AUD-001 fixed |
| `AMS_DAILY_BACKUP_SCHEDULER` | 1, still worker-gated | Does not by itself prove a scheduled job exists or settings are enabled |
| `AUTO_RECONCILE_ENABLED`, `AUTO_RECONCILE_FIX` | 1 in legacy service gates | Background writer risk when enabled; do not turn on automatically to “heal” a mismatch |
| `PUBLIC_BASE_URL` | Factory env/settings/request resolution; WSGI has host-specific fallback | Explicit trusted external HTTPS origin; validate QR from recipient device and trusted proxy handling |
| `AMS_HTTPS` | Off unless exactly 1 | Enables secure-cookie preference; verify actual TLS/proxy scheme |
| `SESSION_COOKIE_SECURE` | Overrides HTTPS-derived secure flag | True only when HTTPS works for the client; HTTP yard PCs otherwise lose secure cookies |
| `SESSION_COOKIE_SAMESITE` | None when secure, Lax when insecure; insecure None forced Lax | Seven-day sessions; prefer the strictest policy that supports the approved workflow |
| `ALLOW_OPEN_CORS`, `AMS_ALLOW_IFRAME` | Off | Keep off unless explicitly reviewed; weakens framing/CORS boundary |
| `MAX_UPLOAD_MB` | 64 | Memory/proxy/time budget review before raising |
| `DB_POOL_RECYCLE_SECONDS` | 1800; pool timeout 30 s; SQLite busy timeout 15 s | Not performance/availability guarantees |
| `MIGRATIONS_DIR` | `app/migrations` | Only approved immutable numbered files; record migration checksums |
| `MIGRATIONS_ALLOW_DESTRUCTIVE` | Off | Do not bypass destructive-DDL review; backup and rehearsal mandatory |
| `UPLOAD_DIR` | `static/uploads` | Manifest backup uses configured location; photo writer has hardcoded path (AUD-006) |
| `BACKUP_DIR` | Project `backups/db`, outside `instance/` | Same host is not an independent disaster copy; protect against web serving |
| `MAINTENANCE_TEMP_DIR` | `instance/storage/temp` | Stage/free-space and permissions; no blanket deletion |
| `IMPORT_ARTIFACT_RETENTION_SECONDS` | 604800 (7 days) | Sensitive uploads/reports; verify cleanup and owner retention |
| `AMS_CSRF_ALWAYS` (**application config only**) | Truthy test-config value forces CSRF even in TESTING | Not read from an environment variable by the factory; set in `create_app({...})` for meaningful negative tests |

Other switches (busy budgets, font cache, log rotation, wipe guard, health thresholds, feature flags) belong in the generated CSV and source. Some are test/legacy/CGI inputs rather than production tunables; do not enable them simply because they are inventoried.

## 4. Storage and permissions

| Location | Contents | Protection / upgrade handling |
|---|---|---|
| Runtime DB + active SQLite sidecars | Authoritative data | Restrict service account access; preserve main + WAL/SHM/journal together during incident handling; do not copy main file alone while live |
| `instance/secret_key` or secret provider | Signing/session key | Restricted secret custody; not included in normal DB/upload manifest |
| Configured uploads and actual photo path | Permanent images | Verify path alignment and backup; some static paths are public |
| `instance/logs`, error/request/server files | Technical and audit/presence context | Restricted support access, retention and redaction |
| Import/temp/cache directories | Sensitive transient files and caches | Owned cleanup only after activity/liveness checks |
| Backup directory and independent store | DB/manifest/encrypted copies | Restricted, verified age/checksum/restore, distinct failure domain |

Never solve permissions by world-writable mode. Verify the WSGI service account, not only the interactive shell user, can access required parent directories.

## 5. Upgrade / deployment checklist

**Before:** approval and change record; agreed writer freeze; fresh independently validated backup including actual uploads + key/config; same-version recovery test; staged source→new migration/UAT; documented rollback boundary. Capture current SHA, requirements, effective DB path/size/hash, journal mode, migrations, source record/account/stock baselines and public-link sample checks (without storing tokens in tickets).

**During:** stop all writers/schedulers; deploy source without overwriting instance/uploads/backups; install approved dependencies; start one controlled app process; monitor bootstrap and migration output; verify runtime DB identity and nonempty expected data. Migration failures mean STOP — do not rerun random repair tools.

**After:** sign in as admin and limited user; verify CSRF and permissions; open representative pages, perform only approved synthetic/reversible checks, compare finance/stock controls; test print/public origin; check error logs; resume writes and external schedule only after go decision. Record exact results and exceptions.

## 6. Rollback

Code-only rollback is safe only if schema/data and new writes are backward-compatible. If not, preserve the failed state, stop writers and use the approved [recovery procedure](16_BACKUP_DISASTER_RECOVERY.md) with finance authorization for any data loss/re-entry. Do not downgrade by editing `migration_history` or replacing a live DB file under pooled connections.

## 7. Release blockers in this baseline

Maintenance CLI cannot run; configured journal can disagree with the file; WSGI startup can disclose traceback; unsafe initial credential fallback and environment-specific public origin remain. This runbook does not approve production readiness or quietly fix those behaviors.
