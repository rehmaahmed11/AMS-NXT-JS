# 09 · Security design, threat model and privacy controls

**Status:** Source-grounded review and limited isolated checks, **not a penetration test or compliance attestation**.  
**Related:** [findings](21_RISK_TECH_DEBT.md), [deployment](14_CONFIGURATION_DEPLOYMENT.md), [public interfaces](07_API_AND_INTERFACE_SPEC.md).

## 1. Assets and trust boundaries

Protect customer/supplier/driver identities and balances; purchase/sale/pricing data; account details; user password hashes/legacy residue; session/QR signing key; public-ledger bearer links; configured OAuth fields/SMTP credentials; backup/import/export files; audit/activity logs and private follow-up notes.

Boundaries: unauthenticated internet/LAN visitor; authenticated staff with limited permissions; administrator; public QR holder; host/proxy; filesystem/backup/mail recipients; legacy uploaded workbook/database. A database snapshot is not “safe” because its extension is custom or `password_plain` has been cleared.

## 2. Existing control architecture

| Control | Observed implementation | Qualification |
|---|---|---|
| Login/password | Werkzeug hashes; successful plaintext-legacy login upgrades/clears residue | Source-code default admin fallback remains; no MFA demonstrated |
| Account suspension | `User.is_active` and `permissions.load_user` reject inactive persisted sessions | Validated only within relevant source/tests, not real deployment |
| Session policy | HTTPOnly; seven-day permanent/remember settings; secure/SameSite configured via environment; basic Flask-Login protection | Login always calls `remember=True` despite reading the checkbox; shared PCs need explicit logout/session policy |
| Login throttle | In-process `(IP, username)` window: 5 failures / 15 minutes → 15-minute lock | Restarts clear it; trusted proxy IP handling is required; no distributed protection |
| CSRF | Session token on POST/PUT/PATCH/DELETE, including login | Test-mode bypass unless explicitly overridden; isolated CSRF-on login rejection validated |
| Authorization | `can_*` map, selected blueprint fallbacks, local role/policy checks | Unmapped routes fall through central gate; audit each local guard |
| Read-only | Blocks normal mutating HTTP methods for non-admin read-only users | Does not make GET handlers zero-write; ordinary theme self-service exceptions |
| Headers | nosniff, referrer policy, conditional HSTS, same-origin framing by default | `ALLOW_OPEN_CORS` / `AMS_ALLOW_IFRAME` weaken policy; broad legacy inline scripts limit CSP |
| Financial integrity | FK enforcement, source keys, idempotency/revision/period rules in selected services | Not uniform across all legacy handlers |
| Input/upload checks | Secure filenames and raster signatures/size for photos; bounded request size; snapshot validation | Images are not deeply decoded/sanitized; uploaded photos may be publicly served |
| Error handling | Rollback, reference-bearing sanitized app errors and technical logs | Outer WSGI bootstrap fallback can expose full traceback |
| Auditing | Accounting diffs, activity capture, login/view/presence/request logs | Best-effort/coverage-limited parts; no immutable off-host audit sink |
| Backup protection | Optional encrypted email attachment with AMSENC1; environment-held SMTP/encryption secrets | Local backup/download remains plain SQLite; optional dependency/passphrase must be configured and tested |

## 3. Effective role/access matrix

| Surface | Admin | Ordinary user | Read-only user | Public recipient |
|---|---|---|---|---|
| Trading/report modules | Broad central access; local rules still apply | Corresponding flags + local guards | Permitted views; normal mutations blocked | No |
| Account masters | Local admin/root rules | Generally denied despite Accounts access | Denied mutations | No |
| Import/Export blueprint | `role == 'admin'` guard | Denied | Denied | No |
| Factory import-job routes | Central import permission; inspect local route | Policy differs from blueprint | Normal mutations blocked | Login required |
| Logs/settings | Admin or explicit settings access where allowed | Flag/local guard dependent | Permitted viewing can be sensitive | No |
| Tasker board/stages | Yes; administrative actions | Board and forward stages | Board; POST blocked | No |
| Payment Promises | Create/reset/delete/complete | Board/search/complete | Board/search, not complete | No |
| Private Client Follow Up | Only if allowlisted name; no universal admin bypass | Actual predicate accepts allowlisted authenticated name without checking role | Allowlisted views; POST blocked | No |
| Public bill/client QR | Valid capability needed for public path | Same | Same | Valid capability only |
| Root recovery/tenant screens | Disabled via `require_root()` | Disabled | Disabled | Disabled |

Do not equate menu hiding with permission enforcement. Record policy decisions for reminder-board financial-balance lookups and username-based private access.

## 4. Threat model and required response

