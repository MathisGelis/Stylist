import "server-only";
import dns from "node:dns";
import https from "node:https";
import net from "node:net";
import { MAX_UPLOAD_BYTES } from "@/modules/images/service";

export class UrlError extends Error {}

/** Adresses non publiques : loopback, privées, lien local, CGNAT, multicast, ULA IPv6… */
export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0)
    );
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    if (mapped) return isPrivateIp(mapped[1]!);
    return v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb") || v.startsWith("ff");
  }
  return true;
}

/** Valide l'URL avant toute requête (https uniquement, pas d'IP privée littérale, pas de localhost). */
export function validateImageUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UrlError("Adresse invalide.");
  }
  if (url.protocol !== "https:") throw new UrlError("Seules les adresses https sont acceptées.");
  if (url.username || url.password) throw new UrlError("Adresse invalide.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new UrlError("Adresse non autorisée.");
  }
  if (net.isIP(host) && isPrivateIp(host)) throw new UrlError("Adresse non autorisée.");
  return url;
}

/** `lookup` qui refuse toute résolution vers une adresse privée au moment de la connexion (anti DNS rebinding). */
const guardedLookup: typeof dns.lookup = ((hostname: string, options: dns.LookupOptions, cb: (...a: unknown[]) => void) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return cb(err);
    const list = addresses as dns.LookupAddress[];
    const ok = list.filter((a) => !isPrivateIp(a.address));
    if (ok.length === 0) return cb(new UrlError("Adresse non autorisée."));
    if (options.all) return cb(null, ok);
    cb(null, ok[0]!.address, ok[0]!.family);
  });
}) as typeof dns.lookup;

type Fetched = { buffer: Buffer; contentType: string };

function getOnce(url: URL, timeoutMs: number): Promise<{ status: number; location?: string; fetched?: Fetched }> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { lookup: guardedLookup, timeout: timeoutMs, headers: { "User-Agent": "Mozilla/5.0 (image import)", Accept: "image/*" } }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        res.resume();
        return resolve({ status, location: res.headers.location });
      }
      if (status !== 200) {
        res.resume();
        return resolve({ status });
      }
      const type = String(res.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase();
      if (!type.startsWith("image/")) {
        res.resume();
        return reject(new UrlError("Cette adresse ne pointe pas vers une image."));
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (c: Buffer) => {
        size += c.length;
        if (size > MAX_UPLOAD_BYTES) {
          req.destroy(new UrlError("Image trop lourde (20 Mo maximum)."));
          return;
        }
        chunks.push(c);
      });
      res.on("end", () => resolve({ status, fetched: { buffer: Buffer.concat(chunks), contentType: type } }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new UrlError("Délai dépassé.")));
    req.on("error", (e) => reject(e instanceof UrlError ? e : new UrlError(`Téléchargement impossible : ${e.message}`)));
  });
}

/** Télécharge une image distante (3 redirections max, chaque saut revalidé). */
export async function fetchImageFromUrl(raw: string, timeoutMs = 10_000): Promise<Buffer> {
  let url = validateImageUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await getOnce(url, timeoutMs);
    if (res.fetched) return res.fetched.buffer;
    if (res.location) {
      url = validateImageUrl(new URL(res.location, url).toString());
      continue;
    }
    throw new UrlError(`Téléchargement impossible (code ${res.status}).`);
  }
  throw new UrlError("Trop de redirections.");
}
