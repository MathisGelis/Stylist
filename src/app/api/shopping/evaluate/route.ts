import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getActor } from "@/modules/auth/service";
import { ImageError } from "@/modules/images/service";
import { createEvaluationFromPhoto } from "@/modules/shopping/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Photo d'une pièce envisagée (en magasin) : analyse en arrière-plan, fiche d'évaluation privée. */
export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Non connecté." }, { status: 401 });
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Aucun fichier." }, { status: 400 });
  try {
    const item = await createEvaluationFromPhoto(db(), actor.id, Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ id: item.id }, { status: 201 });
  } catch (e) {
    if (e instanceof ImageError) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error("[evaluate]", e);
    return NextResponse.json({ error: "Échec de l'envoi." }, { status: 500 });
  }
}