| Threat | Existing mitigation | Residual risk / required work |
|---|---|---|
| Credential guessing or shared account misuse | Hashes, throttle, active status, login/session history | Remove known fallback credentials; use named accounts; trusted proxy/rate limits; consider MFA |
| Unauthorized data access / IDOR | Login/permission/local guards | Negative tests across all ID-bearing endpoints/aliases; current scan is not an exhaustive authorization proof |
| CSRF / unsafe GET mutation | Mutation token gate | Inventory/restrict GET-side alarm cleanup/QR generation; no absolute read-only guarantee |
| Session theft/shared yard PC | HTTPOnly and configurable Secure/SameSite | HTTPS, logout procedure, browser custody; automatic remember behavior needs approval |
| Public ledger disclosure | High-entropy token hash lookup, eligibility, revoke, no-store/no-referrer/robots/CSP | Anyone holding link can read live ledger; links can escape through screenshots/proxy logs; no expiry guarantee |
| Forged public bill link | HMAC-signed type/ID/reference, source validation | Key custody/rotation, public enumeration/rate-limit assessment and signature-policy review |
| SQL injection / unsafe uploaded data | ORM binding and typed lookups, validation | Audit dynamic SQL/import identifier handling; no SAST/DAST assurance was performed |
| Stored/script injection | Jinja escaping and some escaped-name tests | Review `Markup`, inline JSON and legacy render/string paths; report CSV formula injection is unassessed |
| Data loss/corruption/duplicate posting | Transactions, backups, FKs, source/idempotency keys | CLI blocker, DB recreation behavior, retry/file side effects and restore rehearsal |
| Resource exhaustion | 64 MiB cap, bounded logs/retries | ZIP/XLSX expansion, expensive P&L, imports/polling and host capacity need bounded-load testing |
| Secret or personal-data exfiltration | Partial log/export redaction, environment SMTP secret | WSGI traceback; committed snapshots/audit logs/ZIP; publicly served photos; sensitive settings fields |
| Audit tampering or accidental purge | Structured events and retained snapshots | Database administrator can modify evidence; retention/purge/independent preservation policy not approved |

## 5. Public QR security design

Bill links encode type/id/reference with a compact HMAC-derived signature. Client ledger QR derives a reproducible secret-keyed bearer token from saved salt and stores its hash. Staff lifecycle forms additionally bind a timed signed nonce to session, user, client and current QR state.

Public client response sets private/no-store, no-referrer, nosniff, noindex/nofollow/noarchive, DENY framing and restrictive CSP. Default hooks preserve a view's policy, but explicit open-iframe/CORS overrides can overwrite it; keep these flags off in production. Request logging masks `/c/...` tokens in the application path; verify reverse-proxy and hosting logs independently. Other capability URL forms require their own logging review.

Key loss/rotation breaks re-derivation/signatures and can invalidate printed links. Back up the stable key securely; do not rotate casually during a database restore. If compromise is suspected, a deliberate revoke/rotation/reprint incident plan takes priority over preserving links.

## 6. Sensitive storage and data minimization

| Data | Classification / custody | Retention approval needed |
|---|---|---|
| Trading/account/party records | Confidential commercial and personal information; finance/data owner | Legal/business record period — unspecified |
| Password hashes, tokens, keys, recovery material | Restricted secret/authentication data | Minimize legacy residue; key lifecycle and recovery custody |
| Database/manifest backups and imports | Restricted complete data copies | Independent retention + secure disposal + restore tests |
| Activity/presence/IP/user agent | Internal personal/behavioral data | Purpose, staff notice, access and retention |
| Private follow-up notes | Restricted sales/prospect notes | Minimize free text; approve access and erasure |
| Photos/receipts | Confidential unless intentionally published | Verify actual static serving and backup coverage |

Never reproduce business rows, keys, password values or real QR URLs in documentation/tickets. This scan publishes hashes, schemas, source locations, counts and synthetic test descriptions only. Historical snapshot files were not modified.

## 7. Backup encryption boundary

`backup_crypto.prepare_attachment()` is called by daily backup before SMTP attachment delivery. When enabled, a missing package/passphrase refuses cleartext email; it does not prevent a local plain backup being created. Container: `AMSENC1` + random salt + Fernet token; PBKDF2-HMAC-SHA256 derives the key (200,000 iterations in current code). Treat this as observed implementation, not an independent cryptographic certification.

The admin **download** endpoint serves the local `.db` directly; optional encrypted attachment settings do not encrypt that download or all snapshot/manifest exports. Use host/storage/access controls and test decryption with separate key custody.

## 8. Prioritized hardening gates

Before untrusted exposure: address/waive AUD-001–005 with accountable owners; verify TLS/cookie/proxy trust; remove initial shared credentials; review sensitive repo artifacts; confirm effective route access and public-link policy. Before financial release: test negative permissions/read-only, CSRF-on, closed periods, duplicate/stale posts, backup failure and restoration. Before data sharing: verify recipient need, redaction, storage/encryption and revocation procedure.

No new vulnerabilities were exploited against a live service. Findings distinguish reproducible isolated failures, source-observed risks and untested assurance gaps in the [risk register](21_RISK_TECH_DEBT.md).
