/**
 * Prépare un échantillon du jeu public « Fashion Product Images » (Kaggle) pour le banc d'essai.
 *
 *   npm run ai:eval:public -- --csv ~/Téléchargements/fashion/styles.csv --images ~/Téléchargements/fashion/images --n 36
 *
 * Crée scripts/ai-eval/dataset-public/ (photos copiées + ground-truth.json). Seuls la catégorie et le type de pièce
 * sont notés : ce sont des photos de catalogue, donc le motif, l'habillé et les saisons ne sont pas comparables.
 * Option : --out <dossier>, --seed <entier>.
 */
import fs from "node:fs";
import path from "node:path";
import { buildPublicSample, parseCsv } from "./public-lib";

const args = process.argv.slice(2);
const arg = (name: string, fallback?: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};

const csv = arg("csv");
const images = arg("images");
if (!csv || !images) {
  console.error("Usage : npm run ai:eval:public -- --csv <styles.csv> --images <dossier d'images> [--n 36] [--out dossier] [--seed 1]");
  process.exit(1);
}
const out = path.resolve(arg("out", "scripts/ai-eval/dataset-public")!);
const n = Number(arg("n", "36"));

const rows = parseCsv(fs.readFileSync(path.resolve(csv), "utf8"));
const sample = buildPublicSample(rows, { n, seed: Number(arg("seed", "1")), imageExists: (f) => fs.existsSync(path.join(path.resolve(images), f)) });

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const file of Object.keys(sample.truth)) fs.copyFileSync(path.join(path.resolve(images), file), path.join(out, file));
fs.writeFileSync(path.join(out, "ground-truth.json"), JSON.stringify(sample.truth, null, 2) + "\n");

console.log(`${Object.keys(sample.truth).length} photos copiées dans ${out}`);
console.log(`Ignorées : ${sample.skipped.unmapped} lignes de types non pris en charge, ${sample.skipped.missingImage} images absentes.`);
console.log("Répartition :", Object.entries(sample.perGroup).map(([k, v]) => `${k}=${v}`).join("  "));
if (Object.keys(sample.truth).length < n) console.warn(`⚠ Seulement ${Object.keys(sample.truth).length} photos sur ${n} demandées : vérifie le dossier d'images.`);
