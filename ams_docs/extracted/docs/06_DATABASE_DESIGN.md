# 06 · Database design and data dictionary

**Type:** As-is logical/physical data design.  
**Authoritative generated references:** [entities/indexes/constraints](appendices/entities.csv) · [all 1,327 ORM columns](appendices/data-dictionary.csv) · [fresh runtime schema](appendices/runtime-summary.json).

## 1. Persistence baseline

- Engine: SQLite accessed through Flask-SQLAlchemy/SQLAlchemy and explicit `sqlite3` services.
- Default runtime filename: `instance/ahmed_cement_v44_fresh.db`, overridden by `APP_DB_PATH` subject to retired-name protection.
- Runtime family marker: `v44`; application version: `6.0`; latest numbered migration: `0018`.
- **98 ORM tables / 1,327 declared columns**; fresh physical database: **99 non-internal application tables** because `migration_history` is direct SQL, not ORM.
- Foreign keys are enabled per ORM connection; busy timeout 15,000 ms. Raw sqlite services control their own connection/transaction PRAGMAs.
- Fresh local scan measured WAL, quick/integrity `ok`, zero FK violations. This does not establish deployed journal mode or business arithmetic correctness.

Do not rename a database or delete `instance/` to “upgrade” it. Changing an environment setting does not necessarily change an existing file's journal mode.

## 2. Domain/entity groups

| Domain | Principal tables | Identity and relationship notes |
|---|---|---|
| Access/configuration | `user`, `settings`, `user_login_session`, `root_recovery_code`, `schema_version`, `system_lock` | Users have permission columns/access mode; no active tenant FK model in current single-store product |
| Directories | `client`, `client_category`, `supplier`, `material`, `material_category`, `service`, `delivery_person` | Stable codes/IDs coexist with textual snapshots; client/supplier self-links retain transfer history |
| Purchases | `grn`, `grn_item`, `grn_charge`, `supplier_payment` | Supplier + receiving items + independent charge treatment/billing + linked obligations/payments |
| Sales/bookings | `direct_sale`, `direct_sale_item`, `direct_sale_draft`, `booking`, `booking_item`, `booking_allocation`, `grn_allocation` | Booking allocation links supplied lines; GRN allocation records purchase-cost consumption |
| Receivables/documents | `pending_bill`, `payment`, `waive_off`, `invoice`, `bill_counter` | PendingBill can be derived or manual; source references distinguish economic event from mirror |
| Stock | `entry`, `stock_adjustment`, `cement_conversion`, `cement_conversion_layer` | Entry is movement; conversion records source/destination entries and purchase layers |
| Returns | `material_return`, `material_return_item` | Source sale/bill references are indexed compatibility fields, not all declared FKs |
| Delivery remuneration | `delivery_rent`, `sale_delivery_persons`, `delivery_person_payment` | Sale allocations and actual driver settlement are separate records |
| Accounts/loans | `account`, `account_category`, `account_transaction`, `account_reconciliation`, `loan_party`, `loan_movement` | Some entities versioned; cash/bank legs distinguish actual money from ledger-only accounts |
| Cash flow/close | `cash_flow_*`, `cash_day_*` | Category/party masters, entries/audits, physical counts, locks, differences and shift-close snapshots |
| Collections | `staff_email`, `follow_up_contact`, `follow_up_reminder` | Follow-up linked to PendingBill, unlike the isolated private board |
| Independent boards | `tasker_*`, `payment_promise*`, `client_followup_*` | Internal FKs only; client/party names and optional IDs are snapshots/hints, not cross-domain ownership |
| Import/migration | `import_upload`, `import_job`, `import_history_entry`, `migration_run`, `migration_row`, `migration_mapping`, `recon_basket` | Upload/job progress and controlled legacy row/reference mapping |
| Audit/presence | `audit_log`, `accounting_audit_log`, `activity_event`, `activity_session`, `booking_allocation_repair_archive` | Some snapshot archives deliberately omit FKs so evidence survives parent deletion |
| UI/backup/compatibility | `sidebar_category`, `sidebar_item`, `daily_db_backup_*`, root/tenant backup history, `fbm_*`, `future_account_audit_log` | A table's existence does not mean a live module is enabled |

