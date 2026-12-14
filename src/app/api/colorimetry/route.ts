import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getActor } from "@/modules/auth/service";
import { ImageError, storeImage } from "@/modules/images/service";

export const dynamic = "force-dynamic";

/** Photo de colorimétrie : privée à la personne (jamais visible par l'autre). */
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Non connecté." }, { status: 401 });
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Aucun fichier." }, { status: 400 });
  try {
    const image = await storeImage(db(), { buffer: Buffer.from(await file.arrayBuffer()), ownerId: actor.id, kind: "colorimetry" });
    return NextResponse.json({ imageId: image.id, width: image.width, height: image.height }, { status: 201 });
  } catch (e) {
    if (e instanceof ImageError) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error("[colorimetry]", e);
    return NextResponse.json({ error: "Échec de l'envoi." }, { status: 500 });
  }
}
