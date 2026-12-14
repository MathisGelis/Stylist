import "server-only";
import path from "node:path";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().default("file:./data/stylist.db"),
  DATA_DIR: z.string().default("./data"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET doit faire au moins 32 caractères"),
  AI_PROVIDER: z.enum(["mock", "ollama"]).default("mock"),
  AI_MODEL: z.string().default("qwen3-vl:8b"),
  OLLAMA_URL: z.string().default("http://127.0.0.1:11434"),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(180_000),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function env(): Env {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}

export function dataDir(): string {
  return path.resolve(env().DATA_DIR);
}
