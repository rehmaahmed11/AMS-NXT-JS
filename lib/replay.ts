import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export const REPLAY_WINDOW_MS = 5 * 60_000;

/** Canonical payload fingerprint; framework action ids and CSRF tokens are transport data. */
export function payloadHash(fd: FormData): string {
  const entries = [...fd.entries()]
    .filter(([key]) => !key.startsWith("$ACTION") && key !== "_csrf")
    .map(([key, value]) => [key, typeof value === "string" ? value : value.name] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  return createHash("sha256").update(JSON.stringify(entries)).digest("hex");
}

type ReplayClient = Prisma.TransactionClient | typeof prisma;

/**
 * Look up a recent duplicate and retire expired rows inside the caller's transaction.
 * Replacing rather than deleting keeps one reusable slot per user/scope/payload.
 */
export async function priorReplay(
  client: ReplayClient,
  username: string,
  scope: string,
  hash: string,
) {
  const row = await client.requestReplay.findUnique({
    where: { username_scope_payloadHash: { username, scope, payloadHash: hash } },
  });
  if (!row) return null;
  if (Date.now() - row.createdAt.getTime() < REPLAY_WINDOW_MS) return row;
  await client.requestReplay.delete({
    where: { username_scope_payloadHash: { username, scope, payloadHash: hash } },
  });
  return null;
}
