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
    console.log(`✓ ${file}  ${result.category}/${result.subcategory}  ${latencies.at(-1)} ms`);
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
