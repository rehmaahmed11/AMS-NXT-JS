# 21 · Findings, risk register and technical debt

**Status:** Findings as of 2026-12-08, application baseline `812919194a1c8a521750973399089c5742cf2076`. **No runtime fixes were made.**  
Priority/severity below are analyst recommendations, not approved business ratings. Owners/dates remain unassigned. Evidence labels follow [document control](00_DOCUMENT_CONTROL.md).

## 1. Prioritized register

| ID | Priority / evidence | Finding and impact | Recommended action / closure evidence |
|---|---|---|---|
| AUD-001 | P0 / **Validated defect** | `tools/maintenance.py` references `os.environ` while constructing parser but never imports `os`. Even `--help` exits 1. Scheduled backup/status/verify/restore/purge/recon commands cannot run through it. | Separate minimal reviewed fix; help/subcommand tests and staged create/verify/restore/failure/schedule checks. Confirm actual artifact, not only cron configuration. |
| AUD-002 | P0 for incompatible filesystem / **Validated drift** | Factory requests journal mode only when creating a missing/empty DB. Rebooting an existing WAL file with `SQLITE_JOURNAL_MODE=DELETE` leaves it WAL while config says DELETE. On unsuitable network storage this can cause persistent I/O/open failures. | Compare actual PRAGMA with intended mode; design safe fail/alert/enforcement under offline control, backup and no open pools. Regress existing-file change, not just new DB. |
| AUD-003 | P0 before untrusted exposure / **Observed** | `wsgi.py` startup exception fallback returns raw traceback to browser, outside sanitized error handling. Internal paths/context can leak. Not triggered on a live server here. | Generic public 500 + restricted correlation/log, failure-mode test; verify no trace in public response. |
| AUD-004 | P0 for deployment / **Observed** | Bootstrap has source-level initial admin credential fallback; legacy plaintext password compatibility remains. No actual credential values are reproduced here. | Require secure initial provisioning/fail closed for unsafe production state, named accounts and residue review; test blank-install + existing-user behavior. |
| AUD-005 | P1 / **Observed risk** | Missing/wrong runtime DB is auto-created; retired filenames redirect to the v44 default. A successful fresh boot can mask wrong-path data loss. `ALLOW_EMPTY_DB` is not a reliable fail-closed guarantee. | Explicit new-install vs expected-existing policy, effective path/identity alert, post-deploy nonempty controls; test unavailable mount/wrong basename. |
| AUD-006 | P1 / **Observed** | Photo saver writes `static/uploads`; manifest backup reads configured `UPLOAD_DIR`. Nondefault config can omit real uploads. Daily backup is DB-only despite stored `include_uploads`. | Align writer/storage scope or document/test separate recovery; staged photo + DB/files/key restore; UI accurately labels scope. |
| AUD-007 | P1 / **Observed exposure** | Historical `.amsdb` snapshots, old app ZIP and audit artifacts are tracked. Snapshots can contain confidential records/auth hashes. Export redaction is not anonymization. | Owner-led sensitivity/access/history/distribution review, retention and credential exposure response as needed; do not publish artifacts with docs. |
| AUD-008 | P1 / **Validated predicate + observed gate** | Private follow-up access depends on mutable normalized username, not stable user ID/admin role. An allowlisted authenticated `role='user'` passes pure predicate. This is not an exploit or proof provisioning is unrestricted. | Approve intended policy; use configured immutable identity/role if required; negative/rename/reuse tests. Do not claim admin-only today. |
| AUD-009 | P1 / **Observed + untested assurance gap** | Central permissions do not map every endpoint; local guards vary. Reminder balance pickers and dynamic import jobs have broader/different gates than the main Import/Export blueprint. GET alarm/cleanup/QR paths can write despite read-only verb gate. | Endpoint-level effective authorization matrix + negative tests; decide helper data visibility and GET mutations; no blanket vulnerability claim from missing map alone. |
| AUD-010 | P1 / **Observed + deployment gap** | Stable secret and trusted external origin are essential for QR/session continuity. WSGI has environment-specific fallback origin; proxy header trust and host logging need review. | Explicit trusted origin/proxy config, restricted key recovery, revoke/rotate/reprint procedure and recipient-device/log tests. |
| AUD-011 | P1 / **Unverified operational assurance** | No full DB+actual uploads+key recovery, SMTP delivery/decryption, host filesystem or production schedule was demonstrated. Local backup plaintext/default short retention are insufficient disaster assurances. | Fix CLI; independent copies/custody; measured staged recovery with finance controls and approved retention/RPO/RTO. |
| AUD-012 | P1–P2 / **Observed architecture debt** | Legacy name/text source joins coexist with codes/FKs; floats coexist with minor-unit authorities. Rename/rebuild/import can misattribute or double count if formulas bypass shared services. | Incremental stable identity/money migration with characterization, lineage and reconciliation; no bulk rewrite without evidence. |
| AUD-013 | P2 / **Observed** | Wildcard package wiring, compatibility aliases, large views/services and split-module globals raise import-order and change-impact complexity. | Explicit imports/services gradually; app-factory and route-map characterization; retain supported aliases deliberately. |
| AUD-014 | P1–P2 / **Observed + test gap** | Test suite is green across distinct runs but has uneven financial, operational, browser, security and fault-path coverage. CLI failure escaped it. No tracked CI configuration was found. | Add critical smoke/failure/finance chain/restore/access tests, reproducible optional Node checks and CI gates; do not use test count as completeness. |
| AUD-015 | P2 / **Observed + unmeasured** | SQLite write serialization, process-local caches/throttle/import markers and dynamic polling limit general multiworker/scale assumptions. | Target-host workload metrics, explicit topology and safe queue/DB evolution only after measurement. |
| AUD-016 | P2 / **Observed** | ORM bootstrap/backfills plus SQL script replay can write/partially apply on startup; no general downgrade framework. | Immutable migration files, staged old-copy/restart/failure tests, backup and forward-fix policy; make boot failures visible safely. |
| AUD-017 | P2 / **Observed docs drift** | Historical docs reference absent tools/tenant paths or older counts/environments and conflicting journal/financial descriptions. ZIP release packaging is not current checkout provenance. | Use this source/evidence baseline; repair/remove stale commands in separate scoped changes; refresh docs on release. |
| AUD-018 | P2 / **Open validation** | Real-browser accessibility, print/Urdu/QR/audio and host-native dependency behavior were not accepted; blocking sirens have usability/accessibility implications. | Device/keyboard/visual/physical-print acceptance and non-audio operational fallback. |
| AUD-019 | P2 / **Observed + policy gap** | Logs/presence/notes/public photos and snapshots contain personal/commercial context; retention is default-driven, not approved policy. Audit capture is not immutable or universal. | Data minimization, access/retention/public-path review, restricted off-host evidence if required; no compliance claim. |
| AUD-020 | P1 / **Observed** | `tools/restore_drill.py` prints FK violations but returns success based only on integrity result. Operators could mistake exit 0/PASS for FK-clean recovery. This path was source-reviewed, not run with an encrypted corrupt fixture here. | Fail on any FK violation, test wrong key/corruption/FK and business controls; do not treat the helper as complete DR evidence today. |

