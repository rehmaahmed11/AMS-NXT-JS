# 07 · API and interface specification

**Type:** As-is browser/application interface contract. This is not a promise of a public versioned integration API.  
**Complete route listing:** [runtime-routes.csv](appendices/runtime-routes.csv), including methods, endpoint, source line and central permission mapping.

## 1. Transport, authentication and common behavior

- Same-origin browser clients use Flask-Login's cookie session; there is no OAuth/API-key interface established in this repository.
- HTML forms commonly return **302 + flash** after both success and validation failure. JSON APIs use several envelopes (`success`, `ok`, raw objects/arrays). Never infer success solely from HTTP 200/302.
- Mutations require session CSRF: `_csrf_token` form field, `X-CSRF-Token` or `X-CSRFToken` header. Missing/invalid token returns 400 JSON. TESTING normally disables this unless `AMS_CSRF_ALWAYS` is enabled.
- Normal `/api/` permission denials return 403 JSON with `required_permission`; some feature-pack/local guards redirect instead. Anonymous protected views commonly redirect to `/login`.
- Default body cap is 64 MiB, configurable by `MAX_UPLOAD_MB`; proxy/host limits may be lower. Upload rejection can return 413 JSON or a redirected HTML error depending on route/client.
- Dates in trading forms are generally local Pakistan dates/times; board JSON returns ISO strings without a timezone offset. Do not interpret them as UTC.
- Idempotency is explicitly implemented on selected posting/create paths; no universal `Idempotency-Key` HTTP header is defined.

Representative browser mutation:

```javascript
// token is the session token already rendered by the application.
fetch('/tasker/api/tasks/123/action', {
  method: 'POST', credentials: 'same-origin',
  headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
  body: JSON.stringify({action: 'noted'})
});
```

`123` is illustrative documentation, not an existing record. Use actual returned IDs.

## 2. Primary interface groups

| Area | Selected routes | Contract / security note |
|---|---|---|
| Authentication | `GET/POST /login`, `POST /logout` | Form credentials; active status, throttle, safe relative `next` |
| Directories | `/clients`, `/suppliers`, `/materials`, `/services`, `/delivery_persons`; corresponding POST add/edit/toggle/transfer routes | Inspect local master/admin guards as well as central mapping |
| Sales | `GET /direct_sales`, `POST /add_direct_sale`, `POST /edit_bill/DirectSale/<id>` | Form arrays; source/stock/account effects, key/hash duplicate control |
| Bookings | `GET /bookings`, `POST /add_booking`, `POST /edit_bill/Booking/<id>` | Order, Paid Now, preserved item allocation identity |
| Drafts | `POST /direct_sales/hold`, `.../<draft_id>/resume`, `.../<draft_id>/delete` | Draft state, not posted sale |
| GRN | `GET/POST /grn`, `GET/POST /edit_grn/<id>` | Receiving/costing only on new path |
| Accounts/purchases | `/accounts/grn_payments`, `POST /accounts/grn_payments/save`, `POST /accounts/grn_expenses/pay`, `/accounts/purchase_payables` | Obligation-specific payments; period/account checks |
| Client/supplier payments | `/payments`, `/accounts/payments/clients`, `/accounts/payments/suppliers`; corresponding save/void/delete/data routes | Distinct receipt/refund/settlement semantics |
| Accounts/loans | `/accounts/accounts`, `/accounts/transfers`, `/accounts/loans` and POST movement routes | Classification and principal rules, local admin restrictions |
| Stock/conversion | `/inventory/stock_summary`, `/inventory/lost_ledger`, `/inventory/cement_conversion` | Reports plus explicit mutation routes; units/source layers |
| Ledgers | `/client_ledger/<id>`, `/financial_ledger/<id>`, `/supplier_ledger/<id>`, `/decision_ledger`, driver/material ledgers | Report-specific balance/date semantics |
| Cash/close | `GET/POST /cash_flow`, `GET/POST /daily_reconciliation`, differences/detail routes | Source consolidation, manual entries, physical counts, counter postings |
| Reports/register | `/profit_reports`, transaction detail/excel/pdf, `/accounts/register`, `/accounts/register/export.csv` | Read-only projection engines; supporting rows not extra money |
| Data movement | `/import_export/*`, `/legacy-migration/*`, `/data_lab/*` | Different access/validation/transaction contracts; dangerous operations require staging |
| Operations/admin | `/settings`, `/settings/daily-backup`, `/logs/<tab>`, `/system_report` | Sensitive configuration, logs and diagnostics |

