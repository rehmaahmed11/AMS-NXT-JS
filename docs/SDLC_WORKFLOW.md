# AMS SDLC Workflow — Module Build & Verification Sequence

**Purpose:** one file to follow when building, changing, or re-verifying the app.
Each phase is a *gate* — nothing moves forward until its exit checks are green.

**Related documents:**
- `docs/SDLC_AND_TESTING_AUDIT.md` — per-merge agile phases (Discovery → Release) and the PR merge checklist.
- `TESTING.md` — full test procedures, demo logins, manual business-flow checklist, D1 transaction layer.
- `docs/AMS_V6_RECURSIVE_PRD.md` — requirements (deliveries/rent = §14, cash flow = §15, ledgers = §16, P&L = §17).

---

## How to follow this workflow

1. Run **Phase 0 (preconditions)** once per branch.
2. Work the **primary sequence Phases 1 → 7** in order — that is the order the
   business data depends on (money → sources → catalog → customers →
   commitments → revenue → insight).
3. **Cross-cutting Phases 8 → 14** run after their `after:` dependencies are
   green (purchasing, stock, returns, collections, deliveries, tasker, admin).
4. Every phase ends with the **Global Gates** — never skip them.
5. Merge only when the **Definition of Done** is fully checked.

---

## Phase 0 — Preconditions (once per branch)

- [ ] Branch cut from latest `main` (Arena Continue button / new session).
- [ ] `npm install` completes (postinstall runs `prisma generate`; if the
      Prisma binaries host is unreachable use:
      `PRISMA_SCHEMA_ENGINE_BINARY=/dev/null PRISMA_QUERY_ENGINE_LIBRARY=/dev/null PRISMA_QUERY_ENGINE_BINARY=/dev/null npx prisma generate`).
- [ ] Fresh local DB:
      `DATABASE_URL=file:./prisma/ams.db node scripts/apply-local-schema.mjs`
      then `DATABASE_URL=file:./prisma/ams.db npx tsx prisma/seed.ts`
      (expect `Integrity: ok` and `Seeded.`).
- [ ] Dev server runs: `DATABASE_URL=file:./prisma/ams.db npx next dev -p 3000`.
- [ ] Baseline green: `npx tsc --noEmit`.

---

## Primary sequence (Phases 1 → 7)

### Phase 1 — Accounts
**Scope:** `/accounts`, `/accounts/cashflow`, `/accounts/daily-close`,
`/accounts/transfers`, `/accounts/loans`, `/accounts/ledger/[id]`,
`/accounts/payments` (receipts & payments).
**Why first:** every later module posts money through these accounts
(GRN payables, booking advances, driver rent, freight, refunds).

Checks:
- [ ] Account CRUD, activate/deactivate, opening balances.
- [ ] Transfer between cash/bank accounts posts both legs.
- [ ] Cash-flow entries enrich categories without changing derived balances.
- [ ] Daily close: count → lock → unlock preserves postings.
- [ ] Ledger detail shows a correct running balance (sign conventions:
      client debit-positive, supplier/driver credit-positive).

Tests: `accounting-test.mjs` (29), `verify.mjs` (19).
**Exit:** both suites green + `tsc` clean.

### Phase 2 — Suppliers
**Scope:** `/suppliers`, `/suppliers/new`, `/suppliers/[id]`,
`/grn/payables` (payables view — detail lives in Phase 8).
**after:** Phase 1 (supplier payments post to accounts).

Checks:
- [ ] Supplier CRUD with opening balance.
- [ ] Supplier ledger: GRN material payable ≠ supplier-billed expense.
- [ ] Payments allocate FIFO against payables; void reverses exactly once.

Tests: `verify.mjs` (19), supplier legs of `full-chain.mjs` (53).
**Exit:** suites green.

### Phase 3 — Materials & Services
**Scope:** `/materials`, `/materials/categories`, `/materials/services`
(units, default rates, bag↔kg conversion, service catalog).
**after:** Phase 2 (GRN receiving is what creates stock for these materials).

Checks:
- [ ] Material CRUD; units KG / BAGS / TONS / PCS round-trip through
      `lib/units.ts` (`toMicro`/`fmtMicro`) with no precision loss.
- [ ] Bag conversion (kgPerBag) drives stock unit balances.
- [ ] Services are selectable on sales but never enter stock.

Tests: `fifo-test.mjs` (12), `verify.mjs` (19).
**Exit:** suites green.

### Phase 4 — Clients
**Scope:** `/clients`, `/clients/new`, `/clients/categories`,
`/clients/[id]` (+ public ledger `/public/client/[id]`).
**after:** Phase 1 (opening balances post to accounts).

