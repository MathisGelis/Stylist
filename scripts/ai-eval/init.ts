/**
 * Prépare le fichier de référence du banc d'essai à partir des photos déposées dans le dossier.
 *   npm run ai:eval:init
 * Crée (ou complète) scripts/ai-eval/dataset/ground-truth.json avec une entrée par photo, à remplir à la main.
 */
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.argv[2] ?? "scripts/ai-eval/dataset");
const file = path.join(dir, "ground-truth.json");
if (!fs.existsSync(dir)) {
  console.error(`Dossier introuvable : ${dir}`);
  process.exit(1);
}

const all = fs.readdirSync(dir);
const photos = all.filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
const heic = all.filter((f) => /\.(heic|heif)$/i.test(f));
if (heic.length > 0) console.warn(`⚠ Fichiers HEIC ignorés (non pris en charge) : ${heic.join(", ")}\n  Exporte-les en JPEG, ou règle l'iPhone sur « Le plus compatible ».`);

const truth: Record<string, unknown> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
let added = 0;
for (const p of photos) {
  if (p in truth) continue;
  truth[p] = { category: "", subcategory: "", pattern: "solid", fit: null, formality: 3, seasons: [] };
  added++;
}
fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(truth).sort(([a], [b]) => a.localeCompare(b))), null, 2) + "\n");
console.log(`${photos.length} photo(s) dans le dossier, ${added} entrée(s) ajoutée(s) dans ${file}.`);
console.log("Remplis maintenant « category » et « subcategory » (obligatoires) pour chaque photo, puis ajuste le reste.");
