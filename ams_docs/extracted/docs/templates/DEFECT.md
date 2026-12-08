# Defect record

**Template — evidence required before closure.**

- ID/title; reporter/date/timezone; affected source SHA/environment.
- Severity and business impact (money/stock/confidentiality/recovery/availability).
- Affected FR/NFR/source paths and related finding/incident.
- Preconditions and minimal **synthetic** reproduction.
- Exact steps, expected vs actual, response/error reference and persistence/invariant outcome.
- Reproducibility and affected/not-affected scope; distinguish observation from hypothesis.
- Restricted evidence location; no credentials, real QR URLs or unnecessary personal data.
- Root/contributing cause when established; safe workaround and limitations.
- Proposed fix, migration/repair/reversal and recovery implications.
- Regression test demonstrating original failure; related negative/fault/source-chain tests.
- Actual test/build/date/results, independent reviewer and business/operations acceptance.
- Residual risk/exception owner and expiry; closure/reopen conditions.

**State:** New / Triaged / Reproduced / In progress / Verified / Closed / Accepted risk (select actual).

Unrelated green tests or a friendly HTTP status are not closure evidence.
