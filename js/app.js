/* Escape Room Erasmus · ITES A. Fraccacreta
   Data layer: Firebase Firestore (real-time) + Firebase Auth.
   - Admins (one per group) log in with email + password (Firebase Auth) and must
     be listed in the Firestore collection "admins". No password is stored in this code.
   - Players join anonymously with their group code.
   - Timer uses the server clock (game.startAt is a server timestamp).
   - Scores live in admin-only documents: only admins can see the winner.
   See firestore.rules for the server-side access rules. */
import * as fb from './vendor/firebase.js';
import { firebaseConfig } from './firebase-config.js';
import { parseMonuments } from './monuments.js';

const qs = new URLSearchParams(location.search);
const EMU = qs.has('emu'); // local testing with the Firebase emulators
const CFG = EMU ? { apiKey: 'demo-key', authDomain: 'demo-escaperoom.firebaseapp.com', projectId: 'demo-escaperoom', appId: 'demo' } : firebaseConfig;
const CONFIGURED = !!(CFG && CFG.apiKey && CFG.projectId);
const LOGO = 'assets/logo-fraccacreta.jpg', EU = 'assets/eu-cofunded.jpg';
const DATA_URL = 'data/monuments.json';

let STAGES = [], ARRIVE_M = 150;

/* ---------- Texts (English) ---------- */
const T = {
 sub: 'Timed monument hunt', start: 'Start!', adminLogin: 'Admin login', back: 'Back', loading: 'Loading…',
 joinT: 'Join your group', joinD: 'Enter the code your group leader gave you.', gcode: 'Group code', yname: 'Your name', join: 'Join',
 badCode: 'Invalid group code.', gEnded: 'This game has already ended.', needName: 'Please enter your name.',
 email: 'Admin email', pwd: 'Password', login: 'Log in', badPwd: 'Wrong email or password.', notAdmin: 'This account is not an admin. Ask the teacher to add it to the "admins" list.',
 setupT: 'Create the game', gname: 'Game name', dur: 'Duration (minutes)', aname: 'Your name (group leader)', grpn: 'Your group name', bots: 'Test bot groups', create: 'Create game',
 active: 'Current game', rejoin: 'Rejoin my group', newGame: 'New game', confirmNew: 'Start a new game? The current game will no longer be the active one.',
 addT: 'Add your group to this game', addGroup: 'Add my group', notInLobby: 'This game has already started: new groups cannot be added.',
 lobbyT: 'Waiting room', gameCode: 'Game', grpCode: 'Your group code', shareCode: 'Give this code to your group members: they enter it after tapping "Start!".',
 members: 'Members', admTag: 'ADMIN', hostTag: 'HOST', addSim: '+ Simulated member', rm: 'Remove', startGame: 'Start game', confirmStart: 'Start the game for all groups now?',
 waiting: 'Waiting for the game to start…', waitingHost: 'Only the host admin can start the game.', groupsIn: 'Groups in this game',
 tMap: 'Map', tStage: 'Stage', tTeams: 'Groups', points: 'points',
 stageN: 'Stage {n} of {m}', hint: 'Clue', enRoute: 'On the way', atPlace: 'On site', onlyAdmin: 'Only the group admin can answer the questions.',
 distance: 'Distance', arrived: 'We have arrived', tooFar: 'Get closer than {m} m to the stage (or turn on demo mode).', noGps: 'Location not available yet (turn on demo mode to try).',
 explain: 'Read this to your group', question: 'Question', right: 'Correct! +{p} points', wrong: 'Wrong, try again (−25 points on this stage)', allDone: 'All stages completed!', allDoneD: 'Wait until the time is up: the admins will announce the winner.',
 gpsWait: 'Looking for GPS…', gpsOk: 'GPS on', gpsErr: 'GPS unavailable', gpsNa: 'GPS not supported', gpsHttps: 'GPS needs HTTPS', demo: 'Demo', goStage: 'Go to stage', center: 'Center on me', directions: 'Directions',
 teamsT: 'Group progress', youTag: 'YOU', botTag: 'BOT',
 endT: 'Game over', winner: 'Winner', endMem: 'The admins will announce the winner.', rank: 'Ranking (admins only)', endNow: 'End now', confirmEnd: 'End the game now for everyone?', newMatch: 'New game',
 removed: 'You have been removed from the group.', pt: '{p} pts', tiebreak: 'With equal points, the group that finished first wins.',
 logout: 'Log out', loggedAs: 'Logged in as {e}', netErr: 'Network or permission error. Please try again.', offline: 'Offline – changes will sync when you are back online',
 cfgT: 'Firebase setup needed', cfgD: 'This copy of the game is not connected to a Firebase project yet. Paste your project settings into js/firebase-config.js (see README.md, “Setup”).',
 dataErr: 'Could not read the monuments file (data/monuments.json).', mapLoad: 'Loading map…', mapFail: 'Map not loaded: check your internet connection.', retry: 'Retry',
 lStreets: 'Streets (dark)', lStreetsLight: 'Streets (light)', lSat: 'Satellite + streets'
};
const t = (k, v) => { let s = T[k] || k; if (v) for (const x in v) s = s.replace('{' + x + '}', v[x]); return s; };

/* ---------- Utilities ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (n = 4) => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; const r = crypto.getRandomValues(new Uint32Array(n)); for (let i = 0; i < n; i++) s += a[r[i] % a.length]; return s; };
let toastT;
function toast(msg, type) { const el = $('#toast'); el.textContent = msg; el.className = 'toast show ' + (type || ''); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2800); }
const fmtDist = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km';
function hav(a, b) { const R = 6371000, r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
const fail = e => { console.error(e); toast(t('netErr'), 'bad'); };

/* ---------- Monuments data file ---------- */
async function loadMonuments() {
 const r = await fetch(DATA_URL, { cache: 'no-cache' });
 if (!r.ok) throw new Error('HTTP ' + r.status);
 const p = parseMonuments(await r.json());
 STAGES = p.stages; ARRIVE_M = p.arrive;
}

