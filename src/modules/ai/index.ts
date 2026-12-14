import "server-only";
import { env } from "@/lib/env";
import { MockAiProvider } from "./mock";
import { OllamaProvider } from "./ollama";
import type { AiProvider } from "./provider";

let provider: AiProvider | null = null;

export function aiProvider(): AiProvider {
  if (!provider) {
    const e = env();
    provider = e.AI_PROVIDER === "ollama"
      ? new OllamaProvider({ url: e.OLLAMA_URL, model: e.AI_MODEL, timeoutMs: e.AI_TIMEOUT_MS })
      : new MockAiProvider();
  }
  return provider;
}
