# AMS v6 — Fazal Building Materials

A single-store building-materials trading ERP, rebuilt from the AMS v6 documentation pack as a
**Next.js 14 + React** application on SQLite.

Everything runs on one machine. No cloud service, no external API, no background worker.

## Source-derived PRD and parity status

The recursive Python AMS v6 specification and the current Next.js gap assessment are:

- [`prd2.md`](./prd2.md) — complete merged PRD and Next.js parity report.
- [`docs/AMS_V6_RECURSIVE_PRD.md`](./docs/AMS_V6_RECURSIVE_PRD.md) — source-derived requirements at Python commit `1a988fc`.
- [`docs/AMS_V6_NEXTJS_PARITY.md`](./docs/AMS_V6_NEXTJS_PARITY.md) — requirement, route, action and schema comparison against this application.

These documents supersede older high-level claims about Python parity. The rules below are intended invariants; the parity assessment records where the current implementation is partial, missing, broken or deployment-blocked.

---

## Run it

```bash
cd ams-next
npm install                 # already done in this workspace
npx prisma db push          # create/refresh the schema
npx tsx prisma/seed.ts      # demo data (skip on a real install)
npm run dev                 # http://localhost:3000
```

On a brand-new database with no users the app opens **/setup** and asks you to create the root
administrator. After that, sign in at `/login`.

**Demo logins** (from the seed):

| User | Password | Role |
|---|---|---|
| `admin` | `admin123` | ROOT — everything, plus wipe |
| `counter` | `counter123` | USER — counter permissions only |

For a production run: `npm run build && npm start`.

### Cloudflare deployment

The app deploys to Cloudflare Workers with OpenNext (`wrangler.toml` + D1):

```bash
npm run deploy:check    # build + `wrangler deploy --dry-run` (no upload, no credentials needed)
npm run deploy:cf       # build + real deploy (runs scripts/prepare-d1.mjs first)
```

`deploy:check` verifies the Worker bundle compiles exactly the way the Cloudflare build does — it
catches missing standalone assets (Prisma WASM query compiler, `@libsql/client` workerd entry)
before they reach a deploy. The condition-specific files these packages need are listed in
`next.config.mjs` under `experimental.outputFileTracingIncludes`.

### Interface

The application uses the **Forest & Stone** design system: a dark collapsible navigation rail, warm
neutral surfaces, a restrained emerald accent, locally bundled Inter variable typography, and
tabular financial figures. The dashboard is organised around cash, receivables, payables, and
monthly sales, followed by operational detail. Navigation supports desktop collapse, a mobile
drawer, a mobile action bar, and `Ctrl/Cmd + K` page search.

See [DESIGN_PLAN.md](./DESIGN_PLAN.md) for the researched design direction, tokens, component
rules, and acceptance criteria. Fonts and icons are bundled locally; the interface does not depend
on an external font or image service.

### Where the data lives

- Database: `prisma/ams.db` (SQLite, one file)
- Snapshots: `backups/` — plain copies, restorable by copying the file back

---

## The rules this app is built around

These come straight from the spec and drive the code structure. Breaking any of them is a bug.

1. **A GRN receives goods; it never pays anyone.** Supplier money leaves from Accounts.
2. **Supplier credit = quantity × supplier rate + the charges the supplier billed.** It is not
   automatically the inventory cost.
3. **Capitalised charges enter stock cost; expensed charges hit P&L once at receipt.** Paying the
   supplier later is not a second expense.
4. **Creating a booking is not revenue.** The advance is cash and a liability; stock does not move.
5. **Services are billed and booked but are never stock.** They are never received, counted or
   converted.
6. **A return is not a cash refund.** Return credit, actual refund and waive-off are three
   different effects and are recorded separately.
7. **Tasker, a kept promise and a follow-up note post nothing.** They are tracking, not accounting.
8. **Units are never summed together.** Bags, KG, tons and pieces stay separate dimensions.
9. **A QR client ledger is a live disclosure** to anyone holding the link.
10. **Corrections preserve identity and reverse effects exactly once.** Void, don't delete.

### Precision

- Money is stored as integer **paisa**; parsing and rounding are half-up to 2 decimals at the edge.
- Quantities are stored as integer **micro-units** (6 decimals).
- All arithmetic is integer/BigInt — no floating-point drift in totals.

---

## Modules

| Area | Screens |
|---|---|
| Overview | Dashboard with cash, receivables, payables, stock, promises and the tasker board |
| Directories | Clients (with full ledger), suppliers, materials & services, delivery people |
| Purchases | GRN receiving with landed/expensed charge split, purchase payables, supplier payments |
| Sales | Register, new sale (5 categories), bill detail, returns, deliveries & driver rent |
| Bookings | Advance-taking bookings, per-material delivery progress, advances vs recognised revenue |
| Money | Accounts, per-account ledger, transfers, receipts & payments, cash flow, loans, daily close |
| Inventory | Stock summary, movement ledger, adjustments, cement bag→KG conversion |
| Collections | Receivables with ageing, payment promises, private client follow-up |
| Tasker | NEW → NOTED → LOADED → DISPATCHED → DELIVERED board |
| Reports | P&L with cost-basis disclosure, party ledgers, unified register, transaction explorer |
| Documents | English + Urdu printable bills, QR public bill and client-ledger links |
| Admin | Users & per-module permissions, company settings, lookup lists, data lab, audit & backups |

---

## How the accounting actually works

### Cost layers (FIFO)

