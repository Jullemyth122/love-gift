// Renders every logo file from the one drawing in public/favicon.svg (our cartoon blue flower):
// the favicon.ico, the PNG tab and home-screen icons, and the Facebook profile picture.
// Run after changing public/favicon.svg:  node scripts/brand-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const at = path => new URL(path, root);
const mark = readFileSync(at('public/favicon.svg'));

// The flower alone, transparent around it, for browser tabs.
const flower = size => sharp(mark, { density: 72 * Math.ceil(size / 16) }).resize(size, size).png().toBuffer();

// Home-screen icons need a full square (iOS and Android maskable crop it): a soft sky tile with a blush glow,
// the flower kept inside the middle 80% so a circle crop never cuts a petal.
const TILE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#f3f7ff"/><stop offset="1" stop-color="#cfdff8"/></linearGradient>
    <radialGradient id="blush" cx=".92" cy=".95" r=".7"><stop offset="0" stop-color="#fbdee8" stop-opacity=".95"/><stop offset="1" stop-color="#fbdee8" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="64" height="64" fill="url(#sky)"/><rect width="64" height="64" fill="url(#blush)"/>
</svg>`;
async function tile(size) {
  const inner = Math.round(size * 0.7);
  const art = await sharp(mark, { density: 72 * Math.ceil(inner / 16) }).resize(inner, inner).png().toBuffer();
  const offset = Math.round((size - inner) / 2);
  return sharp(Buffer.from(TILE), { density: 72 * Math.ceil(size / 64) }).resize(size, size)
    .composite([{ input: art, left: offset, top: offset }]).flatten().png().toBuffer();
}

// A .ico is a small directory of PNGs.
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p.data)]);
}

const write = (path, data) => { writeFileSync(at(path), data); console.log('wrote', path); };
write('app/favicon.ico', ico(await Promise.all([16, 32, 48].map(async size => ({ size, data: await flower(size) })))));
write('public/icons/favicon-48.png', await flower(48));
for (const [path, size] of [['public/icons/apple-touch-icon.png', 180], ['public/icons/icon-192.png', 192], ['public/icons/icon-512.png', 512], ['public/icons/app-icon-1024.png', 1024], ['marketing/facebook/facebook-profile-1024.png', 1024]]) {
  write(path, await tile(size));
}
