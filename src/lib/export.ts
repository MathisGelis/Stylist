import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} a échoué (${code}) : ${err.trim()}`))));
  });
}

/** Refuse toute entrée absolue ou sortant du dossier (archive piégée). */
export function assertSafeEntries(entries: string[]): void {
  for (const e of entries) {
    const parts = e.split("/");
    if (e.startsWith("/") || parts.includes("..") || e.includes("\0")) throw new Error(`Archive refusée : entrée dangereuse « ${e} ».`);
  }
}

export type ExportResult = { file: string; bytes: number };

/**
 * Archive complète (.tar.gz) : copie cohérente de la base SQLite (API de sauvegarde, sans arrêter le service)
 * et dossier d'images. Contient aussi un manifeste.
 */
export async function createExport(opts: { dbFile: string; dataDir: string; outFile: string }): Promise<ExportResult> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stylist-export-"));
  try {
    const src = new Database(opts.dbFile, { readonly: true });
    try {
      await src.backup(path.join(tmp, "stylist.db"));
    } finally {
      src.close();
    }
    const imagesDir = path.join(opts.dataDir, "images");
    const hasImages = fs.existsSync(imagesDir);
    fs.writeFileSync(path.join(tmp, "manifest.json"), JSON.stringify({ app: "stylist", createdAt: new Date().toISOString(), images: hasImages }, null, 2));

    fs.mkdirSync(path.dirname(path.resolve(opts.outFile)), { recursive: true });
    const args = ["-czf", path.resolve(opts.outFile), "-C", tmp, "stylist.db", "manifest.json"];
    if (hasImages) args.push("-C", opts.dataDir, "images");
    await run("tar", args);
    return { file: path.resolve(opts.outFile), bytes: fs.statSync(opts.outFile).size };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export type RestoreResult = { backupDir: string | null };

/**
 * Restaure une archive dans `dataDir`. L'archive est d'abord validée (chemins sûrs, base lisible et intègre) puis
 * l'existant est mis de côté (jamais supprimé) dans `<dataDir>/previous-<horodatage>`.
 * À lancer service arrêté.
 */
export async function restoreExport(opts: { archive: string; dataDir: string }): Promise<RestoreResult> {
  const listing = (await run("tar", ["-tzf", opts.archive])).split("\n").filter(Boolean);
  assertSafeEntries(listing);
  if (!listing.includes("stylist.db")) throw new Error("Archive invalide : stylist.db est absent.");

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stylist-restore-"));
  try {
    await run("tar", ["-xzf", opts.archive, "-C", tmp, "--no-same-owner"]);
    const check = new Database(path.join(tmp, "stylist.db"), { readonly: true });
    try {
      const integrity = check.pragma("integrity_check", { simple: true });
      if (integrity !== "ok") throw new Error(`Base corrompue : ${String(integrity)}`);
      if (!check.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='User'").get()) throw new Error("Cette base n'est pas une base Stylist.");
    } finally {
      check.close();
    }

    fs.mkdirSync(opts.dataDir, { recursive: true });
    let backupDir: string | null = null;
    const existing = ["stylist.db", "stylist.db-wal", "stylist.db-shm", "images"].filter((n) => fs.existsSync(path.join(opts.dataDir, n)));
    if (existing.length > 0) {
      backupDir = path.join(opts.dataDir, `previous-${new Date().toISOString().replace(/[:.]/g, "-")}`);
      fs.mkdirSync(backupDir);
      for (const n of existing) fs.renameSync(path.join(opts.dataDir, n), path.join(backupDir, n));
    }
    fs.copyFileSync(path.join(tmp, "stylist.db"), path.join(opts.dataDir, "stylist.db"));
    if (fs.existsSync(path.join(tmp, "images"))) fs.cpSync(path.join(tmp, "images"), path.join(opts.dataDir, "images"), { recursive: true });
    return { backupDir };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
