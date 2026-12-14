/** Les 12 familles saisonnières. Palettes de référence indicatives (≈ 11 couleurs par famille). */
export type SeasonKey =
  | "light_spring" | "warm_spring" | "bright_spring"
  | "light_summer" | "cool_summer" | "soft_summer"
  | "soft_autumn" | "warm_autumn" | "deep_autumn"
  | "deep_winter" | "cool_winter" | "bright_winter";

export type Season = {
  key: SeasonKey;
  label: string;
  group: "spring" | "summer" | "autumn" | "winter";
  tagline: string;
  /** Position typique : température (-1 froid … +1 chaud), profondeur (0 clair … 1 foncé), clarté (0 doux … 1 vif). */
  proto: { temp: number; depth: number; clarity: number };
  colors: [name: string, hex: string][];
};

export const SEASONS: Season[] = [
  { key: "light_spring", label: "Printemps clair", group: "spring", tagline: "Chaud, clair et lumineux", proto: { temp: 0.5, depth: 0.2, clarity: 0.6 }, colors: [["Pêche", "#F7C6A3"], ["Corail clair", "#F59E8B"], ["Abricot", "#F5B27A"], ["Jaune beurre", "#F6E08E"], ["Menthe chaude", "#A8D8A0"], ["Turquoise doux", "#7FD1C7"], ["Bleu ciel", "#9CC9EC"], ["Saumon", "#F2A99B"], ["Ivoire", "#FAF1DC"], ["Camel clair", "#D9B48A"], ["Sable", "#E8D3B0"]] },
  { key: "warm_spring", label: "Printemps chaud", group: "spring", tagline: "Chaud, franc et solaire", proto: { temp: 1, depth: 0.4, clarity: 0.7 }, colors: [["Corail", "#FF7F6B"], ["Orange vif", "#F7923A"], ["Jaune soleil", "#F6C945"], ["Vert pomme", "#9BCB4A"], ["Turquoise", "#2FB5A8"], ["Bleu aqua", "#4FB3D9"], ["Rouge tomate", "#E8473B"], ["Pêche", "#F9B58B"], ["Ivoire chaud", "#F7EBCB"], ["Camel", "#C99A5B"], ["Marron doré", "#A9703B"]] },
  { key: "bright_spring", label: "Printemps vif", group: "spring", tagline: "Chaud-neutre, vif et contrasté", proto: { temp: 0.4, depth: 0.5, clarity: 1 }, colors: [["Rouge vif", "#E8334A"], ["Rose vif", "#F0568F"], ["Orange vif", "#FF8A1F"], ["Citron", "#FFD93B"], ["Vert vif", "#3CB44B"], ["Turquoise vif", "#00B7B0"], ["Bleu cobalt", "#2F6FD0"], ["Violet vif", "#8C54D6"], ["Blanc pur", "#FFFFFF"], ["Marine", "#1F3A6B"], ["Gris chaud", "#9A9388"]] },
  { key: "light_summer", label: "Été clair", group: "summer", tagline: "Froid, clair et délicat", proto: { temp: -0.4, depth: 0.2, clarity: 0.3 }, colors: [["Rose poudré", "#F0C1CE"], ["Lavande", "#C9B6E4"], ["Bleu glacier", "#B9D4EE"], ["Menthe froide", "#BFE3D5"], ["Rose doux", "#E8A2B5"], ["Bleu poudre", "#9DB9E0"], ["Gris perle", "#D5D8DE"], ["Blanc doux", "#F4F1F4"], ["Mauve clair", "#B59CC9"], ["Taupe rosé", "#B8A5A8"]] },
  { key: "cool_summer", label: "Été froid", group: "summer", tagline: "Froid, nuancé et élégant", proto: { temp: -1, depth: 0.45, clarity: 0.4 }, colors: [["Framboise douce", "#D8688F"], ["Bleu ciel", "#7FA8DA"], ["Bleu moyen", "#5A86C2"], ["Lavande", "#A58BD0"], ["Sauge froide", "#7BAE99"], ["Bordeaux doux", "#8F3D5B"], ["Gris bleuté", "#8A97A8"], ["Anthracite", "#4F5563"], ["Blanc doux", "#F2F4F7"], ["Prune", "#6B4A7A"], ["Marine doux", "#2F4B7C"]] },
  { key: "soft_summer", label: "Été doux", group: "summer", tagline: "Froid-neutre, doux et fondu", proto: { temp: -0.3, depth: 0.5, clarity: 0.1 }, colors: [["Rose ancien", "#C48A9A"], ["Bleu gris", "#8DA3B5"], ["Sauge", "#8FAE9A"], ["Lavande grisée", "#A79CBB"], ["Mauve", "#9B7B94"], ["Taupe froid", "#9D8F8F"], ["Bleu pétrole doux", "#5E8195"], ["Gris pierre", "#A9A7A5"], ["Rose thé", "#D9A5A3"], ["Bordeaux doux", "#7C4458"], ["Marine grisé", "#3F5069"]] },
  { key: "soft_autumn", label: "Automne doux", group: "autumn", tagline: "Chaud-neutre, doux et fondu", proto: { temp: 0.3, depth: 0.5, clarity: 0.1 }, colors: [["Rose thé", "#D8A08A"], ["Abricot doux", "#E3A06C"], ["Olive doux", "#A3A66B"], ["Sauge", "#94A585"], ["Camel doux", "#C2A173"], ["Beige rosé", "#DCC3A8"], ["Terracotta doux", "#C0775A"], ["Turquoise grisé", "#6FA7A0"], ["Taupe chaud", "#9B8068"], ["Brun doux", "#7B5B43"], ["Crème", "#F1E7D2"]] },
  { key: "warm_autumn", label: "Automne chaud", group: "autumn", tagline: "Chaud, riche et épicé", proto: { temp: 1, depth: 0.55, clarity: 0.4 }, colors: [["Rouille", "#B5502A"], ["Orange brûlé", "#D2691E"], ["Moutarde", "#D9A026"], ["Olive", "#7C8A2E"], ["Vert mousse", "#5E7A3A"], ["Terracotta", "#C4623B"], ["Camel", "#B88A4A"], ["Brun chaud", "#7A4A25"], ["Turquoise profond", "#2A8C86"], ["Crème", "#F2E2BE"], ["Brique", "#A23B2A"]] },
  { key: "deep_autumn", label: "Automne profond", group: "autumn", tagline: "Chaud-neutre, profond et intense", proto: { temp: 0.6, depth: 0.9, clarity: 0.5 }, colors: [["Bordeaux chaud", "#7A2230"], ["Rouille profond", "#9A3E1F"], ["Vert forêt", "#2F5233"], ["Olive foncé", "#5B6125"], ["Moutarde foncée", "#B7861B"], ["Chocolat", "#4A2C1A"], ["Aubergine chaude", "#5A2D43"], ["Turquoise profond", "#1F6F6B"], ["Camel foncé", "#9A6B3A"], ["Crème", "#F0E0BF"], ["Noir chaud", "#231F1C"]] },
  { key: "deep_winter", label: "Hiver profond", group: "winter", tagline: "Froid-neutre, profond et contrasté", proto: { temp: -0.5, depth: 0.95, clarity: 0.6 }, colors: [["Noir", "#111111"], ["Blanc pur", "#FFFFFF"], ["Bordeaux", "#6D0F2E"], ["Émeraude", "#0E6B4E"], ["Bleu nuit", "#14213D"], ["Prune", "#4B1D5C"], ["Rouge profond", "#A31621"], ["Bleu royal", "#1F3F9B"], ["Charbon", "#3A3D44"], ["Fuchsia profond", "#B01E6A"], ["Vert pin", "#14442E"]] },
  { key: "cool_winter", label: "Hiver froid", group: "winter", tagline: "Froid, net et saturé", proto: { temp: -1, depth: 0.7, clarity: 0.8 }, colors: [["Blanc pur", "#FFFFFF"], ["Noir", "#111111"], ["Rouge cerise", "#C41E3A"], ["Fuchsia", "#D61F8B"], ["Bleu royal", "#2457C5"], ["Émeraude", "#0F8A5F"], ["Violet", "#6B3FA0"], ["Bleu glacier", "#CFE6F7"], ["Gris argent", "#B8BDC7"], ["Marine", "#14233F"], ["Citron glacé", "#F5F2B8"]] },
  { key: "bright_winter", label: "Hiver vif", group: "winter", tagline: "Froid-neutre, vif et éclatant", proto: { temp: -0.4, depth: 0.6, clarity: 1 }, colors: [["Rouge vif", "#E0102A"], ["Rose vif", "#F0268A"], ["Bleu électrique", "#1560E8"], ["Turquoise vif", "#00AFC2"], ["Vert vif", "#00A86B"], ["Violet vif", "#7A2FD1"], ["Citron", "#FFE22E"], ["Blanc pur", "#FFFFFF"], ["Noir", "#0A0A0A"], ["Marine", "#12275A"], ["Fuchsia", "#D41E8A"]] },
];

export const SEASON_BY_KEY = Object.fromEntries(SEASONS.map((s) => [s.key, s])) as Record<SeasonKey, Season>;
export const isSeasonKey = (v: unknown): v is SeasonKey => typeof v === "string" && v in SEASON_BY_KEY;