Every receipt — GRN, customer return, adjustment, cement conversion — creates a **cost layer**
holding a quantity, a unit and a landed unit cost. Every issue consumes layers oldest-first and
reports the exact cost it took.

Cement is the one material where bags and KG describe the same physical stock. When a layer's unit
differs from the issue unit, the engine consumes a *proportional slice* of the layer and costs it
from the layer's own total value, so cost is conserved rather than drifting through rounding.

If stock is short the engine reports a shortfall; it never invents a cost of zero silently. The P&L
discloses any line that was issued without a recorded cost.

### Ledgers

- **Client balance** = opening + billed sales − receipts + refunds − return credits − waive-offs
- **Supplier balance** = opening + GRN totals − payments
- **Driver balance** = opening + rent owed − payments − waive-offs
- **Account balance** = opening + money in − money out (voided postings excluded)

Every money movement goes through one function (`lib/ledger.ts → postMoney`) which refuses to
overdraw a cash account and writes an audit entry.

### Voiding

Nothing real is deleted. A void sets a flag, restores stock at its original cost, reverses the money
posting, and refuses to run twice. GRNs that have already been issued to sales cannot be voided —
the sales must be reversed first.

---

## Verification

Use a disposable SQLite file for QA. Never point these commands at a live database or remote D1.

```bash
# 1. Create a fresh test database and demo seed
export DATABASE_URL="file:$PWD/prisma/ams-test.db"
npx prisma db push --force-reset
npx tsx prisma/seed.ts

# 2. Domain and cost-engine checks
npx tsx scripts/verify.mjs        # 19 checks: arithmetic, ledgers, statements, stock, bookings, audit
npx tsx scripts/fifo-test.mjs     # 12 checks: FIFO ordering, shortfalls, conversion, guards
npx tsx scripts/accounting-test.mjs # 29 checks: reconciliation, replay, advances, driver FIFO, P&L
node scripts/d1-atomic-test.mjs   # 40 checks: atomic batch transactions on libsql and fake D1

# 3. Start the app against the same test database
DATABASE_URL="file:$PWD/prisma/ams-test.db" npm run dev

# 4. In another terminal
npx tsx scripts/ui-flow.mjs       # 14 checks: auth gates, all 48 screens, accounting views, return links
npx tsx scripts/perms-test.mjs    # 11 checks: restricted-user enforcement
DATABASE_URL="file:$PWD/prisma/ams-test.db" npx tsx scripts/full-chain.mjs # 53 checks: real server actions end to end
```

`full-chain.mjs` and `ui-flow.mjs` drive the running app the way a browser does — they post real
server actions, then read the database to confirm the books agree. Run `full-chain.mjs` last
because it creates and voids real test documents.

See [TESTING.md](./TESTING.md) for the full automated and manual test procedure.

---

## Deliberately not included

These are out of scope in the source spec, not oversights:

- Multi-store tenancy, subscriptions, tenant isolation
- A public versioned REST API with OAuth
- Payment gateways, bank feeds, SMS/WhatsApp delivery, e-commerce storefront
- Certified/statutory financial statements or tax filing
- Manufacturing or BOM planning beyond the cement conversion workflow

The original Flask/SQLAlchemy source also had known defects that were **not** reproduced: an
`os`-import failure in the maintenance CLI, a traceback-leaking WSGI bootstrap, GET-side effects on
board reads, and lock-day defaults that counted uncounted accounts as expected. This rebuild writes
audit records on mutations (not reads), reports shortfalls explicitly, and requires a real counted
figure before closing a day.

---

## Project layout

```
app/
  (app)/            authenticated screens, one folder per module
  api/login         session login (route handler, not a server action)
  public/           unauthenticated QR-linked bill and client views
  login, setup      auth screens
components/         shell/nav, line editor, data table, UI primitives
lib/
  money.ts          paisa parsing, formatting, allocation, rounding
  units.ts          micro-unit quantities, unit labels
  stock.ts          FIFO layers, receive/consume/restore, conversion
  ledger.ts         postMoney, voidMoney, party and account balances
  auth.ts, guard.ts sessions, CSRF, module permissions
  perms.ts          module catalogue and read/write resolution
  seq.ts            document numbering per namespace and year
  backup.ts         file-level SQLite snapshots
prisma/
  schema.prisma     107 models
  seed.ts           demo data
scripts/            verification harnesses
```

---

## Verification status

All suites pass on a freshly seeded database:

| Suite | Result |
|---|---|
| `verify.mjs` — domain invariants | 19 / 19 |
| `fifo-test.mjs` — cost engine | 12 / 12 |
| `accounting-test.mjs` — reconciliation, advances, driver FIFO, P&L | 29 / 29 |
| `full-chain.mjs` — real UI actions, end to end | 53 / 53 |
| `ui-flow.mjs` — auth gates + all 48 screens + deep links | 14 / 14 |
| `perms-test.mjs` — restricted-user enforcement | 11 / 11 |
| `d1-atomic-test.mjs` — atomic batch transactions (libsql + fake D1) | 40 / 40 |
| first-run `/setup` flow | 5 / 5 |
| `npx tsc --noEmit` | clean |
| `npm run build` | succeeds |
| `npm run deploy:check` (Cloudflare bundle dry run) | succeeds |

`scripts/reset-demo.mjs` clears operational tables but keeps users and masters. It does **not**
reseed demo data; use the fresh-database commands above when you need a repeatable test run.
