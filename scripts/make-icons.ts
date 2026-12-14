import sharp from "sharp";

// Icône : fond Ivory, lettre « S » en serif, Ink. Régénérer avec : npx tsx scripts/make-icons.ts
const svg = (size: number, pad: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<rect width="${size}" height="${size}" fill="#F5F2EC"/>
<text x="50%" y="${size * 0.5 + (size - pad * 2) * 0.33}" text-anchor="middle" font-family="Cormorant Garamond, Georgia, 'Times New Roman', serif" font-size="${(size - pad * 2) * 0.95}" font-weight="500" fill="#242421">S</text>
</svg>`;

for (const [file, size, pad] of [
  ["icon-192.png", 192, 24], ["icon-512.png", 512, 64], ["icon-maskable-512.png", 512, 130], ["apple-touch-icon.png", 180, 22],
] as const) {
  await sharp(Buffer.from(svg(size, pad))).png().toFile(`public/icons/${file}`);
}
console.log("Icônes générées.");
