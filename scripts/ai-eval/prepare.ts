import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

/** Génère l'image d'entrée du modèle (1024 px, JPEG) exactement comme l'application. */
export async function storeImageForEval(src: string): Promise<string> {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ai-eval-")), "ai.jpg");
  await sharp(src)
    .rotate()
    .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 88 })
    .toFile(out);
  return out;
}
