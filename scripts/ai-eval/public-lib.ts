import type { Truth } from "./lib";

/** Lecture CSV minimale (guillemets, virgules dans les guillemets). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const fields: string[] = [];
    let cur = "", quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") { fields.push(cur); cur = ""; }
      else cur += ch;
    }
    fields.push(cur);
    rows.push(fields);
  }
  return rows;
}

type Mapped = { category: string; subcategory?: string; categoryAlso?: string[] };

/**
 * Types d'articles du jeu « Fashion Product Images » → nos catégories. Les types ambigus (ex. « Casual Shoes »)
 * ne donnent que la catégorie : on ne note pas le type précis plutôt que d'inventer une réponse.
 */
export const ARTICLE_MAP: Record<string, Mapped> = {
  Tshirts: { category: "top", subcategory: "tshirt" }, Shirts: { category: "top", subcategory: "shirt" },
  Tops: { category: "top" }, Sweaters: { category: "top", subcategory: "sweater" }, Sweatshirts: { category: "top", subcategory: "sweatshirt" },
  "Tank Tops": { category: "top", subcategory: "tank" }, Blouse: { category: "top", subcategory: "blouse" },
  Jackets: { category: "outerwear", subcategory: "jacket" }, Blazers: { category: "outerwear", subcategory: "blazer" }, Coats: { category: "outerwear" },
  Jeans: { category: "bottom", subcategory: "jeans" }, Trousers: { category: "bottom", subcategory: "trousers" },
  Shorts: { category: "bottom", subcategory: "shorts" }, Skirts: { category: "bottom", subcategory: "skirt" }, Chinos: { category: "bottom", subcategory: "chinos" },
  Dresses: { category: "dress", subcategory: "dress" }, Jumpsuit: { category: "dress", subcategory: "jumpsuit" },
  "Sports Shoes": { category: "shoes", subcategory: "sneakers" }, Sneakers: { category: "shoes", subcategory: "sneakers" },
  "Casual Shoes": { category: "shoes" }, "Formal Shoes": { category: "shoes" },
  Heels: { category: "shoes", subcategory: "heels" }, Flats: { category: "shoes", subcategory: "flats" }, Sandals: { category: "shoes", subcategory: "sandals" },
  Boots: { category: "shoes", subcategory: "boots" },
  Handbags: { category: "accessory", subcategory: "bag" }, Belts: { category: "accessory", subcategory: "belt" }, Scarves: { category: "accessory", subcategory: "scarf" },
  Watches: { category: "accessory", subcategory: "watch" }, Sunglasses: { category: "accessory", subcategory: "sunglasses" }, Ties: { category: "accessory", subcategory: "tie" },
  Caps: { category: "accessory", subcategory: "hat" },
};

/**
 * Copies sans « articleType » : seule la sous-catégorie (plus grossière) existe. « Topwear » regroupe hauts et vestes :
 * on accepte donc les deux, plutôt que de compter une erreur à tort.
 */
export const SUBCATEGORY_MAP: Record<string, Mapped> = {
  Topwear: { category: "top", categoryAlso: ["outerwear"] }, Bottomwear: { category: "bottom" }, Dress: { category: "dress" },
  Shoes: { category: "shoes" }, Sandal: { category: "shoes", subcategory: "sandals" }, "Flip Flops": { category: "shoes", subcategory: "sandals" },
  Bags: { category: "accessory", subcategory: "bag" }, Watches: { category: "accessory", subcategory: "watch" }, Belts: { category: "accessory", subcategory: "belt" },
  Scarves: { category: "accessory", subcategory: "scarf" }, Eyewear: { category: "accessory", subcategory: "sunglasses" },
  Ties: { category: "accessory", subcategory: "tie" }, Headwear: { category: "accessory", subcategory: "hat" },
};

/** Générateur pseudo-aléatoire déterministe : le même échantillon se reproduit d'une exécution à l'autre. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export type PublicSample = { truth: Record<string, Truth>; skipped: { unmapped: number; missingImage: number }; perGroup: Record<string, number> };

/**
 * Échantillon varié : on pioche à tour de rôle dans chaque type d'article (au hasard, graine fixée) jusqu'à `n` photos,
 * pour que les types rares soient aussi représentés que les types courants.
 */
export function buildPublicSample(rows: string[][], opts: { n: number; seed?: number; imageExists: (file: string) => boolean }): PublicSample {
  const header = rows[0]?.map((h) => h.trim()) ?? [];
  const idCol = header.indexOf("id"), typeCol = header.indexOf("articleType"), subCol = header.indexOf("subCategory");
  if (idCol < 0 || (typeCol < 0 && subCol < 0)) throw new Error("Colonnes « id » et « articleType » (ou « subCategory ») introuvables : ce n'est pas le fichier styles.csv attendu.");

  const skipped = { unmapped: 0, missingImage: 0 };
  const groups = new Map<string, { file: string; mapped: Mapped }[]>();
  for (const r of rows.slice(1)) {
    if (r.length < header.length) continue; // ligne tronquée
    const byType = typeCol >= 0 ? ARTICLE_MAP[r[typeCol]!.trim()] : undefined;
    const mapped = byType ?? (subCol >= 0 ? SUBCATEGORY_MAP[r[subCol]!.trim()] : undefined);
    if (!mapped) { skipped.unmapped++; continue; }
    const file = `${r[idCol]!.trim()}.jpg`;
    if (!opts.imageExists(file)) { skipped.missingImage++; continue; }
    const key = `${mapped.category}/${mapped.subcategory ?? "*"}${mapped.categoryAlso ? "+" : ""}`;
    groups.set(key, [...(groups.get(key) ?? []), { file, mapped }]);
  }

  const rand = seeded(opts.seed ?? 1);
  const pools = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, list]) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [copy[i], copy[j]] = [copy[j]!, copy[i]!]; }
    return { key, list: copy };
  });

  const truth: Record<string, Truth> = {};
  const perGroup: Record<string, number> = {};
  let picked = 0;
  for (let round = 0; picked < opts.n && pools.some((p) => p.list.length > round); round++) {
    for (const p of pools) {
      const item = p.list[round];
      if (!item || picked >= opts.n) continue;
      const m = item.mapped;
      truth[item.file] = { category: m.category, ...(m.subcategory ? { subcategory: m.subcategory } : {}), ...(m.categoryAlso ? { categoryAlso: m.categoryAlso } : {}) };
      perGroup[p.key] = (perGroup[p.key] ?? 0) + 1;
      picked++;
    }
  }
  return { truth, skipped, perGroup };
}
