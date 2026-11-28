// Creates web-ready WebP versions of every original image under public/assets.
//
// Usage: put an original photo (JPG/PNG/WebP, any size) in the right public/assets/<folder>,
// then run `npm run media`. For "cottage-deck.jpg" it writes cottage-deck-640.webp,
// cottage-deck-1280.webp and cottage-deck-1920.webp next to it. Point media.ts at
// "/assets/<folder>/cottage-deck" (no extension) and the site serves the right size.
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve("public/assets");
const WIDTHS = [640, 1280, 1920];
const ORIGINAL = /\.(jpe?g|png|webp)$/i;
const GENERATED = /-(\d+)\.webp$/;

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}

let made = 0;
for await (const file of walk(ROOT)) {
  if (!ORIGINAL.test(file) || GENERATED.test(file) || file.includes(`${path.sep}og${path.sep}`)) continue;
  const base = file.replace(ORIGINAL, "");
  const src = sharp(file).rotate();
  const { width = 0 } = await src.metadata();
  for (const w of WIDTHS) {
    const out = `${base}-${w}.webp`;
    try {
      const [o, s] = await Promise.all([stat(out), stat(file)]);
      if (o.mtimeMs > s.mtimeMs) continue;
    } catch {}
    await sharp(file).rotate().resize({ width: Math.min(w, width || w), withoutEnlargement: true }).webp({ quality: 74 }).toFile(out);
    made++;
  }
}
console.log(`optimize-media: ${made} file(s) written.`);
