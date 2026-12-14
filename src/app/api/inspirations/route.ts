import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getActor } from "@/modules/auth/service";
import { ImageError } from "@/modules/images/service";
import { createInspiration } from "@/modules/inspirations/service";
import { fetchImageFromUrl, UrlError } from "@/modules/inspirations/safe-fetch";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Non connecté." }, { status: 401 });

  try {
    if ((req.headers.get("content-type") ?? "").includes("application/json")) {
      const { url } = z.object({ url: z.string().min(1).max(2000) }).parse(await req.json());
      const buffer = await fetchImageFromUrl(url);
      const i = await createInspiration(db(), actor.id, { buffer, source: "url", sourceUrl: url });
      return NextResponse.json({ id: i.id }, { status: 201 });
    }
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Aucun fichier." }, { status: 400 });
    const i = await createInspiration(db(), actor.id, { buffer: Buffer.from(await file.arrayBuffer()), source: "upload" });
    return NextResponse.json({ id: i.id }, { status: 201 });
  } catch (e) {
    if (e instanceof ImageError || e instanceof UrlError) return NextResponse.json({ error: e.message }, { status: 422 });
    if (e instanceof z.ZodError) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
    console.error("[inspirations]", e);
    return NextResponse.json({ error: "Échec de l'import." }, { status: 500 });
  }
}
