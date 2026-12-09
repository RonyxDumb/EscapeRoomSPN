// End-to-end test: plays a full game on one simulated phone (demo mode) and checks the result.
// Run with: npm run test:e2e   (needs Playwright + Chromium)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PORT = 5174, URL0 = `http://localhost:${PORT}/`;
const data = JSON.parse(readFileSync(new URL('../data/monuments.json', import.meta.url)));
const step = m => console.log('  ✓ ' + m);
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const browser = await chromium.launch();
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, geolocation: { latitude: 41.0, longitude: 16.0 }, permissions: ['geolocation'] });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.stack || e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL0);
  await p.click('text=Start!');
  await p.fill('input[name=team]', 'Los Fraccas');
  await p.click('form button:has-text("Start!")');
  await p.waitForSelector('#arrBtn');
  assert.ok(await p.isDisabled('#arrBtn')); step('far from the stage: "We have arrived" is locked');

  // switch on demo mode on the map
  await p.click('nav >> text=Map'); await p.click('#demoBtn');
  assert.equal(await p.locator('.leaflet-control-layers').count(), 1); step('map with street layers');

  for (const [i, s] of data.stages.entries()) {
    await p.click('nav >> text=Map'); await p.click('#goBtn');
    await p.click('nav >> text=Stage');
    await p.click('#arrBtn');
    if (i === 0) { const wrong = s.options.find((_, k) => k !== s.answer); await p.click(`button.opt:has-text("${wrong}")`); }
    await p.click(`button.opt:has-text("${s.options[s.answer]}")`);
  }
  await p.waitForSelector('#score');
  const max = data.stages.length * 100, expected = max - 25;
  assert.match(await p.textContent('#score'), new RegExp(`^${expected}\\s*/ ${max}`)); step(`result shown at the end: ${expected}/${max}`);
  await p.screenshot({ path: 'test-results/result.png' });

  await p.reload(); await p.waitForSelector('text=See your result'); step('result kept after reload');
  const man = await (await fetch(URL0 + 'manifest.webmanifest')).json();
  assert.equal(man.display, 'standalone'); step('PWA manifest OK');
  assert.deepEqual(errors, []);
  console.log('\nE2E passed.');
} finally { await browser.close(); server.kill(); }
