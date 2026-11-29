// Builds the staff app icons (home screen, Android app) from one SVG drawing.
// Run: node scripts/make-app-icons.mjs  (writes public/assets/app/*.png and android launcher icons)
import sharp from "sharp";
import { mkdirSync } from "node:fs";

// The favicon drawing (40x40), placed on a full-bleed navy square.
// `scale` keeps the drawing inside the safe zone Android uses when it crops icons to a circle.
const art = `<path d="M9 17h22l-3 4H12z" fill="#ffd43b"/><path d="M13 13h14l2 4H11z" fill="#fff"/><path d="M6 27c3 0 3-2.5 6.5-2.5S16 27 19.5 27s3.5-2.5 7-2.5S30 27 34 27" fill="none" stroke="#3fcbc9" stroke-width="2.4" stroke-linecap="round"/>`;
const svg = (scale, rounded) => {
  const s = 40 * scale, off = (40 - s) / 2;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
    <rect width="40" height="40" ${rounded ? 'rx="9"' : ""} fill="#08233f"/>
    <g transform="translate(${off} ${off}) scale(${scale})" transform-origin="0 0">${art}</g></svg>`);
};
const png = (scale, rounded, size, out) => sharp(svg(scale, rounded), { density: 600 }).resize(size, size).png().toFile(out);

const web = "public/assets/app";
mkdirSync(web, { recursive: true });
await png(1, true, 192, `${web}/icon-192.png`);
await png(1, true, 512, `${web}/icon-512.png`);
await png(0.72, false, 192, `${web}/icon-maskable-192.png`);
await png(0.72, false, 512, `${web}/icon-maskable-512.png`);
await png(0.9, false, 180, `${web}/apple-touch-icon.png`);

const res = "android/app/src/main/res";
for (const [d, px] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  mkdirSync(`${res}/mipmap-${d}`, { recursive: true });
  await png(1, true, px, `${res}/mipmap-${d}/ic_launcher.png`);
}
mkdirSync(`${res}/drawable`, { recursive: true });
await png(0.9, true, 288, `${res}/drawable/splash.png`);
console.log("App icons written.");