/* ---------- Firebase ---------- */
let app, auth, db;
if (CONFIGURED) {
 app = fb.initializeApp(CFG);
 auth = fb.getAuth(app);
 db = fb.initializeFirestore(app, EMU ? {} : { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
 if (EMU) { fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); fb.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
}
const D = (...p) => fb.doc(db, ...p);
const C = (...p) => fb.collection(db, ...p);
const SNAP = { serverTimestamps: 'estimate' };

/* server clock: offset between this device and the Firestore server */
let clockOff = 0;
const now = () => Date.now() + clockOff;
async function syncClock() {
 try {
  const r = D('users', user.uid), t0 = Date.now();
  await fb.setDoc(r, { seen: fb.serverTimestamp() });
  const s = await fb.getDocFromServer(r), t1 = Date.now(), ts = s.get('seen');
  if (ts) clockOff = Math.round(ts.toMillis() - (t0 + t1) / 2);
 } catch (e) { console.warn('clock sync', e); }
}

/* ---------- State ---------- */
let user = null, isAdminUser = false, adminName = '';
let curGameId = null;                    // meta/current (admins)
let gameId = null, gameDoc = null, gameLoaded = false;
let pub = {}, pubLoaded = false;          // games/{id}/groups      (everyone)
let priv = {};                            // games/{id}/private     (admins only)
let mems = [], memsLoaded = false;        // members of my group
let G = null;                             // merged view used by the UI
let S = null; try { S = JSON.parse(localStorage.getItem('erg_s')); } catch (e) { }
const setS = o => { S = o; try { o ? localStorage.setItem('erg_s', JSON.stringify(o)) : localStorage.removeItem('erg_s'); } catch (e) { } };
const ui = { screen: 'boot', view: 'map', gps: 'wait', demo: true, wasEnded: false, err: '', busy: false };
let shown = null;

const unsubs = {};
function listen(key, ref, cb) { stop(key); unsubs[key] = fb.onSnapshot(ref, cb, e => { console.warn(key, e); if (key === 'mems') { memsLoaded = true; mems = []; onState(); } }); }
function stop(key) { if (unsubs[key]) { unsubs[key](); delete unsubs[key]; } }

function watchGame(id) {
 if (id === gameId) return;
 ['game', 'pub', 'priv', 'mems'].forEach(stop);
 gameId = id; gameDoc = null; gameLoaded = false; pub = {}; pubLoaded = false; priv = {}; mems = []; memsLoaded = false; memsFor = null; build();
 if (!id) { onState(); return; }
 listen('game', D('games', id), s => { gameDoc = s.exists() ? s.data(SNAP) : null; gameLoaded = true; build(); onState(); });
 listen('pub', C('games', id, 'groups'), s => { pub = {}; s.forEach(d => pub[d.id] = d.data(SNAP)); pubLoaded = true; build(); onState(); });
 if (isAdminUser) listen('priv', C('games', id, 'private'), s => { priv = {}; s.forEach(d => priv[d.id] = d.data(SNAP)); build(); onState(); });
 watchMembers();
}
let memsFor = null;
function watchMembers() {
 const k = S && S.gameId === gameId && S.gid ? S.gid : null;
 if (k === memsFor) return;
 stop('mems'); memsFor = k; mems = []; memsLoaded = false;
 if (!k) return;
 listen('mems', C('games', gameId, 'groups', k, 'members'), s => { mems = []; s.forEach(d => mems.push({ id: d.id, ...d.data(SNAP) })); mems.sort((a, b) => (a.joinedAt?.toMillis?.() || 0) - (b.joinedAt?.toMillis?.() || 0)); memsLoaded = true; build(); onState(); });
}

function build() {
 if (!gameDoc) { G = null; return; }
 const d = gameDoc, st = d.startAt ? d.startAt.toMillis() : 0, dur = (d.durMin || 10) * 60000;
 G = { id: gameId, name: d.name, durMs: dur, status: d.status, hostUid: d.hostUid, startAt: st, endAt: st ? st + dur : 0, groups: {} };
 for (const [id, p] of Object.entries(pub)) {
  const pr = priv[id], done = {}, arrived = {};
  if (pr) Object.assign(done, pr.done || {}, ); else for (const k in (p.done || {})) done[k] = { w: 0 };
  if (pr) Object.assign(arrived, pr.arrived || {}); else if (p.atPlace && STAGES[p.stage]) arrived[STAGES[p.stage].id] = true;
  G.groups[id] = {
   id, name: p.name, bot: !!p.bot, adminUid: p.adminUid, adminName: p.adminName || 'Admin', done, arrived,
   wo: pr ? (pr.wo || {}) : {}, points: pr ? (pr.points || 0) : 0, code: pr ? pr.code : null,
   finishedAt: pr && pr.finishedAt ? pr.finishedAt.toMillis() : 0, finished: !!p.finished,
   members: id === memsFor ? mems : []
  };
 }
}

/* ---------- Game logic ---------- */
const myGroup = () => G && S && G.groups[S.gid];
const isAdmin = () => !!(S && S.role === 'admin' && isAdminUser);
const isHost = () => !!(G && user && G.hostUid === user.uid);
const stageIdx = g => { let i = 0; while (i < STAGES.length && g.done[STAGES[i].id]) i++; return i; };
const isEnded = () => !!G && (G.status === 'ended' || (G.status === 'running' && now() >= G.endAt));
function rank() { return Object.values(G.groups).map(g => ({ g, pts: g.points, fin: g.finishedAt || Infinity, n: stageIdx(g) })).sort((a, b) => b.pts - a.pts || a.fin - b.fin || b.n - a.n); }
const myAdminGroup = () => G && user && Object.values(G.groups).find(g => !g.bot && g.adminUid === user.uid);

function sessionState() { // 'ok' | 'pending' | 'gone'
 if (!S || !S.gid || !user) return 'gone';
 if (S.gameId !== gameId || !gameLoaded || !pubLoaded) return 'pending';
 if (!G) return 'gone';
 const g = G.groups[S.gid]; if (!g) return 'gone';
 if (S.role === 'admin') return g.adminUid === user.uid && isAdminUser ? 'ok' : 'gone';
 if (!memsLoaded) return 'pending';
 return mems.some(m => m.id === user.uid) ? 'ok' : 'gone';
}

const pubInit = (name, aName, bot) => ({ name, adminUid: user.uid, adminName: aName, bot, done: {}, stage: 0, atPlace: false, finished: false, createdAt: fb.serverTimestamp() });
const privInit = code => ({ code, done: {}, wo: {}, arrived: {}, points: 0, finishedAt: null });

async function addMyGroup(gid0, gname, aname) {
 for (let k = 0; ; k++) {
  const id = 'g' + uid(6), code = 'FR-' + uid(4), b = fb.writeBatch(db);
  b.set(D('games', gid0, 'groups', id), pubInit(gname, aname, false));
  b.set(D('games', gid0, 'private', id), privInit(code));
  b.set(D('codes', code), { gameId: gid0, groupId: id });
  try { await b.commit(); return id; } catch (e) { if (k >= 4) throw e; } // retry (e.g. code already taken)
 }
}
async function createGame(f) {
 const name = f.gname.value.trim() || 'Escape Room Erasmus', min = Math.max(1, Math.min(240, parseInt(f.dur.value) || 30));
 const an = f.aname.value.trim() || adminName || 'Admin', gn = f.grpn.value.trim() || 'Team Fraccacreta', nb = parseInt(f.bots.value) || 0;
 const id = uid(6);
 await fb.setDoc(D('games', id), { name, durMin: min, status: 'lobby', hostUid: user.uid, startAt: null, createdAt: fb.serverTimestamp() });
 const gid = await addMyGroup(id, gn, an);
 if (nb) {
  const b = fb.writeBatch(db), botN = ['Equipo Sol', 'Los Toros', 'Gli Svevi', 'Fraccacreta B'];
  for (let i = 0; i < nb; i++) { const bid = 'bot' + i; b.set(D('games', id, 'groups', bid), pubInit(botN[i], 'Bot', true)); b.set(D('games', id, 'private', bid), privInit(null)); }
  await b.commit();
 }
 await fb.setDoc(D('meta', 'current'), { gameId: id, updatedAt: fb.serverTimestamp() });
 setS({ gameId: id, gid, role: 'admin' }); watchGame(id); watchMembers(); ui.screen = 'resume'; onState();
}
const startGame = () => fb.updateDoc(D('games', G.id), { status: 'running', startAt: fb.serverTimestamp() }).catch(fail);
const endGame = () => fb.updateDoc(D('games', G.id), { status: 'ended' });

function progress(gid, pv, pb) {
 const b = fb.writeBatch(db);
 if (pv) b.update(D('games', G.id, 'private', gid), pv);
 if (pb) b.update(D('games', G.id, 'groups', gid), pb);
 return b.commit();
}
function solve(g, st, i, w) {
 const pts = Math.max(25, 100 - 25 * w), last = i + 1 >= STAGES.length;
 const pv = { ['done.' + st.id]: { w, pts, t: fb.serverTimestamp() }, points: fb.increment(pts) };
 const pb = { ['done.' + st.id]: true, stage: i + 1, atPlace: false };
 if (last) { pv.finishedAt = fb.serverTimestamp(); pb.finished = true; }
 return { pts, p: progress(g.id, pv, pb) };
}
function answer(o) {
 const g = myGroup(); if (!g || isEnded() || !isAdmin()) return;
 const i = stageIdx(g); if (i >= STAGES.length) return; const st = STAGES[i]; if (!g.arrived[st.id]) return;
 const wo = g.wo[st.id] || []; if (wo.includes(o)) return;
 if (o === st.a) { const r = solve(g, st, i, wo.length); r.p.catch(fail); toast(t('right', { p: r.pts }), 'ok'); }
 else { progress(g.id, { ['wo.' + st.id]: [...wo, o] }).catch(fail); toast(t('wrong'), 'bad'); }
}
const botNext = {}, botSkill = {};
function botTick() {
 if (!G || G.status !== 'running' || !isHost() || isEnded()) return;
 const n = now();
 for (const g of Object.values(G.groups)) {
  if (!g.bot || g.finished) continue;
  if (!botNext[g.id]) { botNext[g.id] = Math.max(n, G.startAt) + (8 + Math.random() * 12) * 1000; botSkill[g.id] = .55 + Math.random() * .3; continue; }
  if (n < botNext[g.id]) continue;
  botNext[g.id] = n + (12 + Math.random() * 20) * 1000;
  const i = stageIdx(g); if (i >= STAGES.length) continue; const st = STAGES[i], wo = g.wo[st.id] || [];
  if (Math.random() < botSkill[g.id]) solve(g, st, i, wo.length).p.catch(e => console.warn('bot', e));
  else progress(g.id, { ['wo.' + st.id]: [...wo, (st.a + 1) % st.o.length] }).catch(e => console.warn('bot', e));
 }
}

/* ---------- Routing ---------- */
function route() {
 if (!CONFIGURED) return 'config';
 if (ui.screen === 'boot' || ui.screen === 'resume' || ui.screen === 'lobby' || ui.screen === 'game') {
  if (S && S.gid) {
   const st = sessionState();
   if (st === 'ok') return G.status === 'lobby' ? 'lobby' : 'game';
   if (st === 'pending') return ui.screen === 'boot' ? 'resume' : ui.screen;
   const wasMember = S.role === 'member' && (ui.screen === 'lobby' || ui.screen === 'game');
   setS(null); watchMembers(); if (!isAdminUser) setTimeout(() => watchGame(null));
   if (wasMember) toast(t('removed'), 'bad');
  }
  return isAdminUser ? 'setup' : 'splash';
 }
 return ui.screen;
}
function onState() {
 const next = route();
 if (next !== ui.screen) { ui.screen = next; render(); return; }
 if (ui.screen === 'game') updateGame();
 else if (ui.screen === 'lobby') renderLobby();
 else if (ui.screen === 'setup' && !ui.typing) render();
}

/* ---------- Screens ---------- */
const brand = () => `<div class="logo"><img src="${LOGO}" alt="ITES A. Fraccacreta logo"></div><div class="eyebrow">ITES A. Fraccacreta · San Severo</div>`;
function render() {
 const A = $('#app'); shown = ui.screen;
 if (ui.screen !== 'game') destroyMap();
 switch (ui.screen) {
  case 'boot': case 'resume': A.innerHTML = `<div class="boot"><div><div class="spin"></div>${t('loading')}</div></div>`; break;
  case 'config': A.innerHTML = `<div class="scr center">${brand()}<div class="col"><div class="card"><h2>${t('cfgT')}</h2><p class="lead">${t('cfgD')}</p></div></div></div>`; break;
  case 'dataErr': A.innerHTML = `<div class="scr center">${brand()}<div class="col"><div class="card"><h2>${t('dataErr')}</h2><p class="lead"><code>${esc(ui.err)}</code></p></div></div></div>`; break;
  case 'splash': A.innerHTML = `<div class="scr splash center">${brand()}
   <h1>Escape Room<br><span class="grad">Erasmus</span></h1><p class="sub">${t('sub')}</p>
   <div class="col"><div class="stack"><button class="btn pri big" data-act="toJoin">${t('start')}</button><button class="btn ghost" data-act="toAdmin">${t('adminLogin')}</button></div></div>
   <div class="eu"><img src="${EU}" alt="Co-funded by the European Union"></div></div>`; break;
  case 'join': A.innerHTML = `<div class="scr"><div class="col">
   <div class="eyebrow">${t('start')}</div><h2 style="font-size:26px">${t('joinT')}</h2><p class="sub">${t('joinD')}</p>
   <form class="card" data-submit="join"><label>${t('gcode')}<input class="inp" name="code" autocomplete="off" autocapitalize="characters" placeholder="FR-XXXX" style="text-transform:uppercase;letter-spacing:.1em" required></label>
   <label>${t('yname')}<input class="inp" name="name" autocomplete="given-name" maxlength="40"></label><div class="err" id="err">${esc(ui.err)}</div>
   <button class="btn pri">${t('join')}</button></form><button class="btn ghost" data-act="toSplash">${t('back')}</button></div></div>`; break;
  case 'admin': A.innerHTML = `<div class="scr"><div class="col">
   <div class="eyebrow">${t('adminLogin')}</div>
   <form class="card" data-submit="login"><label>${t('email')}<input class="inp" name="email" type="email" autocomplete="username" required></label>
   <label>${t('pwd')}<input class="inp" name="pwd" type="password" autocomplete="current-password" required></label><div class="err" id="err">${esc(ui.err)}</div>
   <button class="btn pri">${t('login')}</button></form><button class="btn ghost" data-act="toSplash">${t('back')}</button></div></div>`; break;
  case 'setup': A.innerHTML = renderSetup(); break;
  case 'lobby': A.innerHTML = '<div class="scr" id="lobby"></div>'; renderLobby(); break;
  case 'game': mountGame(); break;
 }
}
function renderSetup() {
 const ok = G && G.id === curGameId && !isEnded(), mine = ok && myAdminGroup();
 const who = `<div class="row"><span class="note">${t('loggedAs', { e: esc(user && user.email || '') })}</span><button class="btn sm ghost" data-act="logout">${t('logout')}</button></div>`;
 let body;
 if (curGameId && !gameLoaded) body = `<div class="boot" style="min-height:120px"><div class="spin"></div></div>`;
 else if (ok) {
  const list = Object.values(G.groups).filter(g => !g.bot).map(g => `<div class="mem"><span>${esc(g.name)}</span><span class="mut small">${esc(g.adminName)}</span></div>`).join('');
  body = `<div class="card"><div class="eyebrow">${t('active')}</div><div class="row"><b>${esc(G.name)}</b><span class="tag">${esc(G.status)}</span></div>
   <div class="mut small">${t('groupsIn')}</div><div class="stk">${list}</div>
   ${mine ? `<button class="btn pri" data-act="rejoin">${t('rejoin')}</button>` : ''}</div>
   ${!mine ? (G.status === 'lobby' ? `<form class="card" data-submit="addGroup"><h3>${t('addT')}</h3>
    <label>${t('aname')}<input class="inp" name="aname" value="${esc(adminName)}" autocomplete="given-name" maxlength="40"></label>
    <label>${t('grpn')}<input class="inp" name="grpn" maxlength="40" required></label><button class="btn pri">${t('addGroup')}</button></form>` : `<div class="card"><p class="note">${t('notInLobby')}</p></div>`) : ''}
   <button class="btn danger" data-act="newGame">${t('newGame')}</button>`;
 } else body = `<h2 style="font-size:26px">${t('setupT')}</h2>
   <form class="card" data-submit="create"><label>${t('gname')}<input class="inp" name="gname" value="Escape Room Erasmus" maxlength="60"></label>
   <label>${t('dur')}<input class="inp" name="dur" type="number" min="1" max="240" value="30"></label>
   <label>${t('aname')}<input class="inp" name="aname" value="${esc(adminName)}" autocomplete="given-name" maxlength="40"></label>
   <label>${t('grpn')}<input class="inp" name="grpn" value="Team Fraccacreta" maxlength="40"></label>
   <label>${t('bots')}<select class="inp" name="bots"><option selected>0</option><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
   <button class="btn pri">${t('create')}</button></form>`;
 return `<div class="scr"><div class="col"><div class="eyebrow">${t('adminLogin')}</div>${who}${body}</div></div>`;
}
function renderLobby() {
 const g = myGroup(), adm = isAdmin(); const el = $('#lobby'); if (!el || !g) return;
 const others = Object.values(G.groups).filter(x => x.id !== g.id);
 el.innerHTML = `<div class="col"><div class="eyebrow">${t('lobbyT')}</div><h2 style="font-size:24px">${esc(G.name)}</h2>
  <div class="card"><div class="mut" style="font-size:12px;font-weight:600">${adm ? t('grpCode') + ' · ' : ''}${esc(g.name)}</div>${adm ? `<div class="codebox" id="code">${esc(g.code || '')}</div><div class="note">${t('shareCode')}</div>` : ''}</div>
  <div class="card"><h3>${t('members')} (${g.members.length + 1})</h3><div class="stk">
  <div class="mem"><span>${esc(g.adminName)}</span><span class="tag">${t('admTag')}</span></div>
  ${g.members.map(m => `<div class="mem"><span>${esc(m.name)}${m.sim ? ' <span class="mut">·sim</span>' : ''}${user && m.id === user.uid ? ` <span class="tag">${t('youTag')}</span>` : ''}</span>${adm ? `<button class="btn sm ghost" data-act="rm" data-mid="${esc(m.id)}">${t('rm')}</button>` : ''}</div>`).join('')}</div>
  ${adm ? `<button class="btn ghost" data-act="addSim">${t('addSim')}</button>` : ''}</div>
  ${others.length ? `<div class="card"><h3>${t('groupsIn')}</h3><div class="stk">${others.map(x => `<div class="mem"><span>${esc(x.name)}</span>${x.bot ? `<span class="tag bot">${t('botTag')}</span>` : ''}</div>`).join('')}</div></div>` : ''}
  ${adm && isHost() ? `<button class="btn pri big" data-act="startGame">${t('startGame')}</button>` : `<p class="sub" style="text-align:center">${t('waiting')}${adm ? '<br><span class="note">' + t('waitingHost') + '</span>' : ''}</p>`}</div>`;
}

/* ---------- Game screen ---------- */
let map = null, meM = null, accC = null, stM = {}, watchId = null, myPos = null, simPos = null, lastGps = 0, firstFix = true, toStage = null;
const icoMap = '<svg viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>';
const icoPin = '<svg viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const icoTeam = '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4.5 2 4.5 4.5"/></svg>';
function mountGame() {
 destroyMap(); ui.view = ui.view || 'map'; ui.wasEnded = isEnded();
 $('#app').innerHTML = `<div class="gm view-${ui.view}" id="gm">
  <header class="top"><div class="brand"><img src="${LOGO}" alt=""><div><b id="hG"></b><small id="hS"></small></div></div><div class="tm" id="tm">--:--</div><div class="tr" id="hR"></div></header>
  <main class="main"><section class="pane pmap" id="pMap"><div id="map"></div>
    <div class="mapbar"><span class="chip" id="gpsChip"></span><button class="chip" data-act="center">◎ ${t('center')}</button><a class="chip" id="dirBtn" target="_blank" rel="noopener">↗ ${t('directions')}</a><button class="chip" data-act="demo" id="demoBtn">${t('demo')}</button><button class="chip" data-act="goStage" id="goBtn">${icoPin.replace('<svg', '<svg width="14" height="14" style="stroke:currentColor;fill:none"')} ${t('goStage')}</button></div></section>
   <div class="side"><section class="pane pstage" id="pStage"></section><section class="pane pteams" id="pTeams"></section></div></main>
  <nav class="nav"><button data-act="tab" data-v="map">${icoMap}${t('tMap')}</button><button data-act="tab" data-v="stage">${icoPin}${t('tStage')}</button><button data-act="tab" data-v="teams">${icoTeam}${t('tTeams')}</button></nav><div id="endHost"></div></div>`;
 initMap(); startGps(); updateGame(); tickTimer();
}
function updateGame() {
 const g = myGroup(); if (!g || !$('#gm')) return;
 $('#hG').textContent = G.name; $('#hS').textContent = g.name + (isAdmin() ? ' · ' + t('admTag') : '');
 $('#hR').innerHTML = isAdmin() ? `<div class="pts">${g.points}<small>${t('points')}</small></div>` : '';
 renderStage(); renderTeams(); updateMap(); updMapBar(); updDist(); renderEnd();
}
function renderStage() {
 const g = myGroup(), el = $('#pStage'), adm = isAdmin(), idx = stageIdx(g), n = STAGES.length; if (!el) return;
 const dots = STAGES.map((s, i) => { const d = g.done[s.id]; return `<span class="dot ${d ? (d.w ? 'w' : 'ok') : i === idx ? 'cur' : ''}">${i + 1}</span>`; }).join('<i class="ln"></i>');
 let b = '';
 if (idx >= n) b = `<div class="card" style="align-items:center;text-align:center"><div class="big">🏁</div><h3>${t('allDone')}</h3><p class="note">${t('allDoneD')}</p></div>`;
 else {
  const st = STAGES[idx], arr = !!g.arrived[st.id];
  const head = `<div class="row"><div class="eyebrow">${t('stageN', { n: idx + 1, m: n })}</div><span class="tag ${arr ? '' : 'bot'}">${arr ? t('atPlace') : t('enRoute')}</span></div><h2>${esc(st.n)}</h2><div class="mut">${esc(st.c)}</div>`;
  const hint = `<div class="quote"><span class="eyebrow">${t('hint')}</span><br>${esc(st.h)}</div>`;
  if (!adm) b = `<div class="card">${head}${hint}<div class="note">${t('onlyAdmin')}</div></div>`;
  else if (!arr) b = `<div class="card">${head}${hint}</div><div class="card"><div class="row"><span class="mut">${t('distance')}</span><b id="dist">–</b></div><button class="btn pri" data-act="arrived" id="arrBtn">${t('arrived')}</button><div class="note" id="arrNote"></div></div>`;
  else {
   const wo = g.wo[st.id] || [];
   b = `<div class="card">${head}</div><div class="card"><div class="eyebrow">${t('explain')}</div><p>${esc(st.i)}</p></div>
   <div class="card"><div class="eyebrow">${t('question')}</div><h3>${esc(st.q)}</h3><div class="stk">${st.o.map((o, i) => `<button class="opt" data-act="answer" data-o="${i}" ${wo.includes(i) ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div></div>`;
  }
 }
 el.innerHTML = `<div class="stk"><div class="dots">${dots}</div>${b}</div>`;
}
function segBar(g) { const i0 = stageIdx(g); return `<div class="segs">${STAGES.map((s, i) => { const d = g.done[s.id]; return `<i class="${d ? (d.w ? 'w' : 'ok') : i === i0 ? 'cur' : ''}"></i>`; }).join('')}</div>`; }
function renderTeams() {
 const el = $('#pTeams'); if (!el) return; const adm = isAdmin();
 const gs = Object.values(G.groups).sort((a, b) => (b.id === S.gid) - (a.id === S.gid) || a.name.localeCompare(b.name));
 let h = `<div class="stk"><div class="eyebrow">${t('teamsT')}</div>` + gs.map(g => `<div class="team ${g.id === S.gid ? 'me' : ''}"><div class="row"><b>${esc(g.name)} <span class="tag ${g.bot ? 'bot' : ''}">${g.id === S.gid ? t('youTag') : g.bot ? t('botTag') : 'TEAM'}</span></b><span class="mut">${stageIdx(g)}/${STAGES.length}${adm ? ' · ' + t('pt', { p: g.points }) : ''}</span></div>${segBar(g)}</div>`).join('');
 if (adm && isHost() && G.status === 'running' && !isEnded()) h += `<button class="btn danger" data-act="endNow">${t('endNow')}</button>`;
 el.innerHTML = h + '</div>';
}
function renderEnd() {
 const host = $('#endHost'); if (!host) return;
 if (!isEnded()) { host.innerHTML = ''; return; }
 let b;
 if (isAdmin()) {
  const r = rank();
  b = `<div class="eyebrow center">${t('endT')}</div><div class="big center" style="text-align:center">🏆</div><div class="eyebrow" style="text-align:center">${t('winner')}</div><div class="win grad" id="winner">${esc(r[0] ? r[0].g.name : '–')}</div>
  <div class="card"><div class="eyebrow">${t('rank')}</div>${r.map((x, i) => `<div class="mem"><span><b>${i + 1}.</b> ${esc(x.g.name)}</span><span>${t('pt', { p: x.pts })} · ${x.n}/${STAGES.length}</span></div>`).join('')}<div class="note">${t('tiebreak')}</div></div>
  <button class="btn pri" data-act="newAfter">${t('newMatch')}</button>`;
 } else b = `<div class="big" style="text-align:center">⏱️</div><div class="win">${t('endT')}</div><p class="sub" style="text-align:center">${t('endMem')}</p>`;
 host.innerHTML = `<div class="ov"><div class="col">${b}</div></div>`;
}
let endTried = false;
function tickTimer() {
 const el = $('#tm'); if (!el || !G) return;
 const ms = G.status === 'lobby' ? G.durMs : G.status === 'ended' ? 0 : Math.max(0, G.endAt - now()), s = Math.ceil(ms / 1000);
 el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); el.classList.toggle('low', G.status === 'running' && s <= 60 && s > 0);
 const e = isEnded(); if (e !== ui.wasEnded) { ui.wasEnded = e; updateGame(); }
}

/* ---------- Map (streets visible) + GPS ---------- */
let L_ = null;
const pinIcon = (n, c) => L_.divIcon({ className: '', html: `<div class="pin ${c}">${n}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] });
function waitLeaflet() { return new Promise(res => { let k = 0; const chk = () => { if (window.L && window.L.map) return res(true); if (++k > 100) return res(false); setTimeout(chk, 100); }; chk(); }); }
async function initMap() {
 const box = $('#map'); if (!box) return;
 box.innerHTML = `<div class="mapfail">${t('mapLoad')}</div>`;
 const ok = await waitLeaflet();
 if ($('#map') !== box || map) return;
 if (!ok) { box.innerHTML = `<div class="mapfail"><div>${t('mapFail')}<br><br><button class="btn sm" data-act="retryMap">${t('retry')}</button></div></div>`; return; }
 box.innerHTML = ''; L_ = window.L;
 map = L_.map('map', { zoomControl: false, preferCanvas: true }).setView([41.2, 16.2], 8);
 const osmA = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
 const dark = L_.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { subdomains: 'abcd', maxZoom: 20, attribution: osmA + ' &copy; <a href="https://carto.com/attributions">CARTO</a>' });
 const light = L_.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: osmA });
 const ES = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
 const sat = L_.layerGroup([
  L_.tileLayer(ES + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' }),
  L_.tileLayer(ES + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 }),
  L_.tileLayer(ES + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 })
 ]);
 let base = localStorage.getItem('erg_layer') || 'dark';
 const layers = { [t('lStreets')]: dark, [t('lStreetsLight')]: light, [t('lSat')]: sat };
 const byKey = { dark, light, sat };
 (byKey[base] || dark).addTo(map);
 L_.control.layers(layers, null, { position: 'bottomright' }).addTo(map);
 L_.control.zoom({ position: 'bottomleft' }).addTo(map);
 map.on('baselayerchange', e => { const k = Object.keys(byKey).find(k => byKey[k] === e.layer); if (k) localStorage.setItem('erg_layer', k); });
 let terr = 0; dark.on('tileerror', () => { if (++terr === 6 && map.hasLayer(dark)) { map.removeLayer(dark); light.addTo(map); } });
 L_.polyline(STAGES.map(s => s.ll), { color: '#3b82ff', weight: 2, opacity: .55, dashArray: '6 8' }).addTo(map);
 stM = {}; STAGES.forEach((s, i) => { const m = L_.marker(s.ll, { icon: pinIcon(i + 1, 'p-lock') }).addTo(map); m.bindTooltip(esc(s.n), { direction: 'top', offset: [0, -16] }); m._k = ''; stM[s.id] = m; });
 const fit = () => { if (!map) return; map.invalidateSize(); map.fitBounds(L_.latLngBounds(STAGES.map(s => s.ll)), { padding: [50, 50], maxZoom: 16, animate: false }); };
 fit(); setTimeout(fit, 300);
 updateMap(); const p = curPos(); if (p) drawMe(p, 30);
}
function destroyMap() { if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; } if (map) { map.remove(); map = null; } meM = null; accC = null; toStage = null; stM = {}; firstFix = true; }
function updateMap() {
 if (!map) return; const g = myGroup(), idx = stageIdx(g);
 STAGES.forEach((s, i) => { const d = g.done[s.id], c = d ? (d.w ? 'p-w' : 'p-ok') : i === idx ? 'p-cur' : 'p-lock', m = stM[s.id]; if (m && m._k !== c) { m.setIcon(pinIcon(i + 1, c)); m._k = c; } });
 updLine();
}
function updLine() {
 if (!map) return; const g = myGroup(), i = stageIdx(g), p = curPos();
 if (!p || i >= STAGES.length) { if (toStage) { map.removeLayer(toStage); toStage = null; } return; }
 const ll = [p, STAGES[i].ll];
 if (!toStage) toStage = L_.polyline(ll, { color: '#22d3ee', weight: 3, opacity: .8, dashArray: '2 8', interactive: false }).addTo(map); else toStage.setLatLngs(ll);
}
const curPos = () => (ui.demo && simPos) ? simPos : myPos;
function drawMe(ll, acc) {
 if (!map) return;
 if (!meM) { meM = L_.circleMarker(ll, { radius: 8, color: '#fff', weight: 2, fillColor: '#22d3ee', fillOpacity: 1 }).addTo(map); accC = L_.circle(ll, { radius: acc || 30, color: '#22d3ee', weight: 1, opacity: .5, fillOpacity: .08, interactive: false }).addTo(map); }
 else { meM.setLatLng(ll); accC.setLatLng(ll); accC.setRadius(acc || 30); }
 updLine();
}
function startGps() {
 if (!window.isSecureContext) { ui.gps = 'https'; updMapBar(); return; }
 if (!navigator.geolocation) { ui.gps = 'na'; updMapBar(); return; }
 ui.gps = 'wait';
 watchId = navigator.geolocation.watchPosition(p => {
  const n = Date.now(); if (n - lastGps < 2500) return; lastGps = n;
  const ll = [p.coords.latitude, p.coords.longitude]; const moved = !myPos || hav(myPos, ll) > 4; myPos = ll; ui.gps = 'ok';
  if (moved) { if (!(ui.demo && simPos)) drawMe(ll, p.coords.accuracy); updDist(); }
  if (firstFix && map) { firstFix = false; if (Math.min(...STAGES.map(s => hav(ll, s.ll))) < 150000) map.fitBounds(L_.latLngBounds(STAGES.map(s => s.ll).concat([ll])), { padding: [50, 50] }); }
  updMapBar();
 }, () => { ui.gps = 'err'; updMapBar(); }, { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 });
}
function updMapBar() {
 const c = $('#gpsChip'); if (!c) return;
 const m = { wait: t('gpsWait'), ok: t('gpsOk'), err: t('gpsErr'), na: t('gpsNa'), https: t('gpsHttps') };
 c.textContent = (ui.gps === 'ok' ? '● ' : '○ ') + m[ui.gps]; c.style.color = ui.gps === 'ok' ? 'var(--ok)' : '';
 const d = $('#demoBtn'); if (d) d.classList.toggle('on', ui.demo);
 const g = $('#goBtn'); if (g) g.style.display = ui.demo ? '' : 'none';
 const dir = $('#dirBtn'), gr = myGroup(), i = gr ? stageIdx(gr) : 99;
 if (dir) { if (i < STAGES.length) { const [la, ln] = STAGES[i].ll; dir.href = `https://www.google.com/maps/dir/?api=1&destination=${la},${ln}&travelmode=walking`; dir.style.display = ''; } else dir.style.display = 'none'; }
}
function updDist() {
 const el = $('#dist'); if (!el) return; const g = myGroup(), i = stageIdx(g); if (i >= STAGES.length) return;
 const p = curPos(), b = $('#arrBtn'), nt = $('#arrNote');
 if (!p) { el.textContent = '–'; b.disabled = !ui.demo; nt.textContent = t('noGps'); return; }
 const d = hav(p, STAGES[i].ll); el.textContent = fmtDist(d);
 const ok = ui.demo || d <= ARRIVE_M; b.disabled = !ok; nt.textContent = ok ? '' : t('tooFar', { m: ARRIVE_M });
}

