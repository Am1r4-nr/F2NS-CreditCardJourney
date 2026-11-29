// Draws the app icons (PNG) from an SVG using the installed Chrome. Run: node scripts/make-icons.mjs
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const star = 'M12 1c.6 5.6 5.4 10.4 11 11-5.6.6-10.4 5.4-11 11-.6-5.6-5.4-10.4-11-11C6.6 11.4 11.4 6.6 12 1z';
// "scale" keeps the star inside the safe zone for maskable icons (the OS may crop the edges).
const svg = (size, rounded, scale) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9441c"/><stop offset="1" stop-color="#a62f10"/></linearGradient></defs>
<rect width="100" height="100" ${rounded ? 'rx="22"' : ''} fill="url(#g)"/>
<g transform="translate(50 50) scale(${scale}) translate(-12 -12)"><path d="${star}" fill="#fff"/></g></svg>`;

const jobs = [
  ['public/icons/icon-192.png', 192, true, 2.4],
  ['public/icons/icon-512.png', 512, true, 2.4],
  ['public/icons/maskable-512.png', 512, false, 1.9],
  ['public/icons/apple-touch-icon.png', 180, false, 2.2],
];
const b = await chromium.launch({ channel: 'chrome' });
for (const [path, size, rounded, scale] of jobs) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<body style="margin:0;background:transparent">${svg(size, rounded, scale)}</body>`);
  writeFileSync(path, await p.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } }));
  await p.close();
}
await b.close();
console.log('icons written');
