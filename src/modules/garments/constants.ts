/** Valeurs fermées du dressing : clés stables en anglais, libellés en français. */

export const CATEGORIES = {
  top: "Haut",
  bottom: "Bas",
  dress: "Robe, combinaison",
  outerwear: "Vêtement d'extérieur",
  shoes: "Chaussures",
  accessory: "Accessoire",
  sport: "Sport",
  loungewear: "Détente",
  underwear: "Sous-vêtement",
} as const;
export type Category = keyof typeof CATEGORIES;

export const SUBCATEGORIES: Record<Category, Record<string, string>> = {
  top: {
    tshirt: "T-shirt", shirt: "Chemise", blouse: "Blouse", polo: "Polo", tank: "Débardeur",
    sweater: "Pull", cardigan: "Gilet", sweatshirt: "Sweat", hoodie: "Sweat à capuche", bodysuit: "Body",
  },
  bottom: { trousers: "Pantalon", jeans: "Jean", chinos: "Chino", shorts: "Short", skirt: "Jupe" },
  dress: { dress: "Robe", jumpsuit: "Combinaison" },
  outerwear: {
    coat: "Manteau", trench: "Trench", jacket: "Veste", blazer: "Blazer",
    parka: "Parka", puffer: "Doudoune", raincoat: "Imperméable",
  },
  shoes: {
    sneakers: "Baskets", loafers: "Mocassins", boots: "Bottes", ankle_boots: "Bottines",
    heels: "Talons", flats: "Ballerines", sandals: "Sandales", derbies: "Derbies",
  },
  accessory: {
    bag: "Sac", belt: "Ceinture", scarf: "Écharpe", hat: "Chapeau, bonnet",
    jewelry: "Bijou", sunglasses: "Lunettes", tie: "Cravate", watch: "Montre",
  },
  sport: { sportswear: "Tenue de sport" },
  loungewear: { loungewear: "Tenue d'intérieur" },
  underwear: { underwear: "Sous-vêtement" },
};

export const SLOTS = ["top", "mid", "bottom", "onepiece", "outer", "shoes", "accessory"] as const;
export type Slot = (typeof SLOTS)[number];

export const PATTERNS = {
  solid: "Uni", stripes: "Rayé", checks: "Carreaux", plaid: "Écossais", floral: "Fleuri",
  print: "Imprimé", dots: "Pois", animal: "Animalier", textured: "Texturé", other: "Autre",
} as const;
export type Pattern = keyof typeof PATTERNS;

export const FITS = {
  slim: "Ajustée", regular: "Droite", relaxed: "Ample", oversized: "Oversize",
  tailored: "Cintrée", cropped: "Courte",
} as const;
export type Fit = keyof typeof FITS;

export const LENGTHS = { short: "Courte", midi: "Mi-longue", long: "Longue" } as const;
export type Length = keyof typeof LENGTHS;

export const STYLES = {
  minimalist: "Minimaliste", classic: "Classique", casual: "Casual", preppy: "Preppy",
  workwear: "Workwear", streetwear: "Streetwear", romantic: "Romantique", boho: "Bohème",
  rock: "Rock", sporty: "Sportif", elegant: "Élégant", avantgarde: "Avant-garde",
} as const;
export type Style = keyof typeof STYLES;

export const SEASONS = { spring: "Printemps", summer: "Été", autumn: "Automne", winter: "Hiver" } as const;
export type Season = keyof typeof SEASONS;

export const OCCASIONS = {
  everyday: "Quotidien", work: "Travail", work_formal: "Travail formel", date: "Rendez-vous",
  dinner: "Dîner", party: "Soirée", ceremony: "Cérémonie", active: "Activité", travel: "Voyage", home: "Maison",
} as const;
export type Occasion = keyof typeof OCCASIONS;

export const AVAILABILITIES = {
  available: "Disponible", laundry: "Au lavage", repair: "En réparation",
  stored: "Rangée", lent: "Prêtée", archived: "Archivée",
} as const;
export type Availability = keyof typeof AVAILABILITIES;

export const STATUSES = { draft: "Analyse en cours", to_review: "À vérifier", ready: "Prête" } as const;
export type GarmentStatus = keyof typeof STATUSES;

export const FORMALITY_LABELS = ["Détente", "Décontracté", "Intermédiaire", "Soigné", "Habillé"] as const;
export const WARMTH_LABELS = ["Très léger", "Léger", "Moyen", "Chaud", "Très chaud"] as const;

/** Catégories exclues des suggestions et du dressing « visible » par défaut. */
export const HIDDEN_CATEGORIES: Category[] = ["underwear"];

export const COLOR_FAMILIES = {
  white: "Blanc", cream: "Écru", beige: "Beige", brown: "Marron", camel: "Camel",
  grey: "Gris", black: "Noir", navy: "Marine", blue: "Bleu", green: "Vert", khaki: "Kaki",
  yellow: "Jaune", orange: "Orange", red: "Rouge", burgundy: "Bordeaux", pink: "Rose", purple: "Violet",
} as const;
export type ColorFamily = keyof typeof COLOR_FAMILIES;

/** Origine d'un champ : estimé par l'IA, confirmé par l'utilisateur, ou calculé. */
export type FieldSource = "ai" | "user" | "computed";
export type FieldSources = Record<string, FieldSource>;
