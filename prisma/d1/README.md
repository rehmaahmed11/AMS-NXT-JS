# Cloudflare D1 setup

The Worker uses the `DB` D1 binding declared in `wrangler.toml`.

## One-time setup

Authenticate Wrangler with an account that can create D1 databases, then run:

```bash
npm run db:d1:setup
```

This command:

1. Creates the `ams-nxt-js` D1 database.
2. Writes its UUID into `wrangler.toml`.
3. Applies `0001_init.sql` to the remote database.

If the database already exists, copy its UUID from the Cloudflare dashboard into the `database_id` field instead of running the create step, then run:

```bash
npm run db:d1:migrate
```

Configure the production session-signing secret once with Wrangler (do not commit the value):

```bash
npx wrangler secret put SESSION_SECRET
```

For local development against D1:

```bash
npm run db:d1:migrate:local
npm run preview:cf
```

## Transaction limitation

Cloudflare D1 does not support interactive transactions. The application uses interactive Prisma transactions for accounting writes, so `lib/db.ts` blocks `prisma.$transaction()` in the Workers runtime rather than silently executing non-atomic statements.

Reads, authentication, setup, and non-transactional writes can use D1. Transactional accounting actions must be refactored to atomic D1 batches or moved to a transaction-capable database before they are enabled in production.
