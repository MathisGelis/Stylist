/**
 * Restaure une archive créée par `npm run export`. À lancer SERVICE ARRÊTÉ :
 *   sudo systemctl stop stylist
 *   npm run restore -- chemin/vers/stylist-AAAAMMJJ-HHMM.tar.gz
 *   sudo systemctl start stylist
 * L'existant n'est jamais supprimé : il est déplacé dans data/previous-<date>.
 */
import "dotenv/config";
import path from "node:path";
import { restoreExport } from "../src/lib/export";

const archive = process.argv[2];
if (!archive) {
  console.error("Usage : npm run restore -- <archive.tar.gz>");
  process.exit(1);
}
const res = await restoreExport({ archive: path.resolve(archive), dataDir: path.resolve(process.env.DATA_DIR ?? "./data") });
console.log("Restauration terminée.");
if (res.backupDir) console.log(`Données précédentes conservées dans : ${res.backupDir}`);
