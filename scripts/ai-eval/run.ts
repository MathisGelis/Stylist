/**
 * Banc d'essai des modèles de vision (à lancer sur la machine hôte).
 *
 *   npm run ai:eval -- --model qwen3-vl:4b
 *   npm run ai:eval -- --model qwen3-vl:4b --dir scripts/ai-eval/dataset-public
 *
 * Données : un dossier de photos (jpg/png/webp) et un fichier ground-truth.json :
 *   { "photo.jpg": { "category": "top", "subcategory": "sweater", "pattern": "solid", "formality": 3, "seasons": ["winter"] } }
 * Seule « category » est obligatoire : les champs absents ne sont simplement pas notés.
 * Options : --model, --dir, --url, --max <n> (limite le nombre de photos).
 */
import fs from "node:fs";
import path from "node:path";
import { OllamaProvider } from "../../src/modules/ai/ollama";
import { extractColors } from "../../src/modules/colors/extract";
import { Tally, scorePrediction, validateTruth, type Truth } from "./lib";
import { storeImageForEval } from "./prepare";

const args = process.argv.slice(2);
const arg = (name: string, fallback?: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};

const model = arg("model", process.env.AI_MODEL ?? "qwen3-vl:8b")!;
const url = arg("url", process.env.OLLAMA_URL ?? "http://127.0.0.1:11434")!;
const dir = path.resolve(arg("dir", "scripts/ai-eval/dataset")!);
const max = Number(arg("max", "0")) || Infinity;
const truthFile = path.join(dir, "ground-truth.json");

if (!fs.existsSync(truthFile)) {
  console.error(`Fichier manquant : ${truthFile}\nVoir l'en-tête de scripts/ai-eval/run.ts.`);
  process.exit(1);
}

const truth = JSON.parse(fs.readFileSync(truthFile, "utf8")) as Record<string, Truth>;
// Validation du fichier de référence AVANT de solliciter le modèle : une faute de frappe fausserait tout le rapport.
const onDisk = new Set(fs.readdirSync(dir));
const problems = validateTruth(truth, onDisk);
const untracked = [...onDisk].filter((f) => /\.(jpe?g|png|webp)$/i.test(f) && !(f in truth));
if (untracked.length > 0) console.warn(`⚠ Photos sans entrée dans ground-truth.json (ignorées) : ${untracked.slice(0, 8).join(", ")}${untracked.length > 8 ? "…" : ""}\n  Lance « npm run ai:eval:init » pour les ajouter.`);
if (problems.length > 0) {
  console.error(`\nground-truth.json contient ${problems.length} erreur(s) :\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
const entries = Object.entries(truth).slice(0, max);
if (entries.length < 20) console.warn(`⚠ Seulement ${entries.length} photos : les pourcentages seront peu fiables (viser 25 à 30).`);

const provider = new OllamaProvider({ url, model, timeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 240_000) });
const health = await provider.health();
if (!health.ok) {
  console.error(`Ollama indisponible : ${health.detail}`);
  process.exit(1);
}

const tally = new Tally();
const latencies: number[] = [];
let n = 0;

for (const [file, t] of entries) {
  n++;
  const aiImage = await storeImageForEval(path.join(dir, file));
  const measuredColors = await extractColors(aiImage);
  const t0 = Date.now();
  try {
    const { result } = await provider.analyzeGarment({ imagePath: aiImage, measuredColors });
    latencies.push(Date.now() - t0);
    tally.add("valid", 1);
    const o = scorePrediction(result, t);
    tally.add("category", o.category);
    tally.add("subcategory", o.subcategory);
    tally.add("pattern", o.pattern);
    tally.add("formality", o.formality);
    tally.add("seasons", o.seasonsF1);
    const gaps = [
      !o.category || o.subcategory === false ? `type ${t.category}/${t.subcategory ?? "?"}` : "",
      o.pattern === false ? `motif ${t.pattern}` : "",
    ].filter(Boolean);
    console.log(`${gaps.length ? "≈" : "✓"} ${file}  ${result.category}/${result.subcategory}/${result.pattern}  ${latencies.at(-1)} ms${gaps.length ? `   ≠ attendu : ${gaps.join(", ")}` : ""}`);
  } catch (e) {
    latencies.push(Date.now() - t0);
    tally.add("valid", 0);
    console.log(`✗ ${file}  ${(e as Error).message.slice(0, 120)}`);
  }
}

const sorted = [...latencies].sort((a, b) => a - b);
const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;

console.log(`\nModèle : ${model}   Photos : ${n}   Dossier : ${path.basename(dir)}`);
console.log(`JSON valide        ${tally.pct("valid")}`);
console.log(`Catégorie          ${tally.pct("category")}   (cible ≥ 90 %)`);
console.log(`Sous-catégorie     ${tally.pct("subcategory")}   (cible ≥ 75 %)`);
console.log(`Motif              ${tally.pct("pattern")}   (cible ≥ 75 %)`);
console.log(`Formalité ±1       ${tally.pct("formality")}`);
console.log(`Saisons (F1)       ${tally.pct("seasons")}`);
console.log(`Latence p50 / p95  ${q(0.5)} ms / ${q(0.95)} ms`);
console.log(`\n(entre parenthèses : nombre de photos notées pour ce champ)`);
console.log(`Relever aussi la mémoire pendant le test :  ollama ps`);
