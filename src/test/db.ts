import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { createDb } from "@/lib/db";

/** Base SQLite temporaire avec toutes les migrations Prisma appliquées. */
export async function createTestDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stylist-test-"));
  const file = path.join(dir, "test.db");
  const raw = new Database(file);
  raw.pragma("foreign_keys = ON");
  const migrationsDir = path.resolve("prisma/migrations");
  for (const name of fs.readdirSync(migrationsDir).sort()) {
    const sql = path.join(migrationsDir, name, "migration.sql");
    if (fs.existsSync(sql)) raw.exec(fs.readFileSync(sql, "utf8"));
  }
  raw.close();
  const db = createDb(`file:${file}`);
  await db.$queryRawUnsafe("PRAGMA foreign_keys = ON");
  return {
    db,
    dir,
    async cleanup() {
      await db.$disconnect();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
