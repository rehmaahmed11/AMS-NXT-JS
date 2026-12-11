import { PrismaClient } from "@prisma/client";
import { createAtomicAdapterFactory } from "./batch-adapter";
import { createLocalClient } from "./prisma-client";
import { wrapAtomicClient } from "./synthetic-tx";

declare global {
  interface CloudflareEnv {
    DB?: import("@cloudflare/workers-types").D1Database;
  }
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaD1?: Promise<PrismaClient>;
};

const cloudflareContextSymbol = Symbol.for("__cloudflare-context__");

function isCloudflareRuntime() {
  return Boolean((globalThis as unknown as Record<symbol, unknown>)[cloudflareContextSymbol]);
}

function createLocalPrisma() {
  return createLocalClient();
}

async function createD1Prisma() {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env } = await getCloudflareContext();

  if (!env.DB) {
    throw new Error(
      "Cloudflare D1 binding 'DB' is missing. Configure [[d1_databases]] in wrangler.toml and apply prisma/d1 migrations.",
    );
  }

  return wrapAtomicClient(
    new PrismaClient({
      adapter: createAtomicAdapterFactory({ kind: "d1", db: env.DB }) as never,
      log: ["error"],
    }),
  );
}

async function getPrismaClient() {
  if (!isCloudflareRuntime()) {
    globalForPrisma.prisma ??= createLocalPrisma();
    return globalForPrisma.prisma;
  }

  globalForPrisma.prismaD1 ??= createD1Prisma().catch((error) => {
    globalForPrisma.prismaD1 = undefined;
    throw error;
  });

  return globalForPrisma.prismaD1;
}

function createModelProxy(getClient: () => Promise<PrismaClient>, model: string) {
  return new Proxy(
    {},
    {
      get(_target, method) {
        if (typeof method !== "string") return undefined;

        return async (...args: unknown[]) => {
          const client = await getClient();
          const delegate = (client as unknown as Record<string, Record<string, (...args: unknown[]) => unknown>>)[model];
          const operation = delegate?.[method];

          if (typeof operation !== "function") {
            throw new Error(`Prisma operation '${model}.${method}' is not available.`);
          }

          return operation.apply(delegate, args);
        };
      },
    },
  );
}

const prismaProxy = new Proxy({} as PrismaClient, {
  get(_target, property) {
    if (property === "then") return undefined;

    if (property === "$transaction") {
      // Both runtimes use the atomic transaction layer (synthetic client over
      // a batch-atomic adapter), so interactive callbacks are safe everywhere.
      return async (...args: unknown[]) => {
        const client = await getPrismaClient();
        const transaction = client.$transaction as unknown as (...args: unknown[]) => unknown;
        return transaction.apply(client, args);
      };
    }

    if (typeof property === "string" && property.startsWith("$")) {
      return async (...args: unknown[]) => {
        const client = await getPrismaClient();
        const value = (client as unknown as Record<string, unknown>)[property];
        if (typeof value === "function") return value.apply(client, args);
        return value;
      };
    }

    if (typeof property === "string") return createModelProxy(getPrismaClient, property);
    return undefined;
  },
});

export const prisma = prismaProxy;
