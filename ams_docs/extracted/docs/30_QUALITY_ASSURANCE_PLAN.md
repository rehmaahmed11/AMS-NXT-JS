# 30 · Software quality assurance plan

**Status:** Proposed quality management baseline. Current validation results are in [test strategy](10_TEST_STRATEGY.md).

## 1. Quality objectives

Prioritize preservation of money/stock facts, recoverability, correct access, understandable exceptions and traceable change over raw feature count. A build is not release-ready merely because its configured tests pass or its empty dashboard loads.

## 2. Reviews and evidence

| Review | Trigger | Required evidence / reviewer |
|---|---|---|
| Requirements review | New/change in business behavior | FR/NFR, examples/signs/units/dates, scope; product/finance |
| Design review | New persistence, public surface or cross-domain effect | LLD/data/API/security/ADR impact; technical + relevant owner |
| Code review | Every implementation change | Narrow diff, tests, error/permission/reversal checks; independent developer where available |
| Finance/data review | Money, costing, booking, return, import, delete/repair | Independent arithmetic/invariants and restored-data reconciliation; finance/data owner |
| Operations review | Host/config/backup/migration/worker change | Actual schedule/storage/key/rollback evidence; operations |
| Release readiness | Every deployment | Full result, UAT, open defects, verified backup, rollback and approvals |
| Documentation review | Every material change / periodic baseline | Links/inventories consistent with source; artifact family owner |

## 3. Proposed automated gates

1. Active-source syntax/import checks and safe CLI help smoke. Archived Python-version incompatibilities must not be misclassified as runtime failures.
2. Targeted and complete pytest; explicitly enable jsdom/Node and CSRF-on tests where needed. Record skip reasons.
3. Selected fresh and old-copy startup/migration/snapshot checks; FK/integrity/index and independent arithmetic checks.
4. Financial/stock invariant and negative access/idempotency/concurrency tests.
5. First-party JavaScript syntax and DOM checks; dependency/license review and secret/data leak checks.
6. Documentation link/build/inventory/traceability validation.

These gates are **recommended**; no existing tracked CI workflow was found. A future workflow must avoid production credentials/files, retain sanitized test artifacts and fail on unexpected skips rather than hiding them.

## 4. Quality measures and reporting

| Measure | Definition | Baseline / action |
|---|---|---|
| Functional test outcome | Passed/failed/skipped per exact execution and environment | 250/0/2 full run; two separate DOM passes; retain distinct execution provenance |
| Critical workflow coverage | Approved UAT/automated cases per source→effect→reversal chain | Partial; use traceability gaps, not a fabricated percentage |
| Escaped defects | Release defects by impact/severity/root cause | Not measured; start a defect register |
| Integrity violations | FK, allocation, cash/stock/source/report mismatches | Fresh technical checks clean; business/production baseline unknown |
| Recoverability | Age of independent known-good copy and measured restore/reconciliation duration | Not proven; CLI defect is a blocking operational finding |
| Security quality | Reviewed access/public/secret paths and open risk dispositions | Open high-risk items; no penetration-test claim |
| Documentation currency | Artifacts reviewed against current source/build | Initial 2026-12-08 baseline; regenerate on change |
| Performance | Target-host P50/P95/resource/lock measures | Not benchmarked; targets unapproved |

## 5. Defect and exception policy

Classify by business impact, not only technical error. Lost/duplicated money or stock, unauthorized disclosure and unverified recovery are high priority even if only one path is affected. Each issue needs reproduction, affected versions/scope, expected/actual result, invariants, root cause (when known), workaround/risk, owner, verification and closure evidence.

Never close a reproduced finding with “tests green” unless a regression specifically covers it and the risk owner accepts remaining exposure. Exceptions need named authority, reason, compensating controls, expiry and retest condition. No authority or expiry is assigned automatically by this documentation.

## 6. Independence and data handling

Use independent read-only SQL checks where feasible to avoid verifying a projection with the same buggy formula. Keep production data out of public test artifacts. Staged copies remain restricted. QA must not run reset/volume/repair harnesses on live hosting. Preserve historical artifacts as historical; do not count them as newly executed proof.

## 7. Release quality decision

Green: relevant gates/UAT/recovery pass with no unaccepted high-impact findings. Conditional: explicit exception with tested workaround and accountable approval. Red: unknown data state, broken backup/recovery, unreviewed finance migration, confidentiality breach or unresolved critical invariant failure. Current documentation provides evidence for review; it does not issue a production “green” decision.
