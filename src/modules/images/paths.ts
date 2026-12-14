export const VARIANTS = ["original", "display", "thumb", "ai"] as const;
export type Variant = (typeof VARIANTS)[number];
export const PUBLIC_VARIANTS: Variant[] = ["original", "display", "thumb"];

export const ORIGINAL_EXTS = ["jpg", "png", "webp"] as const;
export type OriginalExt = (typeof ORIGINAL_EXTS)[number];

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PUBLIC_PATH = new RegExp(`^(original|display|thumb)/(${UUID})\\.(jpg|png|webp)$`);

/** Valide un chemin d'image venant du client. Retourne null si le moindre doute. */
export function parsePublicImagePath(segments: string[]): { variant: Variant; id: string; ext: string } | null {
  if (segments.length !== 2) return null;
  const m = PUBLIC_PATH.exec(segments.join("/"));
  if (!m) return null;
  return { variant: m[1] as Variant, id: m[2]!, ext: m[3]! };
}

/** Extension du fichier stocké pour une variante donnée. */
export function fileExt(variant: Variant, originalExt: string): string {
  if (variant === "original") return originalExt;
  return variant === "ai" ? "jpg" : "webp";
}

export function imageUrl(id: string, variant: "display" | "thumb" | "original" = "display", originalExt = "jpg"): string {
  return `/api/images/${variant}/${id}.${variant === "original" ? originalExt : "webp"}`;
}
