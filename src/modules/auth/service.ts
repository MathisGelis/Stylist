import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { SESSION_COOKIE, SESSION_MAX_AGE_S, signSession, verifySession } from "./session-token";

export type Actor = { id: string; name: string };

/** Identité courante, toujours lue depuis le cookie signé (jamais depuis le client). */
export async function getActor(): Promise<Actor | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = verifySession(token, env().SESSION_SECRET);
  if (!userId) return null;
  return db().user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
}

export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  return actor;
}

export async function startSession(userId: string): Promise<void> {
  const h = await headers();
  const secure = h.get("x-forwarded-proto") === "https";
  (await cookies()).set(SESSION_COOKIE, signSession(userId, env().SESSION_SECRET), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
