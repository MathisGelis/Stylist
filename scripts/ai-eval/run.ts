/**
 * Banc d'essai des modèles de vision (à lancer sur la machine hôte).
 *
 *   npm run ai:eval -- --model qwen3-vl:8b
 *
 * Données : scripts/ai-eval/dataset/ contient des photos (jpg/png/webp) et un fichier
 * ground-truth.json : { "photo.jpg": { category, subcategory, pattern, fit?, formality, seasons: [...] } }
 */
import fs from "node:fs";
import path from "node:path";
import { OllamaProvider } from "../../src/modules/ai/ollama";
import { storeImageForEval } from "./prepare";
import { extractColors } from "../../src/modules/colors/extract";
import { CATEGORIES, FITS, PATTERNS, SEASONS, SUBCATEGORIES, type Category } from "../../src/modules/garments/constants";

type Truth = { category: string; subcategory: string; pattern: string; fit?: string | null; formality: number; seasons: string[] };

const args = process.argv.slice(2);
const arg = (name: string, fallback?: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};

const model = arg("model", process.env.AI_MODEL ?? "qwen3-vl:8b")!;
const url = arg("url", process.env.OLLAMA_URL ?? "http://127.0.0.1:11434")!;
const dir = path.resolve(arg("dir", "scripts/ai-eval/dataset")!);
const truthFile = path.join(dir, "ground-truth.json");

if (!fs.existsSync(truthFile)) {
  console.error(`Fichier manquant : ${truthFile}\nVoir l'en-tête de scripts/ai-eval/run.ts.`);
  process.exit(1);
}

const truth = JSON.parse(fs.readFileSync(truthFile, "utf8")) as Record<string, Truth>;
// Validation du fichier de référence AVANT de solliciter le modèle : une faute de frappe fausserait tout le rapport.
const problems: string[] = [];
const onDisk = new Set(fs.readdirSync(dir));
for (const [file, t] of Object.entries(truth)) {
  const err = (m: string) => problems.push(`${file} : ${m}`);
  if (!onDisk.has(file)) { err("photo introuvable dans le dossier"); continue; }
  if (!(t.category in CATEGORIES)) { err(`catégorie invalide ou vide (« ${t.category} »). Valeurs : ${Object.keys(CATEGORIES).join(", ")}`); continue; }
  if (!(t.subcategory in SUBCATEGORIES[t.category as Category])) err(`type invalide pour « ${t.category} » (« ${t.subcategory} »). Valeurs : ${Object.keys(SUBCATEGORIES[t.category as Category]).join(", ")}`);
  if (!(t.pattern in PATTERNS)) err(`motif invalide (« ${t.pattern} »). Valeurs : ${Object.keys(PATTERNS).join(", ")}`);
  if (t.fit != null && !(t.fit in FITS)) err(`coupe invalide (« ${t.fit} »). Valeurs : ${Object.keys(FITS).join(", ")}`);
  if (!Number.isInteger(t.formality) || t.formality < 1 || t.formality > 5) err("formality doit être un entier de 1 à 5");
  if (!Array.isArray(t.seasons) || t.seasons.length === 0 || t.seasons.some((x) => !(x in SEASONS))) err(`seasons doit contenir au moins une valeur parmi : ${Object.keys(SEASONS).join(", ")}`);
}
const untracked = [...onDisk].filter((f) => /\.(jpe?g|png|webp)$/i.test(f) && !(f in truth));
if (untracked.length > 0) console.warn(`⚠ Photos sans entrée dans ground-truth.json (ignorées) : ${untracked.join(", ")}\n  Lance « npm run ai:eval:init » pour les ajouter.`);
if (problems.length > 0) {
  console.error(`\nground-truth.json contient ${problems.length} erreur(s) :\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
if (Object.keys(truth).length < 20) console.warn(`⚠ Seulement ${Object.keys(truth).length} photos : les pourcentages seront peu fiables (viser 25 à 30).`);

const provider = new OllamaProvider({ url, model, timeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 240_000) });

const health = await provider.health();
if (!health.ok) {
  console.error(`Ollama indisponible : ${health.detail}`);
  process.exit(1);
}

const hits = { valid: 0, category: 0, subcategory: 0, pattern: 0, formality: 0, seasonsF1: 0 };
const latencies: number[] = [];
let n = 0;

for (const [file, t] of Object.entries(truth)) {
  const src = path.join(dir, file);
  if (!fs.existsSync(src)) continue;
  n++;
  const aiImage = await storeImageForEval(src);
  const measuredColors = await extractColors(aiImage);
  const t0 = Date.now();
  try {
    const { result } = await provider.analyzeGarment({ imagePath: aiImage, measuredColors });
    latencies.push(Date.now() - t0);
    hits.valid++;
    if (result.category === t.category) hits.category++;
    if (result.subcategory === t.subcategory) hits.subcategory++;
    if (result.pattern === t.pattern) hits.pattern++;
    if (Math.abs(result.formality - t.formality) <= 1) hits.formality++;
    const inter = result.seasons.filter((s) => t.seasons.includes(s)).length;
    const p = inter / result.seasons.length, r = inter / t.seasons.length;
    hits.seasonsF1 += p + r === 0 ? 0 : (2 * p * r) / (p + r);
    const gaps = [
      result.category !== t.category || result.subcategory !== t.subcategory ? `type ${t.category}/${t.subcategory}` : "",
      result.pattern !== t.pattern ? `motif ${t.pattern}` : "",
    ].filter(Boolean);
    console.log(`${gaps.length ? "≈" : "✓"} ${file}  ${result.category}/${result.subcategory}/${result.pattern}  ${latencies.at(-1)} ms${gaps.length ? `   ≠ attendu : ${gaps.join(", ")}` : ""}`);
  } catch (e) {
    latencies.push(Date.now() - t0);
    console.log(`✗ ${file}  ${(e as Error).message.slice(0, 120)}`);
  }
}

const pct = (x: number) => `${((100 * x) / Math.max(n, 1)).toFixed(0)} %`;
const sorted = [...latencies].sort((a, b) => a - b);
const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;

console.log(`\nModèle : ${model}   Photos : ${n}`);
console.log(`JSON valide        ${pct(hits.valid)}`);
console.log(`Catégorie          ${pct(hits.category)}   (cible ≥ 90 %)`);
console.log(`Sous-catégorie     ${pct(hits.subcategory)}   (cible ≥ 75 %)`);
console.log(`Motif              ${pct(hits.pattern)}   (cible ≥ 75 %)`);
console.log(`Formalité ±1       ${pct(hits.formality)}`);
console.log(`Saisons (F1)       ${pct(hits.seasonsF1)}`);
console.log(`Latence p50 / p95  ${q(0.5)} ms / ${q(0.95)} ms`);
console.log(`\nRelever aussi la mémoire pendant le test :  ollama ps`);
