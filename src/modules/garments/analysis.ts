import "server-only";
import type { Db } from "@/lib/db";
import { aiProvider } from "@/modules/ai";
import type { AiProvider } from "@/modules/ai/provider";
import type { GarmentAnalysisResult } from "@/modules/ai/schemas";
import type { MeasuredColor } from "@/modules/colors/extract";
import { imageFilePath } from "@/modules/images/service";
import { CATEGORIES, SUBCATEGORIES, type FieldSources } from "./constants";

type Meta = { model: string; promptVersion: string; durationMs: number };

/**
 * Fusionne une analyse IA dans la pièce. Un champ dont la source est `user` n'est jamais écrasé ;
 * tout champ renseigné ici passe en source `ai` (affiché « estimé » tant qu'il n'est pas confirmé).
 */
export async function applyGarmentAnalysis(db: Db, garmentId: string, result: GarmentAnalysisResult, meta: Meta) {
  const g = await db.garment.findUnique({ where: { id: garmentId }, include: { colors: { orderBy: { rank: "asc" } } } });
  if (!g) return;
  const sources = { ...(g.fieldSources as FieldSources) };
  const free = (f: string) => sources[f] !== "user";

  const data: Record<string, unknown> = {};
  const set = (field: string, value: unknown) => {
    if (free(field)) { data[field] = value; sources[field] = "ai"; }
  };

  const category = result.category in CATEGORIES ? result.category : null;
  if (category && free("category")) {
    set("category", category);
    const sub = result.subcategory in SUBCATEGORIES[category] ? result.subcategory : null;
    set("subcategory", sub);
  } else if (free("subcategory") && g.category && result.subcategory in (SUBCATEGORIES[g.category as keyof typeof SUBCATEGORIES] ?? {})) {
    set("subcategory", result.subcategory);
  }
  set("pattern", result.pattern);
  set("fit", result.fit);
  set("length", result.length);
  set("formality", result.formality);
  set("warmth", result.warmth);
  set("materialEstimate", result.material_estimate);

  await db.$transaction(async (tx) => {
    const replace = async (field: "seasons" | "occasions" | "styles", values: string[]) => {
      if (!free(field)) return;
      const model = { seasons: tx.garmentSeason, occasions: tx.garmentOccasion, styles: tx.garmentStyle }[field] as unknown as {
        deleteMany: (a: object) => Promise<unknown>; createMany: (a: object) => Promise<unknown>;
      };
      await model.deleteMany({ where: { garmentId } });
      await model.createMany({ data: [...new Set(values)].map((value) => ({ garmentId, value })) });
      sources[field] = "ai";
    };
    await replace("seasons", result.seasons);
    await replace("occasions", result.occasions);
    await replace("styles", result.styles);

    // Noms des couleurs mesurées : n'écrase pas des couleurs saisies par l'utilisateur.
    if (free("colors")) {
      await Promise.all(
        g.colors.map((c, i) => tx.garmentColor.update({ where: { id: c.id }, data: { name: result.color_names[i] ?? c.name } })),
      );
    }
    await tx.garmentAnalysis.create({
      data: { garmentId, model: meta.model, promptVersion: meta.promptVersion, durationMs: meta.durationMs, output: result as object },
    });
    await tx.garment.update({
      where: { id: garmentId },
      data: { ...data, fieldSources: sources, status: "to_review" },
    });
  });
}

/** Gestionnaire du job `garment_analysis`. Après l'échec définitif, la pièce devient éditable à la main. */
export async function runGarmentAnalysis(
  db: Db,
  payload: { garmentId: string; imageId: string },
  opts: { provider?: AiProvider; root?: string; finalAttempt?: boolean } = {},
) {
  const image = await db.image.findUnique({ where: { id: payload.imageId } });
  const garment = await db.garment.findUnique({ where: { id: payload.garmentId }, include: { colors: { orderBy: { rank: "asc" } } } });
  if (!image || !garment) return { skipped: true };

  const measuredColors: MeasuredColor[] = garment.colors.map((c) => ({
    hex: c.hex, l: c.l, c: c.c, h: c.h, family: c.family as MeasuredColor["family"],
    isNeutral: c.isNeutral, proportion: c.proportion, rank: c.rank,
  }));
  try {
    const { result, ...meta } = await (opts.provider ?? aiProvider()).analyzeGarment({
      imagePath: imageFilePath("ai", image.id, image.originalExt, opts.root),
      measuredColors,
    });
    await applyGarmentAnalysis(db, garment.id, result, meta);
    return { garmentId: garment.id };
  } catch (e) {
    if (opts.finalAttempt) await db.garment.update({ where: { id: garment.id }, data: { status: "to_review" } });
    throw e;
  }
}
