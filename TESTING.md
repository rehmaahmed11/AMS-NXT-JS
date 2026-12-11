# Testing AMS

## Safety rules

- Test only against a disposable local SQLite file, normally `prisma/ams-test.db`.
- Never run the reset or seed commands against a live database or remote Cloudflare D1.
- Run one SQLite-backed suite at a time. Concurrent writers can cause SQLite lock timeouts.
- `ui-flow.mjs`, `perms-test.mjs`, and `full-chain.mjs` assume the fresh demo seed and its IDs. Reset and reseed before a complete run.
- Run `full-chain.mjs` last because it creates GRNs, sales, receipts, a booking, a conversion, and a void.

## 1. Fresh automated run

From the repository root:

```bash
export DATABASE_URL="file:$PWD/prisma/ams-test.db"
npx prisma db push --force-reset
npx tsx prisma/seed.ts

npx tsx scripts/verify.mjs
npx tsx scripts/fifo-test.mjs
npx tsx scripts/accounting-test.mjs
```

Expected results:

| Suite | Expected |
|---|---:|
| `verify.mjs` | 19 passed, 0 failed |
| `fifo-test.mjs` | 12 passed, 0 failed |
| `accounting-test.mjs` | 29 passed, 0 failed |

Start the app against the same database:

```bash
DATABASE_URL="file:$PWD/prisma/ams-test.db" npm run dev
```

In a second terminal:

```bash
npx tsx scripts/ui-flow.mjs
npx tsx scripts/perms-test.mjs
DATABASE_URL="file:$PWD/prisma/ams-test.db" npx tsx scripts/full-chain.mjs
```

Expected results:

| Suite | Expected |
|---|---:|
| `ui-flow.mjs` | 14 passed, 0 failed |
| `perms-test.mjs` | 11 passed, 0 failed |
| `full-chain.mjs` | 53 passed, 0 failed |

Finally, rerun the invariant check after the mutating end-to-end chain:

```bash
DATABASE_URL="file:$PWD/prisma/ams-test.db" npx tsx scripts/verify.mjs
```

Static and production-build checks:

```bash
npx tsc --noEmit --pretty false --incremental false
DATABASE_URL="file:$PWD/prisma/ams-test.db" npm run build
```

## 2. Demo logins

| User | Password | Purpose |
|---|---|---|
| `admin` | `admin123` | ROOT access to every module |
| `counter` | `counter123` | Restricted counter user |

Change or remove these accounts before using seeded data outside a test environment.

## 3. First-run setup test

Use a second empty database so the seeded test database remains intact:

```bash
export DATABASE_URL="file:$PWD/prisma/ams-setup-test.db"
npx prisma db push --force-reset
DATABASE_URL="file:$PWD/prisma/ams-setup-test.db" npm run dev
```

Then verify:

1. `/setup` opens when no user exists.
2. Creating the ROOT account stores a bcrypt password hash, not the plain password.
3. The new ROOT account can sign in and open the dashboard.
4. `/setup` can no longer create another first-run administrator.
5. An incorrect password is rejected.

## 4. Manual business-flow checklist

Sign in as `admin` and exercise these flows in order.

### GRN / purchase receipt

1. Open **Purchases → New GRN**.
2. Receive a material with a capitalised freight or landed charge.
3. Confirm stock increases by the received quantity.
4. Confirm the FIFO layer includes the allocated landed cost.
5. Confirm supplier payable increases by goods plus supplier-billed landed charges.
6. Confirm no supplier cash payment is posted merely by receiving the GRN.

### Sale and receipt

1. Post a cash sale and confirm cash increases by the bill total.
2. Post a credit sale and confirm no cash moves.
3. Confirm stock falls at FIFO cost, not selling price.
4. Post a partial receipt against the credit bill.
5. Confirm bill due falls by the receipt and the client ledger falls by the same amount exactly once.
6. Confirm `paidNowPaisa + duePaisa = totalPaisa` remains true.

### Booking

