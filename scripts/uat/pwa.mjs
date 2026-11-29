// Checks the installable-app parts against the BUILT site. Run: npm run build, then npm run preview, then npm run uat:pwa
import { chromium } from 'playwright-core';

const BASE = process.env.PWA_URL ?? 'http://127.0.0.1:4173';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + detail}`); };

const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
await p.goto(BASE + '/');
await p.waitForTimeout(800);

const href = await p.locator('link[rel=manifest]').getAttribute('href');
check('page links a manifest', href === '/manifest.webmanifest', String(href));
const res = await p.request.get(BASE + '/manifest.webmanifest');
const m = await res.json().catch(() => null);
check('manifest loads and is valid JSON', res.ok() && !!m);
check('manifest is standalone with a name, start_url and theme colour', m?.display === 'standalone' && !!m?.name && m?.start_url === '/' && /^#/.test(m?.theme_color ?? ''));
const sizes = (m?.icons ?? []).map((i) => i.sizes);
check('manifest has 192 and 512 icons and a maskable one', sizes.includes('192x192') && sizes.includes('512x512') && (m?.icons ?? []).some((i) => i.purpose === 'maskable'));
for (const icon of m?.icons ?? []) {
  const r = await p.request.get(BASE + icon.src);
  check(`icon ${icon.src} loads as a PNG`, r.ok() && (r.headers()['content-type'] ?? '').includes('image/png'));
}
const touch = await p.request.get(BASE + '/icons/apple-touch-icon.png');
check('apple touch icon loads', touch.ok());

// The service worker takes over after the first visit
await p.evaluate(() => navigator.serviceWorker.ready);
await p.reload();
await p.waitForTimeout(800);
const controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
check('service worker is active and controls the page', controlled);

// Offline: the app still opens
await ctx.setOffline(true);
await p.reload();
await p.waitForTimeout(800);
const text = await p.locator('body').innerText();
check('the app opens with no network', /Your first card/i.test(text), text.slice(0, 120));
await p.getByRole('navigation', { name: 'Main tabs' }).getByRole('link', { name: 'Compare' }).click();
await p.waitForTimeout(500);
check('pages still work offline (Compare opens)', /Compare/i.test(await p.locator('main').innerText()));
await ctx.setOffline(false);

await b.close();
const bad = results.filter((r) => !r.ok).length;
console.log(bad === 0 ? '\nALL PWA CHECKS PASSED' : `\n${bad} PWA check(s) failed`);
process.exit(bad ? 1 : 0);
