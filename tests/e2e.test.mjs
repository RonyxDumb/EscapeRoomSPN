// End-to-end test on the Firebase emulators: 2 admins (2 groups) + 1 bot group + 2 players on separate "phones".
// Run with: npm run test:e2e   (needs Playwright + Chromium installed)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PORT = 5173, BASE = `http://localhost:${PORT}/?emu`;
const AUTH = 'http://127.0.0.1:9099', FS = 'http://127.0.0.1:8080/v1/projects/demo-escaperoom/databases/(default)/documents';
const step = m => console.log('  ✓ ' + m);

// --- seed two admin accounts (Auth emulator) and the "admins" list (Firestore emulator) ---
async function makeAdmin(email, name) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'secret123', returnSecureToken: true }) });
  const { localId } = await r.json();
  const w = await fetch(`${FS}/admins/${localId}`, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, body: JSON.stringify({ fields: { name: { stringValue: name } } }) });
  assert.ok(w.ok, 'seed admin');
}
await fetch(`${FS.replace('/v1/', '/emulator/v1/')}`, { method: 'DELETE' });
await fetch(`${AUTH}/emulator/v1/projects/demo-escaperoom/accounts`, { method: 'DELETE' });
await makeAdmin('leader1@school.test', 'Anna');
await makeAdmin('leader2@school.test', 'Bruno');

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const browser = await chromium.launch();
const errors = [];
async function phone(name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, geolocation: { latitude: 41.0848, longitude: 16.2711 }, permissions: ['geolocation'] });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('dialog', d => d.accept());
  await p.goto(BASE);
  return p;
}
const state = p => p.evaluate(() => window.__erg.state);
const screen = (p, s) => p.waitForFunction(s => window.__erg && window.__erg.state.screen === s, s, { timeout: 15000 });

try {
  // Admin 1 (host) creates the game with 1 bot group
  const a1 = await phone('admin1');
  await a1.click('text=Admin login');
  await a1.fill('input[name=email]', 'leader1@school.test'); await a1.fill('input[name=pwd]', 'wrong-password');
  await a1.click('button:has-text("Log in")');
  await a1.waitForSelector('#err:has-text("Wrong email or password")'); step('wrong admin password refused by Firebase Auth');
  await a1.fill('input[name=pwd]', 'secret123'); await a1.click('button:has-text("Log in")');
  await screen(a1, 'setup');
  await a1.fill('input[name=grpn]', 'Los Fraccas'); await a1.selectOption('select[name=bots]', '1');
  await a1.click('button:has-text("Create game")');
  await screen(a1, 'lobby');
  const code1 = (await a1.textContent('#code')).trim(); assert.match(code1, /^FR-[A-Z0-9]{4}$/); step('host created game, code ' + code1);

  // Admin 2 adds a second group to the same game
  const a2 = await phone('admin2');
  await a2.click('text=Admin login');
  await a2.fill('input[name=email]', 'leader2@school.test'); await a2.fill('input[name=pwd]', 'secret123'); await a2.click('button:has-text("Log in")');
  await screen(a2, 'setup');
  await a2.waitForSelector('text=Add your group to this game');
  await a2.fill('input[name=grpn]', 'Equipo Madrid'); await a2.click('button:has-text("Add my group")');
  await screen(a2, 'lobby');
  const code2 = (await a2.textContent('#code')).trim(); step('second admin joined with group code ' + code2);
  assert.equal(await a2.locator('text=Start game').count(), 0); step('only the host sees "Start game"');

  // Two players join their groups
  const p1 = await phone('player1');
  await p1.click('text=Start!'); await p1.fill('input[name=code]', 'FR-ZZZZ'); await p1.fill('input[name=name]', 'Carlos'); await p1.click('button:has-text("Join")');
  await p1.waitForSelector('#err:has-text("Invalid group code")'); step('wrong group code refused');
  await p1.fill('input[name=code]', code1.toLowerCase()); await p1.click('button:has-text("Join")');
  await screen(p1, 'lobby');
  const p2 = await phone('player2');
  await p2.click('text=Start!'); await p2.fill('input[name=code]', code2); await p2.fill('input[name=name]', 'Lucía'); await p2.click('button:has-text("Join")');
  await screen(p2, 'lobby');
  await a1.waitForSelector('#lobby >> text=Carlos'); step('players joined; admin sees them in real time');

  // Start
  await a1.click('text=Start game');
  await Promise.all([a1, a2, p1, p2].map(p => screen(p, 'game'))); step('all 4 phones switched to the game in real time');
  const s1 = await state(a1);
  assert.ok(s1.G.startAt > 0 && Math.abs(s1.G.endAt - s1.G.startAt - 30 * 60000) < 5, 'server start time');
  const left = s1.G.endAt - (Date.now() + s1.clockOff);
  assert.ok(left > 29 * 60000 && left <= 30 * 60000, 'timer from server clock'); step(`timer uses server time (clock offset ${s1.clockOff} ms)`);

  // Player sees no points and no question
  assert.equal(await p1.locator('.pts').count(), 0);
  await p1.click('nav >> text=Stage'); await p1.waitForSelector('text=Only the group admin can answer');
  step('players see no points and cannot answer');

  // Admin 1 plays stage 1: wrong answer then right one
  await a1.click('nav >> text=Stage');
  await a1.waitForSelector('#arrBtn:not([disabled])');
  await a1.click('#arrBtn');
  await a1.click('button.opt:has-text("Square")');
  await a1.waitForSelector('button.opt:has-text("Square")[disabled]');
  await a1.click('button.opt:has-text("Octagonal")');
  await a1.waitForFunction(() => document.querySelector('.pts')?.textContent.startsWith('75'));
  step('wrong then right answer: 75 points');
  await p1.waitForSelector('#pStage >> text=Stage 2 of 4'); step('player phone moved to stage 2 in real time');

  // Streets visible on the map + directions link
  await a1.click('nav >> text=Map');
  assert.equal(await a1.locator('.leaflet-control-layers').count(), 1);
  assert.match(await a1.getAttribute('#dirBtn', 'href'), /google\.com\/maps\/dir\/.*travelmode=walking/); step('map with street layers and walking directions');

  // End: winner only for admins
  await a1.click('nav >> text=Groups'); await a1.click('text=End now');
  await a1.waitForSelector('#winner');
  assert.equal((await a1.textContent('#winner')).trim(), 'Los Fraccas');
  await a2.waitForSelector('#winner');
  await p1.waitForSelector('.ov >> text=The admins will announce the winner');
  assert.equal(await p1.locator('#winner').count(), 0);
  assert.equal(await p1.locator('text=Los Fraccas').count() > 0 && await p1.locator('.ov >> text=Los Fraccas').count(), 0);
  step('game over: winner shown to admins only');

  const pwd = await (await fetch(`http://localhost:${PORT}/js/app.js`)).text();
  assert.ok(!/admin2026|ADMIN_PWD/.test(pwd)); step('no admin password in the client code');

  // PWA
  const man = await (await fetch(`http://localhost:${PORT}/manifest.webmanifest`)).json();
  assert.equal(man.display, 'standalone'); assert.ok(man.icons.some(i => i.sizes === '512x512')); step('PWA manifest OK');

  await a1.screenshot({ path: 'test-results/admin-end.png' });
  await p1.screenshot({ path: 'test-results/player-end.png' });
  assert.deepEqual(errors, [], 'no page errors');
  console.log('\nE2E passed.');
} finally {
  await browser.close(); server.kill();
}
