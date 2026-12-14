import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "stylist_session";
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 90;

function mac(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

/** Jeton `<userId>.<signature>` : empêche d'accepter un identifiant arbitraire. */
export function signSession(userId: string, secret: string): string {
  return `${userId}.${mac(secret, userId)}`;
}

export function verifySession(token: string | undefined, secret: string): string | null {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  if (i <= 0) return null;
  const userId = token.slice(0, i);
  const given = Buffer.from(token.slice(i + 1));
  const expected = Buffer.from(mac(secret, userId));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return userId;
}
