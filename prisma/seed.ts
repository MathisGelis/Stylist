/**
 * Données de démonstration (développement uniquement) : 2 profils et des pièces avec images générées.
 * ATTENTION : efface toutes les données existantes de la base ciblée par DATABASE_URL.
 */
import "dotenv/config";
import fs from "node:fs";
import sharp from "sharp";
import { applyPragmas, createDb } from "../src/lib/db";
import { dataDir } from "../src/lib/env";
import { applyGarmentAnalysis } from "../src/modules/garments/analysis";
import { confirmGarment, createGarmentFromUpload, setWearers } from "../src/modules/garments/service";
import { createUser } from "../src/modules/users/service";
import { completeQuestionnaire, saveAnswer } from "../src/modules/profile/service";
import { saveColorAnswers } from "../src/modules/colors/profile-service";
import type { GarmentAnalysisResult } from "../src/modules/ai/schemas";

if (process.env.NODE_ENV === "production") throw new Error("Seed interdit en production.");

const SHAPES: Record<string, string> = {
  top: "M90 60 L130 45 Q150 70 170 45 L210 60 L250 110 L222 130 L205 108 L205 250 L95 250 L95 108 L78 130 L50 110 Z",
  bottom: "M100 40 L200 40 L215 260 L160 260 L150 110 L140 260 L85 260 Z",
  dress: "M115 40 L135 40 Q150 62 165 40 L185 40 L200 120 L235 270 L65 270 L100 120 Z",
  outerwear: "M85 50 L130 38 L150 70 L170 38 L215 50 L262 130 L236 150 L215 120 L222 280 L78 280 L85 120 L64 150 L38 130 Z",
  shoes: "M40 170 Q40 120 90 120 L130 150 L240 160 Q265 165 262 190 L262 205 L40 205 Z",
};

