import { COLOR_FAMILIES, SUBCATEGORIES, type Category, type ColorFamily } from "@/modules/garments/constants";
import { OCCASION_PHRASE } from "@/modules/styling";
import type { Bottleneck } from "./analysis";
import type { GapView } from "./service";
import type { Versatility } from "./analysis";

const SEASON_PHRASE = { winter: "en hiver", spring: "au printemps", summer: "en été", autumn: "en automne" } as const;
const BOTTLENECK: Record<Bottleneck, string> = { shoes: "des chaussures", outer: "une pièce d'extérieur", top_bottom: "des hauts ou des bas" };
const plural = (n: number, one: string, many = `${one}s`) => (n > 1 ? many : one);

/** « Pour le travail en hiver, tu as 2 tenues possibles. Il te manque surtout des chaussures. » */
export function gapSentence(g: GapView): string {
  if (g.count > 3) return `Pour ${OCCASION_PHRASE[g.occasion]} ${SEASON_PHRASE[g.season]}, tu as ${g.count} tenues possibles : ${BOTTLENECK[g.bottleneck]} te donner${g.bottleneck === "outer" ? "ait" : "aient"} encore plus de choix.`;
  const n = g.count === 0 ? "aucune tenue possible" : g.count === 1 ? "une seule tenue possible" : `${g.count} tenues possibles`;
  return `Pour ${OCCASION_PHRASE[g.occasion]} ${SEASON_PHRASE[g.season]}, tu as ${n}. Il te manque surtout ${BOTTLENECK[g.bottleneck]}.`;
}

/** Ce que la pièce apporterait, en chiffres vérifiables. */
export function whyText(v: Versatility): string {
  const parts = [`Ajouterait ${v.newOutfits} tenue${v.newOutfits > 1 ? "s" : ""} dans ${v.contextsImproved} contexte${v.contextsImproved > 1 ? "s" : ""} sur ${v.contextsTotal} analysés.`];
  if (v.paletteCompat === 0) parts.push("Une couleur que tu évites d'habitude.");
  else if (v.paletteCompat >= 0.8) parts.push("Couleur en accord avec ta palette et tes goûts.");
  return parts.join(" ");
}

export function scoreWord(score: number): string {
  return score >= 70 ? "très polyvalente" : score >= 45 ? "polyvalente" : score >= 20 ? "d'usage limité" : "peu utile pour l'instant";
}

type Brief = {
  gaps: GapView[];
  underColors: { family: ColorFamily; count: number }[];
  redundancies: { subcategory: string; family: string; neverWorn: number; items: unknown[] }[];
};

/** « Ton dressing en bref » : des phrases, pas des graphiques. */
export function briefSentences(i: Brief): string[] {
  const out: string[] = [];
  for (const g of i.gaps.slice(0, 2)) out.push(gapSentence(g));
  if (i.underColors.length > 0) {
    const names = i.underColors.map((c) => COLOR_FAMILIES[c.family].toLowerCase());
    const dePart = (n: string) => (/^[aeiouyhéèêàâîôû]/i.test(n) ? `d'${n}` : `de ${n}`);
    const listed = names.length > 1 ? `${names.slice(0, -1).map(dePart).join(", ")} ou ${dePart(names.at(-1)!)}` : dePart(names[0]!);
    out.push(`Peu ou pas ${listed} dans ton dressing, alors que ${names.length > 1 ? "ces couleurs te plaisent ou te flattent" : "cette couleur te plaît ou te flatte"}.`);
  }
  for (const r of i.redundancies.slice(0, 2)) {
    const sub = Object.values(SUBCATEGORIES).map((m) => m).find((m) => r.subcategory in m)?.[r.subcategory] ?? "pièce";
    const color = COLOR_FAMILIES[r.family as ColorFamily]?.toLowerCase() ?? "";
    out.push(`${r.items.length} pièces très proches : ${sub.toLowerCase()} ${color}${r.neverWorn > 0 ? `, dont ${r.neverWorn} jamais ${plural(r.neverWorn, "portée")}` : ""}.`.replace(/\s+,/g, ","));
  }
  return out;
}

export type { Category };