Every URL including aliases/dynamic import-job routes is in the CSV. Absence of a central permission mapping in that CSV means **inspect local guards**, not “public” or “vulnerable.”

## 3. Sale form contract

`POST /add_direct_sale` is form-encoded/multipart, not a JSON REST resource.

| Fields | Meaning |
|---|---|
| `client_name` / `client_code`, `category` | Client resolution and one of the five canonical sale categories |
| `product_name[]`, `qty[]`, `unit_rate[]` | Aligned line inputs; server resolves identity and recomputes totals |
| `alternate_material[]`, `grn_item_id[]`, `ignore_booking_item[]` | Optional compatibility/allocation inputs |
| `keg_qty[]`, `keg_kg[]` | KG helper applied only to Open Cement lines |
| `discount`, `discount_reason`, `item_discount_name[]`, `item_discount_value[]` | Shared document/item discount allocation |
| `paid_amount`, `payment_method`, `payment_account_id` | Actual collection and compatible account selection |
| `manual_bill_no`, `sale_date`, `note`, `idempotency_key`, `draft_id` | References/posting/duplicate/draft context; see handler for other optional flags |
| Driver/delivery allocation inputs | Parsed by the delivery-allocation service; not arbitrary stock items |

Use current templates for complete UI serialization. A hand-crafted API client must not assume form arrays, booking splits or source validation are optional just because a field name exists.

## 4. Cement conversion APIs

Source: `blueprints/inventory/cement_conversion.py`.

- `GET /inventory/cement_conversion/linked_open?source=<material>` returns `ok` and `linked_open`; it does not need a quantity. Unknown source: 404; Open Cement source: 400.
- `GET /inventory/cement_conversion/preview?source=...&date=YYYY-MM-DD&bags=1&weight_per_bag=50` returns source/unit/date, bags, weight, available stock, KG produced, cost per bag/KG, total, basis, `covered`, `sufficient_stock`, `valid`, `linked_open`. Invalid input returns 400 but retains the independent linked destination list where possible.
- `POST /inventory/cement_conversion/save` form: `source_material`, `dest_material`, `conversion_date`, `bags`, optional `weight_per_bag`, `note`, `idempotency_key`, CSRF. Response is redirect/flash, not the preview JSON schema.
- `POST /inventory/cement_conversion/<conversion_id>/reverse` applies backdate/consumption policy and redirects with result.

Preview is not a reservation. Save rechecks stock/layers inside the serialized write boundary.

## 5. Tasker APIs

### Create

`POST /tasker/api/tasks`, admin/root + CSRF. Illustrative JSON:

```json
{
  "request_id": "unique-key-for-this-form-opening",
  "client_code": "CLIENT-CODE",
  "client_name": "Example Client",
  "items": [{"material_name": "Example Cement", "qty": 20, "unit": "Bags", "warranty": "n/a"}],
  "note_deadline_at": "2027-01-10T10:30:00",
  "delivery_deadline_at": "2027-01-10T13:00:00",
  "task_note": "Deliver to site"
}
```

Deadlines must be appropriate to the current request; dates above are examples, not fixtures to reuse indefinitely. Supported duplicate `request_id` returns the previously created task rather than another task. No ID means no request-ID deduplication.

### Board and actions

| Route | Selected input/output |
|---|---|
| `GET /tasker/api/board` | Filters `filter`, `q`; returns `now`, `is_admin`, `can_open_sale`, `sale_types`, `cleanup`, `overdue_tasks`, `counters`, `tasks` |
| `GET /tasker/api/tasks/<task_id>` | Task detail/items/events/deadline history |
| `POST .../<task_id>/action` | JSON `action` = noted/loaded/dispatched/delivered/cancel/reopen; optional note; invalid transition 400; admin-only exceptions 403 |
| `POST .../<task_id>/reset_deadline` | Provided note/delivery deadline field(s), optional reason; future values; admin |
| `POST .../<task_id>/open_sale` | JSON `sale_type`: cash/due/booking/booking_due/open_khata; delivered + Sales permission; returns prefilled link, not saved sale |
| `GET /tasker/api/alarm_state` | Lightweight alarm poll; not a guaranteed zero-write GET |
| Task delete/bulk/cleanup/settings routes | Admin-only mutation; deletion requires confirmation `DELETE`; see handler for exact bulk payload |