async function photo(shape: keyof typeof SHAPES, color: string): Promise<Buffer> {
  const svg = `<svg width="600" height="750" viewBox="0 0 300 375" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="375" fill="#F2F2F0"/><path d="${SHAPES[shape]}" fill="${color}" transform="translate(0 35)"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}

type Seed = { shape: keyof typeof SHAPES; color: string; owner: 0 | 1; shared?: boolean; fav?: boolean; a: Partial<GarmentAnalysisResult> & Pick<GarmentAnalysisResult, "category" | "subcategory"> };

const base = (over: Seed["a"]): GarmentAnalysisResult => ({
  multiple_items: false, pattern: "solid", fit: "regular", length: null, styles: ["minimalist"], formality: 3, warmth: 3,
  seasons: ["autumn", "winter"], occasions: ["everyday"], color_names: [], material_estimate: null,
  confidence: { category: 0.9, subcategory: 0.8, pattern: 0.9, fit: 0.7, formality: 0.7, warmth: 0.7, seasons: 0.7, occasions: 0.7, styles: 0.7, material: 0.3 },
  ...over,
});

const SEEDS: Seed[] = [
  { shape: "top", color: "#EDE6D6", owner: 0, fav: true, a: { category: "top", subcategory: "sweater", fit: "relaxed", warmth: 4, color_names: ["ecru"] } },
  { shape: "top", color: "#FFFFFF", owner: 0, a: { category: "top", subcategory: "shirt", formality: 4, warmth: 2, seasons: ["spring", "summer", "autumn"], occasions: ["work", "dinner"], styles: ["classic"] } },
  { shape: "top", color: "#1F2A44", owner: 1, a: { category: "top", subcategory: "sweater", warmth: 4, material_estimate: "wool?", confidence: { category: 0.9, subcategory: 0.5, pattern: 0.9, fit: 0.4, formality: 0.5, warmth: 0.6, seasons: 0.7, occasions: 0.7, styles: 0.7, material: 0.3 } } },
  { shape: "top", color: "#C06A4E", owner: 1, a: { category: "top", subcategory: "tshirt", warmth: 1, seasons: ["spring", "summer"], styles: ["casual"] } },
  { shape: "bottom", color: "#3A3A3A", owner: 0, a: { category: "bottom", subcategory: "trousers", formality: 4, occasions: ["work", "dinner"], styles: ["classic"], length: "long" } },
  { shape: "bottom", color: "#4B6A92", owner: 0, a: { category: "bottom", subcategory: "jeans", formality: 2, fit: "slim", length: "long", styles: ["casual"] } },
  { shape: "bottom", color: "#C9AE8A", owner: 1, shared: true, a: { category: "bottom", subcategory: "chinos", formality: 3, seasons: ["spring", "summer", "autumn"], length: "long" } },
  { shape: "dress", color: "#6B1F2B", owner: 1, fav: true, a: { category: "dress", subcategory: "dress", formality: 4, length: "midi", occasions: ["date", "party"], styles: ["romantic", "elegant"], warmth: 2 } },
  { shape: "outerwear", color: "#B98F5E", owner: 0, a: { category: "outerwear", subcategory: "trench", formality: 4, warmth: 3, seasons: ["spring", "autumn"], length: "long", styles: ["classic"] } },
  { shape: "outerwear", color: "#2B2B2B", owner: 1, a: { category: "outerwear", subcategory: "coat", formality: 4, warmth: 5, seasons: ["winter"], length: "long" } },
  { shape: "shoes", color: "#5A3A22", owner: 0, a: { category: "shoes", subcategory: "loafers", formality: 4, warmth: 2, fit: null, seasons: ["spring", "summer", "autumn"], occasions: ["work", "dinner"] } },
  { shape: "top", color: "#1F2A44", owner: 0, a: { category: "top", subcategory: "sweater", warmth: 4, styles: ["classic", "minimalist"] } },
  { shape: "top", color: "#B9D4EE", owner: 0, a: { category: "top", subcategory: "shirt", formality: 4, warmth: 2, styles: ["classic"], seasons: ["spring", "summer", "autumn"], occasions: ["work"] } },
  { shape: "bottom", color: "#1F2A44", owner: 0, a: { category: "bottom", subcategory: "trousers", formality: 4, length: "long", styles: ["classic"], occasions: ["work", "dinner"] } },
  { shape: "outerwear", color: "#2B2B2B", owner: 0, a: { category: "outerwear", subcategory: "coat", formality: 4, warmth: 5, seasons: ["winter"], length: "long", styles: ["classic", "elegant"] } },
  { shape: "shoes", color: "#1C1C1C", owner: 0, a: { category: "shoes", subcategory: "ankle_boots", formality: 3, warmth: 3, fit: null, seasons: ["autumn", "winter", "spring"] } },
  { shape: "shoes", color: "#F4F1EA", owner: 1, shared: true, a: { category: "shoes", subcategory: "sneakers", formality: 2, warmth: 2, fit: null, seasons: ["spring", "summer", "autumn", "winter"], styles: ["casual", "sporty"] } },
];

const db = createDb(process.env.DATABASE_URL ?? "file:./data/stylist.db");
await applyPragmas(db);

// Réinitialisation complète (ordre imposé par les clés étrangères).
await db.pairFeedback.deleteMany();
await db.couplePairing.deleteMany();
await db.styleSignal.deleteMany();
await db.wishlistItem.deleteMany();
await db.colorProfile.deleteMany();
await db.outfitFeedback.deleteMany();
await db.wearLog.deleteMany();
await db.outfitItem.deleteMany();
await db.outfit.deleteMany();
await db.inspirationTag.deleteMany();
await db.inspiration.deleteMany();
await db.aiJob.deleteMany();
await db.garment.deleteMany(); // cascade : couleurs, saisons, images…
await db.image.deleteMany();
await db.styleProfile.deleteMany();
await db.user.deleteMany();
fs.rmSync(`${dataDir()}/images`, { recursive: true, force: true });

const users = [await createUser(db, "Alex"), await createUser(db, "Camille")];

for (const s of SEEDS) {
  const owner = users[s.owner]!;
  const { garmentId } = await createGarmentFromUpload(db, owner.id, await photo(s.shape, s.color), undefined, { analyze: false });
  await applyGarmentAnalysis(db, garmentId, base(s.a), { model: "seed", promptVersion: "seed", durationMs: 0 });
  await confirmGarment(db, owner.id, garmentId);
  if (s.fav) await db.garment.update({ where: { id: garmentId }, data: { favorite: true } });
  if (s.shared) await setWearers(db, owner.id, garmentId, users.map((u) => u.id));
}
// Une pièce volontairement « à vérifier » pour la démo.
const { garmentId } = await createGarmentFromUpload(db, users[0]!.id, await photo("top", "#8A9A7B"), undefined, { analyze: false });
await applyGarmentAnalysis(db, garmentId, base({ category: "top", subcategory: "shirt", formality: 3, confidence: { category: 0.9, subcategory: 0.45, pattern: 0.9, fit: 0.4, formality: 0.5, warmth: 0.6, seasons: 0.7, occasions: 0.7, styles: 0.7, material: 0.3 }, material_estimate: "linen?" }), { model: "seed", promptVersion: "seed", durationMs: 0 });

// Profil de démonstration pour Alex : questionnaire rempli et colorimétrie estimée (Camille repart de zéro).
const alex = users[0]!.id;
for (const [q, v] of Object.entries({
  styleWords: ["classic", "minimalist"], fitTop: "relaxed", fitBottom: "regular", likedColors: ["navy", "camel", "grey", "cream"], avoidedColors: ["orange"],
  patterns: "subtle", formalityWeek: 4, formalityWeekend: 2, occasions: ["work", "everyday", "dinner"], comfort: 3, neverWear: ["shorts"],
  accessories: ["watch", "belt"], layering: "like", shoes: ["loafers", "ankle_boots"], goals: ["color", "elegance"],
})) await saveAnswer(db, alex, q, v);
await completeQuestionnaire(db, alex);
await saveColorAnswers(db, alex, { skin: "light", hair: "dark_brown", eyes: "hazel", sun: "mixed", jewelry: "silver", veins: "blue", white: "pure" });

await db.aiJob.deleteMany();
console.log(`Seed terminé : ${users.map((u) => u.name).join(", ")} · ${SEEDS.length + 1} pièces.`);
await db.$disconnect();