The CSV entity catalog is exhaustive; this table is a human-readable grouping, not a second competing schema definition.

## 3. Core relationship diagram

```mermaid
erDiagram
  SUPPLIER ||--o{ GRN : supplies
  GRN ||--o{ GRN_ITEM : receives
  GRN ||--o{ GRN_CHARGE : incurs
  GRN ||--o{ SUPPLIER_PAYMENT : settles
  CASH_FLOW_PARTY ||--o{ GRN_CHARGE : recipient
  DIRECT_SALE ||--o{ DIRECT_SALE_ITEM : contains
  DIRECT_SALE_ITEM ||--o{ GRN_ALLOCATION : consumes
  GRN_ITEM ||--o{ GRN_ALLOCATION : costs
  BOOKING ||--o{ BOOKING_ITEM : orders
  BOOKING_ITEM ||--o{ BOOKING_ALLOCATION : fulfils
  DIRECT_SALE_ITEM ||--o{ BOOKING_ALLOCATION : supplies
  CLIENT ||--o{ PAYMENT : identified_by
  ACCOUNT ||--o{ PAYMENT : receives
  ACCOUNT ||--o{ ACCOUNT_TRANSACTION : participates
  ACCOUNT ||--o{ ACCOUNT_RECONCILIATION : reconciles
  LOAN_PARTY ||--o{ LOAN_MOVEMENT : principal
  ACCOUNT_TRANSACTION ||--o| LOAN_MOVEMENT : linked_leg
  MATERIAL ||--o{ CEMENT_CONVERSION : converts
  CEMENT_CONVERSION ||--o{ CEMENT_CONVERSION_LAYER : traces
  GRN_ITEM ||--o{ CEMENT_CONVERSION_LAYER : originates
```

This is a selected physical relationship view. **There is no declared client FK on Booking/DirectSale**, and not every source-reference association is a database FK. Do not infer relationships absent from `entities.csv` merely because two names match.

## 4. Key records and field semantics

| Record | Important fields / invariants |
|---|---|
| `Client` | `code`, `name`, opening balance/date, active/transferred state, QR hash/salt; coded identity must win over ambiguous name snapshots |
| `Material` | code/name/category/unit/total; Urdu name; `source_material_id` self-FK and `bag_weight_kg` for conversion |
| `GRNItem` | qty, supplier price, landed amounts/unit cost and allocation/consumption locking fields; supplier price is not necessarily landed FIFO rate |
| `GRNCharge` | charge/recipient type, cost treatment, amount/adjustment, supplier-billing selection, saved allocation JSON and legacy declaration state |
| `DirectSale` | permanent `entry_seq`, idempotency key/hash, category, amount/paid/discount, invoice/account and bill references, void status |
| `DirectSaleItem` | qty/rate, per-line discount/kind, optional GRN item and frozen cost; one economic line can expand across FIFO layers |
| `BookingItem` | order quantity/rate/discount and `cancelled_qty`; allocations retain item identity through edits |
| `Entry` | date/time strings, IN/OUT, material/client snapshots, qty, bill/source fields and void status; multi-line documents share bill reference |
| `Payment` / `SupplierPayment` | stable party links where available, minor-unit authority, method/account, revision, key/hash, source/obligation metadata |
| `Account` | classification hierarchy/channel/entity and legacy mirrors; opening/current balances in float and minor units; revision |
| `AccountTransaction` | from/to account, amount/minor amount, source/reconciliation/idempotency metadata and void status; not every field is globally unique |
| `CashDayDifference` | actual count difference and counter-posting links; zero/repeated count handling must not duplicate ledger legs |
| `StockAdjustment` | system/physical/difference qty, cost basis, reason, linked Entry; no direct total override |
| `PaymentPromise` | `Numeric(16,2)` amount and due/state; no supplier/party FK by design |
| `ActivityEvent` | request/user/module/entity/result, field-level before/after changes and sensitive-field filtering |

