import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getActor } from "@/modules/auth/service";
import { parsePublicImagePath } from "@/modules/images/paths";
import { canViewImage, imageFilePath } from "@/modules/images/service";

export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const actor = await getActor();
  if (!actor) return new NextResponse(null, { status: 401 });

  const parsed = parsePublicImagePath((await ctx.params).path);
  if (!parsed) return new NextResponse(null, { status: 404 });

  const image = await db().image.findUnique({ where: { id: parsed.id } });
  if (!image || !canViewImage(actor.id, image)) return new NextResponse(null, { status: 404 });

  // L'extension demandée doit correspondre au fichier réellement stocké.
  const file = imageFilePath(parsed.variant, image.id, image.originalExt);
  const expectedExt = file.split(".").pop()!;
  if (expectedExt !== parsed.ext) return new NextResponse(null, { status: 404 });

  try {
    const data = await fs.readFile(file);
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": CONTENT_TYPES[parsed.ext] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
