import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getActor } from "@/modules/auth/service";
import { getJobForUser } from "@/modules/jobs/service";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return new NextResponse(null, { status: 401 });
  const job = await getJobForUser(db(), (await ctx.params).id, actor.id);
  if (!job) return new NextResponse(null, { status: 404 });
  return NextResponse.json(job);
}
