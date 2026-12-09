// End-to-end test: plays a full game on one simulated phone (demo mode), checks scoring and the result image.
// Run with: npm run test:e2e   (needs Playwright + Chromium)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PORT = 5174, URL0 = `http://localhost:${PORT}/`, OUT = 'test-results/';
mkdirSync(OUT, { recursive: true });
const data = JSON.parse(readFileSync(new URL('../data/monuments.json', import.meta.url)));
const step = m => console.log('  ✓ ' + m);
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const browser = await chromium.launch();
const errors = [];
try {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme, geolocation: { latitude: 41.0, longitude: 16.0 }, permissions: ['geolocation'], acceptDownloads: true });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.stack || e.message)); p.on('dialog', d => d.accept());
    const shot = n => p.screenshot({ path: `${OUT}${scheme}-${n}.png` });
    await p.goto(URL0); await p.waitForSelector('.hero'); await p.waitForTimeout(900); await shot('1-splash');
    await p.click('button:has-text("Start")');
    await p.fill('input[name=team]', 'Los Fraccas'); await shot('2-start');
    await p.click('button:has-text("Start the game")');
    await p.waitForSelector('#arrBtn');
    assert.ok(await p.isDisabled('#arrBtn')); await p.waitForTimeout(600); await shot('3-stage');
    await p.click('nav >> text=Map'); await p.click('#demoBtn');
    assert.equal(await p.locator('.leaflet-control-layers').count(), 0); assert.ok(await p.evaluate(() => [...document.querySelectorAll('.leaflet-tile')].every(t => t.src.startsWith('https://tile.openstreetmap.org/'))));
    for (const [i, s] of data.stages.entries()) {
      await p.click('nav >> text=Map'); await p.click('#goBtn');
      await p.click('nav >> text=Stage'); await p.click('#arrBtn');
      if (i === 0) {
        const k = s.options.findIndex((_, k) => k !== s.answer);
        assert.ok(await p.isDisabled('#checkBtn'));
        await p.click(`button.opt[data-o="${k}"]`); await p.waitForTimeout(400); await shot('4-question');
        await p.click('#checkBtn'); await p.waitForSelector(`button.opt[data-o="${k}"][disabled]`);
        await p.waitForSelector('.tag:has-text("Worth 40 pts")');
      }
      await p.click(`button.opt[data-o="${s.answer}"]`); await p.click('#checkBtn');
      if (i === 0) { await p.waitForTimeout(700); await shot('5-correct'); }
      await p.waitForSelector('.ok-ov', { state: 'detached' });
    }
    await p.waitForSelector('#score');
    const max = data.stages.length * 100, expected = max - 60;
    await p.waitForFunction(v => document.querySelector('#score').textContent.startsWith(String(v)), expected);
    await p.waitForFunction(() => document.querySelector('#shot').naturalWidth === 1080);
    await p.waitForTimeout(500); await shot('6-result');
    // the generated image alone
    const img = await p.evaluate(() => { const i = document.querySelector('#shot'), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/png'); });
    if (scheme === 'light') { (await import('node:fs')).writeFileSync(`${OUT}result-image.png`, Buffer.from(img.split(',')[1], 'base64')); }
    step(`[${scheme}] full game: 1 wrong try on stage 1 → ${expected}/${max}, result image generated`);
    const dl = p.waitForEvent('download'); await p.click('text=Save image'); assert.match((await dl).suggestedFilename(), /escape-room-los-fraccas\.png/);
    step(`[${scheme}] "Save image" downloads the PNG`);
    await p.reload(); await p.waitForSelector('text=See your result');
    await ctx.close();
  }
  const man = await (await fetch(URL0 + 'manifest.webmanifest')).json();
  assert.equal(man.display, 'standalone'); step('PWA manifest OK');
  assert.deepEqual(errors, []);
  console.log('\nE2E passed.');
} finally { await browser.close(); server.kill(); }