## 2. Reproducible evidence (isolated only)

### AUD-001

Command executed: `.venv/bin/python tools/maintenance.py --help` → exit 1, final error `NameError: name 'os' is not defined`. Failure occurs during parser construction before app creation. Do not run destructive subcommands to reproduce; help is sufficient. Source: `tools/maintenance.py`, around line 59.

### AUD-002

Create disposable DB with WAL through non-TESTING factory, dispose engine, set environment DELETE, create second app against the same file. Result: config `DELETE`, actual `PRAGMA journal_mode` = `wal`, comparison false. Source: `app/services/instance_files.py::ensure_instance_runtime`, factory journal resolver. This does not prove every host has an outage, only that requested mode does not convert an existing file.

### AUD-008

Call the pure `is_followup_user` predicate with a synthetic authenticated object, an existing allowlisted normalized username and `role='user'`. It returns true. No real user was created/changed. Source: `app/services/followup_access.py` and private board guards.

Structured results are in [validation-probes.json](appendices/validation-probes.json); safe reproducer is `tools/documentation_validate.py`.

## 3. Historical issues — do not relabel as current defects

Older audit files include withdrawn/fixed financial claims and different case counts/environments. Prior release/audit assertions were read as historical evidence and were not all replayed. An archive's two Python 3.11 AST failures are syntax compatibility in archived scripts, not live runtime parse failures. Three retained snapshots passed read-only technical checks; that does not certify their arithmetic or all migration paths.

## 4. Risk handling and approval

Assign a real owner, likelihood/impact, affected deployment, decision, compensating control, due/review date and closure evidence for every accepted item. P0 means urgent evaluation/remediation for the relevant context; it does not authorize an unreviewed production change. Use [risk acceptance](templates/RISK_ACCEPTANCE.md). No risk has been accepted or issue closed by this documentation task.

## 5. Suggested remediation sequence

1. Restore operational command safety; prove independent backup and recovery.
2. Verify effective DB path/journal; harden startup disclosure and initial provisioning.
3. Align uploads scope and protect sensitive repository/runtime artifacts/key/public sharing.
4. Approve effective identity/access/GET-side-effect policy and test negative paths.
5. Expand source→posting→report/reversal and migration/restore failure coverage/CI.
6. Incrementally reduce stable-identity/money/import coupling and measure host capacity.

Implementation is deliberately separate from the user's documentation-only request; this set records actions needed without silently changing runtime behavior.
