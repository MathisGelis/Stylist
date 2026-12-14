import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MockAiProvider } from "@/modules/ai/mock";
import { runNextJob } from "@/modules/jobs/service";
import { createTestDb } from "@/test/db";
import { isPrivateIp, UrlError, validateImageUrl } from "./safe-fetch";
import { createInspiration, deleteInspiration, getInspiration, listInspirations, runInspirationAnalysis } from "./service";

let t: Awaited<ReturnType<typeof createTestDb>>;
let root: string;
let a: string;
let b: string;
let photo: Buffer;

beforeAll(async () => {
  t = await createTestDb();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "stylist-i-"));
  a = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
  b = (await t.db.user.create({ data: { name: "B", settings: {} } })).id;
  photo = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#C9AE8A" } }).jpeg().toBuffer();
});
afterAll(async () => {
  await t.cleanup();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("garde-fous SSRF", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.5", "192.168.1.10", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "224.0.0.1"])(
    "%s est privée", (ip) => expect(isPrivateIp(ip)).toBe(true),
  );
  it.each(["8.8.8.8", "93.184.216.34", "2606:4700:4700::1111"])("%s est publique", (ip) => expect(isPrivateIp(ip)).toBe(false));

  it.each([
    "http://example.com/a.jpg", "ftp://example.com/a.jpg", "https://localhost/a.jpg", "https://127.0.0.1/a.jpg",
    "https://[::1]/a.jpg", "https://192.168.0.1/a.jpg", "https://user:pw@example.com/a.jpg", "https://nas.local/a.jpg", "not a url",
  ])("refuse %s", (u) => expect(() => validateImageUrl(u)).toThrow(UrlError));

  it("accepte une URL https publique", () => {
    expect(validateImageUrl("https://i.pinimg.com/736x/aa/bb/cc.jpg").hostname).toBe("i.pinimg.com");
  });
});

describe("inspirations", () => {
  it("crée, analyse (mock), enregistre les tags", async () => {
    const i = await createInspiration(t.db, a, { buffer: photo, source: "upload" }, root);
    expect(i.analysisStatus).toBe("pending");
    await runNextJob(t.db, { inspiration_analysis: (job) => runInspirationAnalysis(t.db, job.payload as never, { provider: new MockAiProvider(), root }) });
    const after = await getInspiration(t.db, a, i.id);
    expect(after?.analysisStatus).toBe("done");
    expect(after?.tags.some((x) => x.dimension === "style" && x.key === "minimalist")).toBe(true);
  });

  it("les inspirations sont privées : l'autre ne les voit ni ne les supprime", async () => {
    const i = await createInspiration(t.db, a, { buffer: photo, source: "upload" }, root);
    expect(await getInspiration(t.db, b, i.id)).toBeNull();
    expect(await listInspirations(t.db, b)).toHaveLength(0);
    await expect(deleteInspiration(t.db, b, i.id, root)).rejects.toThrow();
    await deleteInspiration(t.db, a, i.id, root);
    expect(await getInspiration(t.db, a, i.id)).toBeNull();
  });
});
