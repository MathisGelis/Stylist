import fs from "node:fs/promises";
import type { z } from "zod";
import type { MeasuredColor } from "@/modules/colors/extract";
import { AiUnavailableError, type AiProvider } from "./provider";
import { garmentAnalysisSchema, inspirationAnalysisSchema } from "./schemas";
import { GARMENT_PROMPT_VERSION, garmentJsonSchema, garmentSystemPrompt, garmentUserPrompt } from "./prompts/garment.v1";
import {
  INSPIRATION_PROMPT_VERSION, inspirationJsonSchema, inspirationSystemPrompt, inspirationUserPrompt,
} from "./prompts/inspiration.v1";

type Config = { url: string; model: string; timeoutMs: number };

type ChatMessage = { role: "system" | "user" | "assistant"; content: string; images?: string[] };

/** Appels HTTP vers Ollama (127.0.0.1 uniquement). Jamais utilisé côté navigateur. */
export class OllamaProvider implements AiProvider {
  constructor(private cfg: Config) {}

  private async chat(messages: ChatMessage[], format: Record<string, unknown>): Promise<string> {
    let res: Response;
    try {
      res = await fetch(`${this.cfg.url}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
        body: JSON.stringify({
          model: this.cfg.model,
          stream: false,
          think: false,
          format,
          keep_alive: "10m",
          options: { temperature: 0, num_ctx: 4096 },
          messages,
        }),
      });
    } catch (e) {
      throw new AiUnavailableError(`Ollama injoignable : ${(e as Error).message}`);
    }
    if (!res.ok) throw new AiUnavailableError(`Ollama a répondu ${res.status} : ${(await res.text()).slice(0, 200)}`);
    const body = (await res.json()) as { message?: { content?: string } };
    return body.message?.content ?? "";
  }

  /** Une nouvelle tentative avec l'erreur de validation renvoyée au modèle. */
  private async structured<S extends z.ZodType>(
    messages: ChatMessage[],
    format: Record<string, unknown>,
    schema: S,
  ): Promise<z.infer<S>> {
    let lastError = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      const msgs: ChatMessage[] =
        attempt === 0
          ? messages
          : [...messages, { role: "user", content: `Your previous JSON was invalid: ${lastError}. Return corrected JSON only.` }];
      const content = await this.chat(msgs, format);
      try {
        const parsed = schema.safeParse(JSON.parse(content));
        if (parsed.success) return parsed.data;
        lastError = parsed.error.message.slice(0, 400);
      } catch (e) {
        lastError = `not valid JSON (${(e as Error).message})`;
      }
    }
    throw new Error(`Réponse du modèle invalide : ${lastError}`);
  }

  async analyzeGarment({ imagePath, measuredColors }: { imagePath: string; measuredColors: MeasuredColor[] }) {
    const started = Date.now();
    const image = (await fs.readFile(imagePath)).toString("base64");
    const result = await this.structured(
      [
        { role: "system", content: garmentSystemPrompt },
        { role: "user", content: garmentUserPrompt(measuredColors), images: [image] },
      ],
      garmentJsonSchema,
      garmentAnalysisSchema,
    );
    return { result, model: this.cfg.model, promptVersion: GARMENT_PROMPT_VERSION, durationMs: Date.now() - started };
  }

  async analyzeInspiration({ imagePath }: { imagePath: string }) {
    const started = Date.now();
    const image = (await fs.readFile(imagePath)).toString("base64");
    const result = await this.structured(
      [
        { role: "system", content: inspirationSystemPrompt },
        { role: "user", content: inspirationUserPrompt, images: [image] },
      ],
      inspirationJsonSchema,
      inspirationAnalysisSchema,
    );
    return { result, model: this.cfg.model, promptVersion: INSPIRATION_PROMPT_VERSION, durationMs: Date.now() - started };
  }

  async health() {
    try {
      const res = await fetch(`${this.cfg.url}/api/tags`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return { ok: false, model: this.cfg.model, detail: `HTTP ${res.status}` };
      const tags = (await res.json()) as { models?: { name: string }[] };
      const present = tags.models?.some((m) => m.name === this.cfg.model || m.name.startsWith(`${this.cfg.model}:`));
      return present
        ? { ok: true, model: this.cfg.model }
        : { ok: false, model: this.cfg.model, detail: `Modèle absent : ollama pull ${this.cfg.model}` };
    } catch (e) {
      return { ok: false, model: this.cfg.model, detail: (e as Error).message };
    }
  }
}