Checks:
- [ ] Client CRUD, categories, opening balance + date.
- [ ] Client ledger running balance matches transaction history.
- [ ] Decision ledger / financial views exclude booking undelivered value
      from ordinary receivables (PRD §16.3).

Tests: `perms-test.mjs` (11), `verify.mjs` (19).
**Exit:** suites green.

### Phase 5 — Bookings
**Scope:** `/bookings`, `/bookings/new`, `/bookings/[id]`.
**after:** Phase 3 (items), Phase 4 (client), Phase 1 (advance account).

Checks:
- [ ] Create booking with advance → cash in, **liability** — not revenue,
      not stock movement.
- [ ] Deliver from booking → posts sales, advances allocate, status
      OPEN → PARTIAL → CLOSED.
- [ ] Cancel (no deliveries) refunds the advance exactly once.
- [ ] Booking undelivered value kept out of ordinary receivables.

Tests: `full-chain.mjs` (53), `accounting-test.mjs` (29).
**Exit:** suites green.

### Phase 6 — Sales
**Scope:** `/sales` (register + drafts), `/sales/new` (5 categories:
CASH, CREDIT, OPEN_KHATA, BOOKING, MIXED), `/sales/[id]`,
`/returns` (+ `/returns/new`), `/bills` (+ `/bills/[id]` print UR/EN).
**after:** Phases 3–5.

Checks:
- [ ] All 5 categories settle correctly (paid-now, due, advance-applied).
- [ ] Freight + driver assignment (`SaleDeliveryPerson`) recorded.
- [ ] Returns: refund vs return-credit vs waive-off stay distinct.
- [ ] Void reverses ledger, stock and pending-bill effects exactly once.
- [ ] Line quantities entered in the browser store exact micro-units
      (regression: LineEditor payload is raw; `parseLines` converts once).

Tests: `ui-flow.mjs` (14), `full-chain.mjs` (53), `fifo-test.mjs` (12),
`accounting-test.mjs` (29).
**Exit:** suites green.

### Phase 7 — Reports
**Scope:** `/reports/pnl`, `/reports/register`, `/reports/ledgers`,
`/reports/explorer` + dashboard KPIs.
**after:** Phases 1–6 (reports read every module).

Checks:
- [ ] P&L is the single authoritative projection — ties to the ledger.
- [ ] Register totals match the sales/GRN source tables for the same range.
- [ ] Date filters inclusive; money rendered from integer paisa only.

Tests: final `verify.mjs` re-run after the mutating chain
(TESTING.md §1 — invariant check must pass **after** full-chain).
**Exit:** `verify.mjs` green post-chain.

---

## Cross-cutting functions (Phases 8 → 14 — all included)

### Phase 8 — Purchasing / GRN   *after: 2, 3*
**Scope:** `/grn`, `/grn/new`, `/grn/[id]`, `/grn/payables`.
- [ ] GRN never creates cash outflow; landed charges capitalise into FIFO
      cost; expensed charges hit profit once.
- [ ] Supplier payment idempotent (duplicate submit → "Duplicate ignored").
- Tests: `ui-flow.mjs` (14), `fifo-test.mjs` (12), `accounting-test.mjs` (29).

### Phase 9 — Inventory / Stock   *after: 3, 8*
**Scope:** `/stock`, `/stock/movements`, `/stock/adjustments`,
`/stock/conversion`.
- [ ] Movement ledger sums to stock summary per unit.
- [ ] Adjustments audited; cement conversion layers FIFO-clean.
- Tests: `fifo-test.mjs` (12), `verify.mjs` (19).

### Phase 10 — Returns   *after: 6*
**Scope:** `/returns`, `/returns/new`.
- [ ] Return posts against original sale; refund reverses stock at FIFO cost.
- Tests: `full-chain.mjs` (53) return leg.

### Phase 11 — Collections   *after: 4, 6*
**Scope:** `/collections/receivables`, `/collections/promises`,
`/collections/followup`.
- [ ] Receivables = derived from open bills; promises tracked with events;
      follow-up tabs/notes persist.
- Tests: `verify.mjs` (19), `perms-test.mjs` (11).

### Phase 12 — Deliveries & Rent   *after: 6*
**Scope:** `/deliveries` (board + rent tab), `/delivery-persons`.
- [ ] Create dispatch `DLV-YYYY-NNNNNN` → Pending → In transit → Delivered
      (Reopen allowed before delivery), audited, double-click safe.
- [ ] Trip rent record/void; settlements allocate FIFO; duplicate submits
      show "Duplicate ignored" (redirects are never swallowed by catch blocks).
