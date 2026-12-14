import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getActor } from "@/modules/auth/service";
import { createGarmentFromUpload } from "@/modules/garments/service";
import { ImageError } from "@/modules/images/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Une photo par requête : crée une pièce « draft » et met l'analyse en file. */
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Non connecté." }, { status: 401 });

  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  if (!(file instanceof File)) return NextResponse.json({ error: "Aucun fichier." }, { status: 400 });

  try {
    const out = await createGarmentFromUpload(db(), actor.id, Buffer.from(await file.arrayBuffer()));
    return NextResponse.json(out, { status: 201 });
  } catch (e) {
    if (e instanceof ImageError) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error("[uploads]", e);
    return NextResponse.json({ error: "Échec de l'envoi." }, { status: 500 });
  }
}