Board/alarm reads may synchronize alarm state or perform configured age cleanup. Do not expose them through an unauthenticated caching proxy.

## 6. Payment Promises / private follow-up

**Promises:** `POST /payment-promises/api/promises` accepts `party_name` (1–160 chars), `party_type` (`Supplier`/`Party`), `amount` (positive finite, at most two decimal places, <10^14), `due_at` (future naive Pakistan time), `note` (≤500). Success returns `success` and serialized `promise`. Amount is serialized as a decimal string. Board returns `is_admin`, `now`, `promises`; party search returns a raw JSON array including balance/status/pending-promised totals. Completion never records payment.

**Client Follow Up:** every page/API also calls the username allowlist gate. `POST /client-follow-up/api/notes` accepts tab ID/slug, `client_name`, `subject`, optional details/client hint and future `follow_up_at`. Snooze/done/reopen/delete/missed routes are per note; mismatched tab scoping is rejected. Board returns `active_tab`, `tabs`, `pending`, `done`, `overdue`, `missed_analysis`, `counts`, `now`. Missed reason is separate from completion. `missed_analysis` is analysis metadata across tabs; normal board lists/counters remain tab-scoped.

## 7. Snapshot and job interfaces

`POST /import_export/full_db_import` uses multipart `file`, `mode=clean_replace|append`, optional keep-users option as serialized by the current page. HTML clients get redirect/report feedback; JSON selection is supported via `format=json`, the route's recognized request marker or JSON Accept header. Core result keys include `ok`, `status`, `headline`, `rolled_back`, `inserted`, `updated`, `skipped`, `failed`, `errors`, `table_results`, `error_details`, mode and report reference where available.

`GET /import_export/full_db_import_status` returns `ok`, `running` and latest report metadata. Upload progress is measured bytes; successful transfer is not completed verification. The synchronous import can outlive a browser/proxy timeout; check status/report before retrying.

Factory-registered upload/job/history/progress routes are separate from the `import_export` blueprint and have central `can_import_export` mappings. The blueprint itself enforces admin-only access; do not assume all job routes inherit that blueprint guard. Review each route's local policy.

Engine CLI contract is in [migration lifecycle](18_MIGRATION_DATA_LIFECYCLE.md); a full OpenAPI specification is not generated because response/forms/aliases are heterogeneous and unversioned.

## 8. Register/report filters

`GET /accounts/register` supports `from`, `to`, `q`, `type`, `role`, `status`, `account_id`, `party_kind`, `party_id`, `party_name`, `include_voided`, `include_projections`, `page`, `per_page` (10–500). Defaults cover all dates and include void/projection rows. CSV uses identical filters but all matching pages and UTF-8 BOM.

Other reports have **different** filter names. For example stock uses `date_from/date_to` and compatibility `date`; sale date filters and Decision Ledger use their own handlers. Never globally rename these query keys without matching templates/tests.

## 9. Public capability interfaces

- `GET /b/<token>` / `GET /b/<token>.pdf`; compatibility `/verify/bill/...`: signed bill references, valid nonvoid source required; no login for recipients.
- `GET /c/<token>`: live client ledger via stored token hash; active, non-transferred client required; malformed/unknown/revoked links unavailable. No embedded app controls/download interface.
- Staff `/client_ledger_qr/<client_id>` and dialog: permission + signed browser/user/client/state-bound nonce for lifecycle changes; GET dialog can repair/create an undisplayable QR.

Do not log, index, cache or share real token URLs in support tickets. Public origin resolution and key continuity are operational dependencies.

## 10. Error/compatibility policy

Expected statuses include 200/302 for normal HTML flow, 400 for validation/CSRF, 403 for restricted operations, 404 for unknown/disabled resources, 409 on some conflict/job transitions, 413 upload limit, 429 login throttle and 503 temporary login/DB unavailability. Exact behavior is route-specific.

**Proposed evolution:** define endpoint-level schemas/negative tests for critical integrations, make content negotiation consistent, inventory all GET-side effects and add authorization coverage before declaring a stable external API. Preserve legacy aliases until usage and compatibility migration are approved.