/* ---------- Actions ---------- */
async function ensureUser() { if (!auth.currentUser) await fb.signInAnonymously(auth); return auth.currentUser; }
async function act(a, el) {
 const err = m => { ui.err = m; const e = $('#err'); if (e) e.textContent = m; };
 switch (a) {
  case 'toSplash': ui.screen = 'splash'; ui.err = ''; render(); break;
  case 'toJoin': ui.screen = 'join'; ui.err = ''; render(); break;
  case 'toAdmin': ui.screen = isAdminUser ? 'setup' : 'admin'; ui.err = ''; render(); break;
  case 'login': {
   err('');
   try {
    const c = await fb.signInWithEmailAndPassword(auth, el.email.value.trim(), el.pwd.value);
    await onUser(c.user);
    if (!isAdminUser) { await fb.signOut(auth); return err(t('notAdmin')); }
    ui.screen = 'setup'; render();
   } catch (e) { console.warn(e); err(String(e.code || '').startsWith('auth/') ? t('badPwd') : t('netErr')); }
   break;
  }
  case 'logout': ['game', 'pub', 'priv', 'mems', 'meta'].forEach(stop); setS(null); gameId = null; G = null; await fb.signOut(auth); ui.screen = 'splash'; render(); break;
  case 'create': ui.typing = false; createGame(el).catch(fail); break;
  case 'addGroup': {
   ui.typing = false;
   try { const an = el.aname.value.trim() || adminName || 'Admin', gid = await addMyGroup(G.id, el.grpn.value.trim() || 'Team', an); setS({ gameId: G.id, gid, role: 'admin' }); watchMembers(); ui.screen = 'resume'; onState(); }
   catch (e) { fail(e); }
   break;
  }
  case 'rejoin': { const g = myAdminGroup(); if (!g) break; setS({ gameId: G.id, gid: g.id, role: 'admin' }); watchMembers(); ui.screen = 'resume'; onState(); break; }
  case 'newGame': if (confirm(t('confirmNew'))) { ui.typing = false; setS(null); watchMembers(); curGameId = null; watchGame(null); ui.screen = 'setup'; render(); } break;
  case 'newAfter': setS(null); watchMembers(); curGameId = null; watchGame(null); ui.screen = 'setup'; render(); break;
  case 'join': {
   if (ui.busy) return;
   const code = el.code.value.trim().toUpperCase(), name = el.name.value.trim().slice(0, 40);
   if (!name) return err(t('needName'));
   ui.busy = true; err('');
   try {
    const u = await ensureUser();
    const c = await fb.getDoc(D('codes', code));
    if (!c.exists()) return err(t('badCode'));
    const { gameId: gid0, groupId } = c.data();
    const gd = await fb.getDoc(D('games', gid0));
    if (!gd.exists()) return err(t('badCode'));
    const gv = gd.data(); if (gv.status === 'ended' || (gv.status === 'running' && gv.startAt && now() >= gv.startAt.toMillis() + gv.durMin * 60000)) return err(t('gEnded'));
    await fb.setDoc(D('games', gid0, 'groups', groupId, 'members', u.uid), { name, code, role: 'member', joinedAt: fb.serverTimestamp() });
    setS({ gameId: gid0, gid: groupId, role: 'member' }); watchGame(gid0); watchMembers(); ui.screen = 'resume'; render();
   } catch (e) { console.warn(e); err(e.code === 'permission-denied' ? t('badCode') : t('netErr')); }
   finally { ui.busy = false; }
   break;
  }
  case 'addSim': { const nm = ['Carlos', 'Lucía', 'Pablo', 'Marta', 'Diego', 'Sofía', 'Álvaro', 'Elena']; fb.setDoc(D('games', G.id, 'groups', S.gid, 'members', 'sim' + uid(6)), { name: nm[Math.floor(Math.random() * nm.length)], role: 'member', sim: true, joinedAt: fb.serverTimestamp() }).catch(fail); break; }
  case 'rm': fb.deleteDoc(D('games', G.id, 'groups', S.gid, 'members', el.dataset.mid)).catch(fail); break;
  case 'startGame': if (confirm(t('confirmStart'))) startGame(); break;
  case 'tab': ui.view = el.dataset.v; $('#gm').className = 'gm view-' + ui.view; if (ui.view === 'map' && map) setTimeout(() => map.invalidateSize(), 60); break;
  case 'arrived': { const g = myGroup(), st = STAGES[stageIdx(g)]; if (st && isAdmin()) progress(g.id, { ['arrived.' + st.id]: true }, { atPlace: true }).catch(fail); break; }
  case 'answer': answer(parseInt(el.dataset.o)); break;
  case 'endNow': if (confirm(t('confirmEnd'))) endGame().catch(fail); break;
  case 'demo': ui.demo = !ui.demo; if (!ui.demo && meM && myPos) drawMe(myPos); updMapBar(); updDist(); updLine(); break;
  case 'goStage': { const g = myGroup(), i = stageIdx(g); if (i >= STAGES.length) break; simPos = STAGES[i].ll.slice(); drawMe(simPos, 20); if (map) map.flyTo(simPos, 17, { duration: 1.2 }); updDist(); break; }
  case 'retryMap': initMap(); break;
  case 'center': { const p = curPos(); if (map && p) map.flyTo(p, 17, { duration: .8 }); break; }
 }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act, b); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target.closest('[data-submit]'); if (f) act(f.dataset.submit, f); });
