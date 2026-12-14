/**
 * Export complet (base + photos) en une archive .tar.gz.
 *   npm run export                 → data/exports/stylist-AAAAMMJJ-HHMM.tar.gz
 *   npm run export -- chemin.tar.gz
 */
import "dotenv/config";
import path from "node:path";
import { createExport } from "../src/lib/export";

const dataDir = path.resolve(process.env.DATA_DIR ?? "./data");
const dbFile = (process.env.DATABASE_URL ?? "file:./data/stylist.db").replace(/^file:/, "");
const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
const out = process.argv[2] ?? path.join(dataDir, "exports", `stylist-${stamp}.tar.gz`);

const res = await createExport({ dbFile: path.resolve(dbFile), dataDir, outFile: out });
console.log(`Export créé : ${res.file} (${(res.bytes / 1_048_576).toFixed(1)} Mo)`);
