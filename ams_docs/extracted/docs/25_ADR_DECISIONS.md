# 25 · Architecture decision records

**Status:** Retrospective rationale for observed implementation, plus proposed future decisions. No original author intent or approval is invented. “Observed” does not mean endorsed.

## ADR-001 · Retain the server-rendered modular monolith (Observed)

**Context/evidence:** Flask/Jinja routes, plain JS, SQLAlchemy, `app/blueprints`, dynamic `blueprints` and shared domain services.

**Current decision:** deploy one application codebase with HTML/forms/JSON/download endpoints, not separate API/frontend services.

**Consequences:** straightforward same-origin sessions/local assets and low operational overhead; large legacy views, implicit imports and shared DB coupling increase regression risk. Prefer service extraction within this boundary before distributed architecture.

**Review trigger:** measured scale/isolation or team needs justify additional operational complexity.

## ADR-002 · SQLite file-backed persistence and portable snapshots (Observed)

**Context/evidence:** factory URI, PRAGMAs, direct sqlite migration/backup engine and `.amsdb` format.

**Current decision:** local file authority, online-copy backup/export and schema-preserving row import.

**Consequences:** easy single-store portability and low infrastructure; one-writer serialization, filesystem/journal sensitivity and SQLite-specific migrations/imports. Environment journal choice does not enforce an existing file (AUD-002).

**Alternatives:** client/server DB requires redesigned migration/snapshot/locking contracts, not just a URI switch. Benchmark and rehearse before selection.

## ADR-003 · Source events and linked projections, not additive copies (Observed)

**Context/evidence:** `accounting.py`, `financial_ledgers.py`, `entries_register.py`, `profit_loss.py`.

**Current decision:** commercial source, subledger obligation, actual account leg and report projection are classified separately; shared authorities determine inclusion.

**Consequences:** supports traceable corrections and canonical totals, but all new consumers must reuse authorities and source references. Generic union/sum/rebuild shortcuts can duplicate debt/money or mutate reports.

## ADR-004 · Preserve historical compatibility while introducing stronger identity/money (Observed)

**Context/evidence:** name/code/FK coexistence; minor-unit columns with Float mirrors; legacy endpoint aliases and `pkg_wire`.

**Current decision:** additive compatibility rather than one destructive rewrite.

**Consequences:** allows old snapshots/data/UI links to keep working but leaves ambiguous text, mixed authority, import-order and mutation complexity. Characterization and staged migration needed before cleanup.

## ADR-005 · Landed cost and supplier billing are independent (Observed)

**Context/evidence:** `grn_costing.py`, `GRNCharge`, migrations 0003–0005, P&L.

**Current decision:** INVENTORY charges allocate to FIFO lot cost; EXPENSE charges recognized separately at receipt; per-charge billing chooses who is owed, not cost capitalization. GRN creation does not pay.

**Consequences:** correct separation of inventory, third-party/supplier obligations and cash; every payment/report must use the shared costing/breakdown helpers. Finance owner must approve the recognition policy explicitly.

## ADR-006 · Isolate delivery/promise/private-note trackers (Observed)

**Context/evidence:** dedicated table prefixes and no cross-domain writes in Tasker/Promises/Follow Up service flows; isolation tests.

**Current decision:** task completion and reminders do not post business transactions; Tasker handoff only prefills Sale.

**Consequences:** avoids accidental sale/payment but requires user training; name snapshots/hints can drift and opening a sale is not proof of saving. Read-only balance lookup policy and private username gate remain open.

## ADR-007 · Run scheduled work outside WSGI (Observed)

**Context/evidence:** `wsgi.py` clears workers/forces embedded off; factory gates; main default differs.

**Current decision:** explicit scheduler/maintenance process rather than request-driven background reconciliation/backups in hosted web workers.

**Consequences:** reduces web write-lock competition but requires a real verified schedule. CLI is currently broken (AUD-001), so the architectural intent is not operational proof. Daemon threads cannot cover downtime.

## ADR-008 · Public capabilities instead of customer login (Observed)

**Context/evidence:** signed bill URLs, hashed client token/salt, eligible-client checks and private response headers.

**Current decision:** recipients read selected document/live ledger using possession of a secret link.

**Consequences:** simple recipient access without account management; secret-key/origin continuity, token custody and revoke/reprint are critical. No guarantee against recipient resharing. Review public rate limits/host logs/proxy trust.

## ADR-009 · Strengthen provisioning and startup health boundary (Proposed, unapproved)

Require explicit blank-install authorization/secure initial credentials; refuse or clearly alert on unexpected missing DB; generic public startup error and restricted references; report actual DB path/journal/migrations. Alternatives include external supervisor checks plus documented compensating procedures. Decision requires compatibility/host/new-install review and failure-path tests. No implementation in this task.

## ADR-010 · Establish reproducible CI and recovery gates (Proposed, unapproved)

Pin an approved environment, add CLI/help/backup/restore/access/finance-chain tests, isolate secrets/data and build documentation/traceability in CI. Keep optional DOM/PDF checks explicit rather than silently skipped. Retain sanitized artifacts and validate independent arithmetic. No tracked CI workflow was added by this task.

## ADR-011 · Replace private username matching with approved identity policy (Proposed, unapproved)

Product/security must decide immutable user identity, role requirement, configuration and rename/reuse behavior. Alternatives: current tolerant username match, stable user-ID allowlist, explicit permission or both role + identity. Avoid inventing “admin-only” requirements from a comment when code does not enforce them. No behavior changed.

## ADR-012 · Separate independent recovery custody from email/file success (Proposed, unapproved)

Select approved retention, off-host/immutable access, DB+actual uploads+key/config scope and measured RPO/RTO. Optional attachment encryption is one control, not universal at-rest encryption or a successful restore. Decide lock/failure monitoring and drill ownership. No provider/storage solution was selected or deployed.

## ADR change rule

Assign future ADRs an ID, date, context, options, decision/approver, consequences, evidence and revisit condition. Supersede rather than erase historical decisions. Update design/requirements/tests/ops together. Use [ADR template](templates/ADR.md).
