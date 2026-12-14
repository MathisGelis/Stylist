import "server-only";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";

export type Db = PrismaClient;

export function createDb(url: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

/** Pragmas appliqués à chaque ouverture : WAL, clés étrangères, délai d'attente. */
export async function applyPragmas(db: PrismaClient): Promise<void> {
  await db.$queryRawUnsafe("PRAGMA journal_mode = WAL");
  await db.$queryRawUnsafe("PRAGMA foreign_keys = ON");
  await db.$queryRawUnsafe("PRAGMA busy_timeout = 5000");
}

const globalForDb = globalThis as unknown as { __db?: PrismaClient };

export function db(): PrismaClient {
  if (!globalForDb.__db) {
    globalForDb.__db = createDb(env().DATABASE_URL);
    void applyPragmas(globalForDb.__db);
  }
  return globalForDb.__db;
}