1. Create a booking with an advance.
2. Confirm cash increases, no stock moves, and no sale revenue is recognised.
3. Deliver part of the booking through **Sales → New sale → Booking delivery**.
4. Confirm stock falls, a booking allocation is written, and progress is shown per material.
5. Complete the delivery and confirm the booking closes.
6. On a separate undelivered booking, cancel it and confirm the advance is refunded once.

### Return

1. Record a return with credit only.
2. Confirm stock is restored and client receivable is reduced.
3. Confirm no cash is paid out.
4. Record a separate return with a cash refund.
5. Confirm both the return credit and the refund are posted as separate effects.
6. Open the return from the client ledger or money register and confirm `/returns?open=<id>` shows its detail card.
7. Confirm the client statement closing balance matches the client KPI after the return.

### Cement conversion

1. Convert 5 bags of 50 kg cement.
2. Confirm 250 kg is produced.
3. Confirm conversion cost in equals conversion cost out.

### Void

1. Void an ordinary sale.
2. Confirm stock is restored and related money postings are voided.
3. Repeat the void and confirm the second attempt is refused with no additional reversal.

### Permissions and disclosure

1. Sign in as `counter`.
2. Confirm allowed counter screens open.
3. Confirm `/admin/users`, `/admin/governance`, `/admin/masters`, and the loans module are blocked.
4. Sign out and open a public bill QR link and public client ledger link.
5. Confirm both public pages render without a session.

### Reports

1. Open the dashboard, client ledger, supplier ledger, stock movements, P&L, and registers.
2. Confirm figures agree with the documents created above.
3. Confirm voided documents remain visible but no longer affect live balances or stock.

## 5. Premium UI regression

At 1440px, 768px, and 390px viewport widths—and once at an ultra-wide/zoomed-out size—verify:

1. The dashboard, sales register, clients list, login, setup, and access-restricted page have no horizontal page overflow.
2. At an ultra-wide/zoomed-out viewport (for example 6400 × 3600 CSS pixels), the sidebar and main content share the same top edge; the dashboard must not begin below a full-height sidebar.
3. The desktop sidebar collapses to an icon rail and remembers the choice after reload.
4. `Ctrl/Cmd + K` opens navigation search and Enter opens the selected page.
5. The mobile drawer and bottom navigation open the correct routes.
6. Password visibility controls work without changing the submitted value.
7. Loading skeletons, empty states, badges, and the access-restricted screen remain legible.
8. English and Urdu bills still print without navigation or action controls.
9. Fonts and icons load from the application origin; no external asset request is required.

The permissions harness accepts either an HTTP redirect or a streamed `no-access` page because the
loading boundary can send the shell before the server guard redirects.

## 6. Cloudflare D1 transactions

Cloudflare D1 has no interactive `BEGIN`/`COMMIT`. The app runs every `prisma.$transaction`
callback through an atomic transaction layer instead:

- `lib/batch-adapter.ts` buffers the write SQL Prisma compiles and commits the whole group with
  one D1 `batch()` — all statements succeed or none do.
- `lib/synthetic-tx.ts` gives the callback a transaction client that reads committed state with
  the buffered writes overlaid in memory (read-your-writes), and allocates primary keys up front
  so child rows can reference parents before the batch runs.

The same layer runs on local SQLite (via a libsql batch), so the accounting suites exercise the
production code path everywhere. `scripts/d1-atomic-test.mjs` (40 checks) covers the layer itself
against both a libsql backend and a fake D1 binding.

To run the full business chain against the real D1 runtime:

```bash
npx wrangler d1 migrations apply ams-nxt-js --local
DATABASE_URL="file:$(find .wrangler/state -name '*.sqlite' | head -1)" npx tsx prisma/seed.ts
npm run build && npx wrangler dev --port 3000   # terminal 1
DATABASE_URL="file:$(find .wrangler/state -name '*.sqlite' | head -1)" npx tsx scripts/full-chain.mjs  # terminal 2
```

Nested relation writes (`create` with `items: { create: ... }`) are not supported by the batch
model — create related rows as separate statements inside the transaction callback.