- [ ] Browser-entered qty stores exact micro-units (e.g. 5 → 5,000,000).
- Tests: route crawl (below) + manual flow per TESTING.md §4.

### Phase 13 — Tasker & Follow-up ops   *after: 6*
**Scope:** `/tasker` (board, items, events, deadline resets).
- [ ] Task states move forward only; closed tasks stay searchable
      (`/tasker?show=closed`).
- Tests: `perms-test.mjs` (11).

### Phase 14 — Admin, Data & Governance   *after: all*
**Scope:** `/admin/users`, `/admin/masters`, `/admin/settings`,
`/admin/data`, `/admin/governance`.
- [ ] Roles/permissions enforced (`levelFor` none|read|write; ROOT/ADMIN
      implicit write); module keys match `lib/perms.ts` MODULES.
- [ ] Data wipe/backup/migration paths reviewed for safety
      (merge checklist: Backup / Migration Safety).
- Tests: `perms-test.mjs` (11), governance spot-checks.

---

## Global gates (run after EVERY phase)

1. **Typecheck:** `npx tsc --noEmit --pretty false --incremental false`
2. **Full automated run** (TESTING.md §1, fresh DB):

   ```bash
   export DATABASE_URL="file:$PWD/prisma/ams-test.db"
   npx prisma db push --force-reset && npx tsx prisma/seed.ts
   npx tsx scripts/verify.mjs          # 19
   npx tsx scripts/fifo-test.mjs       # 12
   npx tsx scripts/accounting-test.mjs # 29
   # dev server against the same DB, then:
   npx tsx scripts/ui-flow.mjs         # 14
   npx tsx scripts/perms-test.mjs      # 11
   DATABASE_URL="file:$PWD/prisma/ams-test.db" npx tsx scripts/full-chain.mjs  # 53
   DATABASE_URL="file:$PWD/prisma/ams-test.db" npx tsx scripts/verify.mjs      # 19 (post-chain)
   npx node scripts/d1-atomic-test.mjs # 40 (transaction layer, plain node)
   ```

   **Expected: 178 checks, 0 failures.**
3. **Route crawl (no dead pages):**
   `DATABASE_URL=file:./prisma/ams.db node scripts/route-crawl.mjs`
   → `0 problems` (every nav link and detail route answers 200; a 404 like
   the old `/deliveries` fails the gate).
4. **Production build:** `npm run build` green
   (⚠ dev server and build share `.next` — stop the dev server first,
   restart it after).
5. **Deploy check (pre-merge):** `npm run deploy:check`.
6. **After merge:** Workers Builds check green on `main`
   (check name is `Workers Builds: ams-nxt-js`), then production smoke:
   login + the phase's routes on the workers.dev URL.

---

## Test suite reference

| Suite | Command | Count | Covers |
|---|---|---:|---|
| verify | `npx tsx scripts/verify.mjs` | 19 | accounting invariants, ledger signs |
| fifo | `npx tsx scripts/fifo-test.mjs` | 12 | FIFO cost layers, stock valuation |
| accounting | `npx tsx scripts/accounting-test.mjs` | 29 | postings, voids, reversals, idempotency |
| ui-flow | `npx tsx scripts/ui-flow.mjs` | 14 | live GRN → sale → conversion chain over HTTP |
| perms | `npx tsx scripts/perms-test.mjs` | 11 | role/permission gates per module |
| full-chain | `npx tsx scripts/full-chain.mjs` | 53 | end-to-end business chain incl. bookings, returns |
| d1-atomic | `node scripts/d1-atomic-test.mjs` | 40 | D1 batch transaction layer (libsql + fake D1) |
| route-crawl | `node scripts/route-crawl.mjs` | 0 problems | every reachable route answers 200 |
| **Total** | | **178 + crawl** | |

---

## Definition of Done (per phase, and per PR)

- [ ] Phase exit checks and Global Gates 1–5 all green.
- [ ] Rules & invariants: all 10 core AMS v6 rules respected
      (see `docs/SDLC_AND_TESTING_AUDIT.md` §3).
- [ ] Money/quantities are integer paisa / micro-units end to end —
      no floating point in totals.
- [ ] Docs updated (`docs/`, `TESTING.md`, `CHANGELOG.md`) for any feature,
      schema change, or bugfix.
- [ ] Merge Audit Checklist from `docs/SDLC_AND_TESTING_AUDIT.md` §3
      copied into the PR description and completed.
- [ ] Post-merge: Workers Builds green + production smoke for this phase's
      routes.
