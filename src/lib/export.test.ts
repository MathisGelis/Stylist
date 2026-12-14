import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertSafeEntries, createExport, restoreExport } from "./export";

let root: string;
const mk = (...p: string[]) => path.join(root, ...p);

function makeDb(file: string, users: string[]) {
  const db = new Database(file);
  db.exec("CREATE TABLE User (id TEXT PRIMARY KEY, name TEXT)");
  for (const [i, n] of users.entries()) db.prepare("INSERT INTO User VALUES (?, ?)").run(`u${i}`, n);
  db.close();
}

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "stylist-exp-"));
  fs.mkdirSync(mk("src-data", "images", "original"), { recursive: true });
  fs.writeFileSync(mk("src-data", "images", "original", "a.jpg"), "photo-a");
  fs.writeFileSync(mk("src-data", "images", "thumb.webp"), "thumb");
  makeDb(mk("src-data", "stylist.db"), ["Alex", "Camille"]);
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe("export / restauration", () => {
  it("exporte base et photos, sans arrêter la base", async () => {
    const res = await createExport({ dbFile: mk("src-data", "stylist.db"), dataDir: mk("src-data"), outFile: mk("out", "e.tar.gz") });
    expect(res.bytes).toBeGreaterThan(100);
    const list = spawnSync("tar", ["-tzf", res.file], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
    expect(list).toEqual(expect.arrayContaining(["stylist.db", "manifest.json", "images/original/a.jpg"]));
  });

  it("restaure sur une machine vierge", async () => {
    const r = await restoreExport({ archive: mk("out", "e.tar.gz"), dataDir: mk("fresh") });
    expect(r.backupDir).toBeNull();
    const db = new Database(mk("fresh", "stylist.db"), { readonly: true });
    expect(db.prepare("SELECT name FROM User ORDER BY name").all()).toEqual([{ name: "Alex" }, { name: "Camille" }]);
    db.close();
    expect(fs.readFileSync(mk("fresh", "images", "original", "a.jpg"), "utf8")).toBe("photo-a");
  });

  it("met l'existant de côté au lieu de l'écraser", async () => {
    fs.mkdirSync(mk("live", "images"), { recursive: true });
    fs.writeFileSync(mk("live", "images", "old.jpg"), "old");
    makeDb(mk("live", "stylist.db"), ["Ancien"]);
    const r = await restoreExport({ archive: mk("out", "e.tar.gz"), dataDir: mk("live") });
    expect(r.backupDir).toBeTruthy();
    expect(fs.readFileSync(path.join(r.backupDir!, "images", "old.jpg"), "utf8")).toBe("old");
    const prev = new Database(path.join(r.backupDir!, "stylist.db"), { readonly: true });
    expect(prev.prepare("SELECT name FROM User").all()).toEqual([{ name: "Ancien" }]);
    prev.close();
    expect(fs.existsSync(mk("live", "images", "old.jpg"))).toBe(false);
  });

  it("refuse une archive sans base, ou une base qui n'est pas celle de Stylist", async () => {
    fs.mkdirSync(mk("bad"), { recursive: true });
    fs.writeFileSync(mk("bad", "x.txt"), "x");
    spawnSync("tar", ["-czf", mk("bad.tar.gz"), "-C", mk("bad"), "x.txt"]);
    await expect(restoreExport({ archive: mk("bad.tar.gz"), dataDir: mk("t1") })).rejects.toThrow(/stylist\.db est absent/);

    const other = new Database(mk("bad", "stylist.db"));
    other.exec("CREATE TABLE Foo (id INTEGER)");
    other.close();
    spawnSync("tar", ["-czf", mk("other.tar.gz"), "-C", mk("bad"), "stylist.db"]);
    await expect(restoreExport({ archive: mk("other.tar.gz"), dataDir: mk("t2") })).rejects.toThrow(/pas une base Stylist/);
    expect(fs.existsSync(mk("t2", "stylist.db"))).toBe(false);
  });

  it("refuse les chemins dangereux", () => {
    expect(() => assertSafeEntries(["stylist.db", "images/a.jpg"])).not.toThrow();
    expect(() => assertSafeEntries(["../evil"])).toThrow(/dangereuse/);
    expect(() => assertSafeEntries(["/etc/passwd"])).toThrow(/dangereuse/);
    expect(() => assertSafeEntries(["images/../../x"])).toThrow(/dangereuse/);
  });
});