For type, nullability, PK, FK, column-level unique/index flags and Python default, use `data-dictionary.csv`. Composite/partial index details are in `entities.csv`; a column's `unique=False` does not mean no table-level uniqueness constraint exists. `migration_history(filename TEXT PRIMARY KEY, applied_at TEXT)` is additional direct-SQL state.

## 5. Money, units and time

- Integer `*_minor` columns represent paisa/cents and are authoritative where explicitly documented in code. Use `utils.money`/`pricing`, not binary-float arithmetic for new allocations.
- Legacy Float amounts remain stored and synchronized; a schema/type change needs reconciliation of every source and report, not just column conversion.
- Quantity precision is path-specific, commonly six decimals in inventory/conversion calculations. Money normally rounds half-up to two decimals.
- KG, Bags, Tons, Pcs and services are distinct dimensions. A cross-unit grand quantity total is not a meaningful conservation check.
- Transaction dates, creation dates and permanent display numbers are different axes. Backdated entries need the same chronology before pagination as after filtering.
- Most database datetimes are naive Pakistan local time; Entry and legacy created-at fields include string variants. Maintenance/export UTC metadata must be labeled separately.

## 6. Index/constraint strategy

Observed constraints/indexes include selected idempotency keys, reference/code indexes, source lookup indexes, FK indexes, loan positive/type checks, reconciliation posting uniqueness and partial active bill indexes. See actual catalog before adding constraints to historical data.

**Important migration history:** 0001 tries to restore an Entry auto-bill unique index, while 0002 deliberately removes it because a multi-item receiving transaction needs multiple entries sharing the same auto-bill. Reintroducing global Entry bill uniqueness would break valid documents.

Full snapshot import can temporarily relax conflicting named unique indexes and attempt recreation. Review `unique_indexes_relaxed`, `unique_indexes_recreated`, `unique_indexes_lost` and `unique_indexes_blocked`; “integrity ok” alone does not prove the intended uniqueness policy remains intact.

## 7. Migration and initialization design

ORM `create_all()` creates missing tables; `_ensure_*` compatibility helpers add/normalize columns and data; numbered `app/migrations/NNNN_*.sql` files apply pending DDL/backfill/index changes. Applied file names are retained, and schema version records the highest numeric prefix.

This is **not Alembic** and has no general automatic downgrade facility. Existing migration files must remain immutable; add higher-numbered files. Statement replay tolerates already-present objects, but migrations can partially apply before failure. Backups and rehearsal on old-schema copies remain mandatory.

Snapshot row import preserves the target's physical schema and schema-state tables; it is not a mechanism to replace the target with the source DDL. Supported missing legacy fields receive explicit defaults/permanent entry sequences; unsupported gaps abort.

## 8. Integrity checks and privacy

Technical checks: `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, source/target row counts, source-link consistency, allocation conservation, account baseline + active movement, and per-material movement reconciliation. Schema integrity does not certify accounting correctness.

Historical snapshots were opened **read-only/immutable** and hashed before/after. The scan exported only schema/count/integrity summaries, not business records. Current backups/snapshots remain highly sensitive: password hashes, financial/contact data and configured tokens can survive ordinary export redaction.

## 9. Data evolution recommendations

Prioritize additive stable-party/item identity, canonical minor-unit authority, explicit source keys, stronger property-level invariants and migration rehearsal. Do not infer safe table deletion from “legacy” naming. Inventory all readers, templates, imports, backups and reconstruction services first. Data retention and erasure require finance/data-owner approval and are governed by [data lifecycle](18_MIGRATION_DATA_LIFECYCLE.md).
