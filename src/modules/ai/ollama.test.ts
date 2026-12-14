import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OllamaProvider } from "./ollama";
import { garmentAnalysisSchema, toJsonSchema } from "./schemas";
import { MockAiProvider } from "./mock";

const valid = {
  multiple_items: false, category: "top", subcategory: "sweater", pattern: "solid", fit: "relaxed", length: null,
  styles: ["minimalist"], formality: 3, warmth: 4, seasons: ["winter"], occasions: ["everyday"],
  color_names: ["camel"], material_estimate: "wool?",
  confidence: { category: 0.9, subcategory: 0.8, pattern: 0.9, fit: 0.5, formality: 0.6, warmth: 0.6, seasons: 0.7, occasions: 0.7, styles: 0.6, material: 0.3 },
};

let server: http.Server;
let url = "";
let calls: { body: Record<string, unknown> }[] = [];
let replies: string[] = [];
let img = "";

beforeAll(async () => {
  img = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ai-")), "a.jpg");
  fs.writeFileSync(img, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  server = http.createServer((req, res) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      calls.push({ body: JSON.parse(data || "{}") });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ message: { content: replies.shift() ?? "{}" } }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => server.close());

describe("OllamaProvider", () => {
  const make = () => new OllamaProvider({ url, model: "test-model", timeoutMs: 5000 });

  it("envoie une sortie structurée, think:false et température 0, et valide la réponse", async () => {
    calls = [];
    replies = [JSON.stringify(valid)];
    const out = await make().analyzeGarment({ imagePath: img, measuredColors: [] });
    expect(out.result.category).toBe("top");
    const body = calls[0]!.body as { think: boolean; format: object; options: { temperature: number }; messages: { images?: string[] }[] };
    expect(body.think).toBe(false);
    expect(body.options.temperature).toBe(0);
    expect(body.format).toBeTypeOf("object");
    expect(body.messages[1]!.images).toHaveLength(1);
  });

  it("réessaie une fois avec l'erreur de validation", async () => {
    calls = [];
    replies = ["not json", JSON.stringify(valid)];
    const out = await make().analyzeGarment({ imagePath: img, measuredColors: [] });
    expect(out.result.subcategory).toBe("sweater");
    expect(calls).toHaveLength(2);
  });

  it("échoue après deux réponses invalides", async () => {
    replies = ["{}", "{}"];
    await expect(make().analyzeGarment({ imagePath: img, measuredColors: [] })).rejects.toThrow(/invalide/);
  });

  it("signale Ollama injoignable", async () => {
    const p = new OllamaProvider({ url: "http://127.0.0.1:1", model: "x", timeoutMs: 500 });
    await expect(p.analyzeGarment({ imagePath: img, measuredColors: [] })).rejects.toThrow(/injoignable/);
  });
});

describe("schémas", () => {
  it("le JSON Schema contient les énumérations fermées", () => {
    const js = JSON.stringify(toJsonSchema(garmentAnalysisSchema));
    expect(js).toContain('"loafers"');
    expect(js).toContain('"outerwear"');
  });
  it("le mock produit une sortie valide", async () => {
    const out = await new MockAiProvider().analyzeGarment({ imagePath: img, measuredColors: [] });
    expect(garmentAnalysisSchema.safeParse(out.result).success).toBe(true);
  });
});