document.addEventListener('input', e => { if (ui.screen === 'setup' && e.target.closest('form')) ui.typing = true; });

/* ---------- Start-up ---------- */
async function onUser(u) {
 user = u; isAdminUser = false; adminName = '';
 if (u && !u.isAnonymous) {
  try { const a = await fb.getDoc(D('admins', u.uid)); isAdminUser = a.exists(); adminName = isAdminUser ? (a.get('name') || '') : ''; } catch (e) { console.warn('admin check', e); }
 }
 stop('meta');
 if (isAdminUser) listen('meta', D('meta', 'current'), s => { curGameId = s.exists() ? s.get('gameId') : null; if (!(S && S.gid)) watchGame(curGameId); onState(); });
 if (u) syncClock();
}
function offlineBanner() {
 let b = $('#offline');
 if (navigator.onLine) { if (b) b.remove(); return; }
 if (!b) { b = document.createElement('div'); b.id = 'offline'; b.className = 'offline'; b.textContent = t('offline'); document.body.appendChild(b); }
}
addEventListener('online', offlineBanner); addEventListener('offline', offlineBanner);

async function boot() {
 try { await loadMonuments(); } catch (e) { ui.err = String(e.message || e); ui.screen = 'dataErr'; render(); return; }
 if (!CONFIGURED) { ui.screen = 'config'; render(); return; }
 offlineBanner();
 let first = true;
 fb.onAuthStateChanged(auth, async u => {
  if (u && user && u.uid === user.uid && !first) return;
  if (!first && !u) { user = null; isAdminUser = false; return; }
  await onUser(u);
  if (first) {
   first = false;
   if (S && S.gid && u) { watchGame(S.gameId); watchMembers(); ui.screen = 'boot'; }
   else { setS(null); ui.screen = isAdminUser ? 'setup' : 'splash'; }
   onState(); render();
  }
 });
 setInterval(() => {
  if (ui.screen === 'game') tickTimer();
  if (G && isAdmin() && G.status === 'running' && now() >= G.endAt && !endTried) { endTried = true; endGame().catch(e => console.warn('auto end', e)); }
  botTick();
 }, 1000);
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
boot();

// exposed for tests and debugging
window.__erg = { parseMonuments, get state() { return { screen: ui.screen, S, G, clockOff, isAdminUser, uid: user && user.uid }; } };
