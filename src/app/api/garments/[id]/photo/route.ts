import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getActor } from "@/modules/auth/service";
import { addGarmentPhoto } from "@/modules/garments/service";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import { ImageError } from "@/modules/images/service";

export const dynamic = "force-dynamic";

/** Ajoute une photo à une pièce (par exemple une pièce créée depuis une envie, sans photo). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Non connecté." }, { status: 401 });
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Aucun fichier." }, { status: 400 });
  try {
    await addGarmentPhoto(db(), actor.id, (await ctx.params).id, Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    if (e instanceof NotFoundError) return NextResponse.json({ error: e.message }, { status: 404 });
    if (e instanceof ImageError) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error("[garment photo]", e);
    return NextResponse.json({ error: "Échec de l'envoi." }, { status: 500 });
  }
}
