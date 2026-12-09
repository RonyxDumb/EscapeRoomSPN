/* Escape Room Erasmus · ITES A. Fraccacreta
   Single-phone game: press Start, walk to the monuments, answer, get your result.
   No server, no accounts. Progress is saved on this phone (localStorage). */
import { parseMonuments } from './monuments.js';

const LOGO = 'assets/logo-fraccacreta.jpg', EU = 'assets/eu-cofunded.jpg';
const KEY = 'erg_play_v2';
let STAGES = [], ARRIVE_M = 150, DUR_MIN = 60;

/* ---------- Utilities ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let toastT;
function toast(msg, type) { const el = $('#toast'); el.textContent = msg; el.className = 'toast show ' + (type || ''); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600); }
const fmtDist = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km';
const fmtTime = ms => { const s = Math.max(0, Math.round(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
function hav(a, b) { const R = 6371000, r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }

/* ---------- Game state (saved on this phone) ---------- */
let G = null; // { team, startAt, endAt, done:{id:{w,pts}}, wo:{id:[i]}, arrived:{id:true}, finishedAt }
try { G = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
const save = () => { try { G ? localStorage.setItem(KEY, JSON.stringify(G)) : localStorage.removeItem(KEY); } catch (e) { } };
const stageIdx = () => { let i = 0; while (i < STAGES.length && G.done[STAGES[i].id]) i++; return i; };
const points = () => Object.values(G.done).reduce((s, d) => s + d.pts, 0);
const isOver = () => !!G && (!!G.finishedAt || Date.now() >= G.endAt);
const ui = { screen: 'splash', view: 'map', gps: 'wait', demo: false };

function newGame(team) {
 const now = Date.now();
 G = { team: team || 'My team', startAt: now, endAt: now + DUR_MIN * 60000, done: {}, wo: {}, arrived: {}, finishedAt: 0 };
 save(); ui.view = 'stage'; show('game');
}
function answer(o) {
 if (isOver()) return;
 const i = stageIdx(); if (i >= STAGES.length) return; const st = STAGES[i]; if (!G.arrived[st.id]) return;
 const wo = (G.wo[st.id] = G.wo[st.id] || []); if (wo.includes(o)) return;
 if (o === st.a) {
  const pts = Math.max(25, 100 - 25 * wo.length);
  G.done[st.id] = { w: wo.length, pts };
  if (stageIdx() >= STAGES.length) G.finishedAt = Date.now();
  toast(`Correct! +${pts} points`, 'ok');
 } else { wo.push(o); toast('Wrong, try again (−25 points on this stage)', 'bad'); }
 save(); updateGame();
}

/* ---------- Screens ---------- */
const brand = () => `<div class="logo"><img src="${LOGO}" alt="ITES A. Fraccacreta logo"></div><div class="eyebrow">ITES A. Fraccacreta · San Severo</div>`;
function show(s) { ui.screen = s; render(); }
function render() {
 const A = $('#app');
 if (ui.screen !== 'game') destroyMap();
 switch (ui.screen) {
  case 'dataErr': A.innerHTML = `<div class="scr center">${brand()}<div class="col"><div class="card"><h2>Could not read the monuments file</h2><p class="lead"><code>${esc(ui.err)}</code></p></div></div></div>`; break;
  case 'splash': A.innerHTML = `<div class="scr splash center">${brand()}
   <h1>Escape Room<br><span class="grad">Erasmus</span></h1><p class="sub">Timed monument hunt · ${STAGES.length} stages · ${DUR_MIN} min</p>
   <div class="col"><div class="stack">
    ${G && !isOver() ? `<button class="btn pri big" data-act="resume">Continue game</button>` : ''}
    ${G && isOver() ? `<button class="btn pri big" data-act="result">See your result</button>` : ''}
    <button class="btn ${G ? 'ghost' : 'pri big'}" data-act="toStart">${G ? 'New game' : 'Start!'}</button>
   </div></div>
   <div class="eu"><img src="${EU}" alt="Co-funded by the European Union"></div></div>`; break;
  case 'start': A.innerHTML = `<div class="scr"><div class="col">
   <div class="eyebrow">New game</div><h2 style="font-size:26px">Ready?</h2>
   <p class="sub">Walk to each monument, read the clue, answer the question. You have <b>${DUR_MIN} minutes</b>. Right at the first try = 100 points, −25 for every wrong try.</p>
   <form class="card" data-submit="go"><label>Team name<input class="inp" name="team" maxlength="40" placeholder="My team" autocomplete="off"></label>
   <button class="btn pri big">Start!</button></form><button class="btn ghost" data-act="toSplash">Back</button></div></div>`; break;
  case 'game': mountGame(); break;
  case 'result': A.innerHTML = renderResult(); break;
 }
}
function renderResult() {
 const pts = points(), max = STAGES.length * 100, n = Object.keys(G.done).length;
 const used = (G.finishedAt || Math.min(Date.now(), G.endAt)) - G.startAt;
 const all = n === STAGES.length;
 const rows = STAGES.map((s, i) => { const d = G.done[s.id]; return `<div class="mem"><span><b>${i + 1}.</b> ${esc(s.n)}</span><span class="${d ? '' : 'mut'}">${d ? d.pts + ' pts' + (d.w ? ` · ${d.w} wrong` : '') : 'not done'}</span></div>`; }).join('');
 return `<div class="scr"><div class="col">
  <div class="eyebrow" style="text-align:center">${all ? 'All stages completed!' : "Time's up!"}</div>
  <div class="big" style="text-align:center">${all ? '🏆' : '⏱️'}</div>
  <div class="win">${esc(G.team)}</div>
  <div class="win grad" id="score" style="font-size:44px">${pts} <span style="font-size:20px">/ ${max}</span></div>
  <div class="card"><div class="row"><span class="mut">Stages</span><b>${n} / ${STAGES.length}</b></div><div class="row"><span class="mut">Time</span><b>${fmtTime(used)}</b></div></div>
  <div class="card"><div class="eyebrow">Your stages</div>${rows}</div>
  <button class="btn pri" data-act="toStart">Play again</button><button class="btn ghost" data-act="toSplash">Home</button></div></div>`;
}

/* ---------- Game screen ---------- */
let map = null, meM = null, accC = null, stM = {}, watchId = null, myPos = null, simPos = null, lastGps = 0, firstFix = true, toStage = null;
const icoMap = '<svg viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>';
const icoPin = '<svg viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
function mountGame() {
 destroyMap();
 $('#app').innerHTML = `<div class="gm view-${ui.view}" id="gm">
  <header class="top"><div class="brand"><img src="${LOGO}" alt=""><div><b>${esc(G.team)}</b><small id="hS"></small></div></div><div class="tm" id="tm">--:--</div><div class="tr"><div class="pts" id="pts"></div></div></header>
  <main class="main"><section class="pane pmap" id="pMap"><div id="map"></div>
    <div class="mapbar"><span class="chip" id="gpsChip"></span><button class="chip" data-act="center">◎ Center on me</button><a class="chip" id="dirBtn" target="_blank" rel="noopener">↗ Directions</a><button class="chip" data-act="demo" id="demoBtn">Demo</button><button class="chip" data-act="goStage" id="goBtn">${icoPin.replace('<svg', '<svg width="14" height="14" style="stroke:currentColor;fill:none"')} Go to stage</button></div></section>
   <div class="side"><section class="pane pstage" id="pStage"></section></div></main>
  <nav class="nav"><button data-act="tab" data-v="map">${icoMap}Map</button><button data-act="tab" data-v="stage">${icoPin}Stage</button></nav></div>`;
 initMap(); startGps(); updateGame(); tick();
}
function updateGame() {
 if (!$('#gm')) return;
 if (isOver()) { show('result'); return; }
 $('#pts').innerHTML = `${points()}<small>points</small>`;
 $('#hS').textContent = `Stage ${Math.min(stageIdx() + 1, STAGES.length)} of ${STAGES.length}`;
 renderStage(); updateMap(); updMapBar(); updDist();
}
function renderStage() {
 const el = $('#pStage'), idx = stageIdx(), n = STAGES.length; if (!el) return;
 const dots = STAGES.map((s, i) => { const d = G.done[s.id]; return `<span class="dot ${d ? (d.w ? 'w' : 'ok') : i === idx ? 'cur' : ''}">${i + 1}</span>`; }).join('<i class="ln"></i>');
 const st = STAGES[idx], arr = !!G.arrived[st.id];
 const head = `<div class="row"><div class="eyebrow">Stage ${idx + 1} of ${n}</div><span class="tag ${arr ? '' : 'bot'}">${arr ? 'On site' : 'On the way'}</span></div><h2>${esc(st.n)}</h2><div class="mut">${esc(st.c)}</div>`;
 let b;
 if (!arr) b = `<div class="card">${head}<div class="quote"><span class="eyebrow">Clue</span><br>${esc(st.h)}</div></div>
  <div class="card"><div class="row"><span class="mut">Distance</span><b id="dist">–</b></div><button class="btn pri" data-act="arrived" id="arrBtn">We have arrived</button><div class="note" id="arrNote"></div></div>`;
 else {
  const wo = G.wo[st.id] || [];
  b = `<div class="card">${head}</div><div class="card"><div class="eyebrow">Read this to your group</div><p>${esc(st.i)}</p></div>
  <div class="card"><div class="eyebrow">Question</div><h3>${esc(st.q)}</h3><div class="stk">${st.o.map((o, i) => `<button class="opt" data-act="answer" data-o="${i}" ${wo.includes(i) ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div></div>`;
 }
 el.innerHTML = `<div class="stk"><div class="dots">${dots}</div>${b}<button class="btn danger" data-act="quit">End game now</button></div>`;
}
function tick() {
 const el = $('#tm'); if (!el || !G) return;
 const ms = G.endAt - Date.now(), s = Math.ceil(Math.max(0, ms) / 1000);
 el.textContent = fmtTime(s * 1000); el.classList.toggle('low', s <= 60);
 if (isOver()) updateGame();
}

/* ---------- Map (streets visible) + GPS ---------- */
let L_ = null;
const pinIcon = (n, c) => L_.divIcon({ className: '', html: `<div class="pin ${c}">${n}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] });
function initMap() {
 const box = $('#map'); if (!box) return;
 if (!(window.L && window.L.map)) { box.innerHTML = '<div class="mapfail"><div>Map not loaded.<br><br><button class="btn sm" data-act="retryMap">Retry</button></div></div>'; return; }
 L_ = window.L;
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
 const byKey = { dark, light, sat };
 (byKey[localStorage.getItem('erg_layer')] || dark).addTo(map);
 L_.control.layers({ 'Streets (dark)': dark, 'Streets (light)': light, 'Satellite + streets': sat }, null, { position: 'bottomright' }).addTo(map);
 L_.control.zoom({ position: 'bottomleft' }).addTo(map);
 map.on('baselayerchange', e => { const k = Object.keys(byKey).find(k => byKey[k] === e.layer); if (k) localStorage.setItem('erg_layer', k); });
 let terr = 0; dark.on('tileerror', () => { if (++terr === 6 && map.hasLayer(dark)) { map.removeLayer(dark); light.addTo(map); } });
 L_.polyline(STAGES.map(s => s.ll), { color: '#3b82ff', weight: 2, opacity: .55, dashArray: '6 8' }).addTo(map);
 stM = {}; STAGES.forEach((s, i) => { const m = L_.marker(s.ll, { icon: pinIcon(i + 1, 'p-lock') }).addTo(map); m.bindTooltip(esc(s.n), { direction: 'top', offset: [0, -16] }); m._k = ''; stM[s.id] = m; });
 const fit = () => { if (!map) return; map.invalidateSize(); map.fitBounds(L_.latLngBounds(STAGES.map(s => s.ll)), { padding: [50, 50], maxZoom: 16, animate: false }); };
 fit(); setTimeout(fit, 300);
 updateMap(); const p = curPos(); if (p) drawMe(p, 30);
}
function destroyMap() { if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; } if (map) { map.stop(); map.remove(); map = null; } meM = null; accC = null; toStage = null; stM = {}; firstFix = true; }
function updateMap() {
 if (!map) return; const idx = stageIdx();
 STAGES.forEach((s, i) => { const d = G.done[s.id], c = d ? (d.w ? 'p-w' : 'p-ok') : i === idx ? 'p-cur' : 'p-lock', m = stM[s.id]; if (m && m._k !== c) { m.setIcon(pinIcon(i + 1, c)); m._k = c; } });
 updLine();
}
function updLine() {
 if (!map) return; const i = stageIdx(), p = curPos();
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
 const m = { wait: 'Looking for GPS…', ok: 'GPS on', err: 'GPS unavailable', na: 'GPS not supported', https: 'GPS needs HTTPS' };
 c.textContent = (ui.gps === 'ok' ? '● ' : '○ ') + m[ui.gps]; c.style.color = ui.gps === 'ok' ? 'var(--ok)' : '';
 const d = $('#demoBtn'); if (d) d.classList.toggle('on', ui.demo);
 const g = $('#goBtn'); if (g) g.style.display = ui.demo ? '' : 'none';
 const dir = $('#dirBtn'), i = stageIdx();
 if (dir && i < STAGES.length) { const [la, ln] = STAGES[i].ll; dir.href = `https://www.google.com/maps/dir/?api=1&destination=${la},${ln}&travelmode=walking`; }
}
function updDist() {
 const el = $('#dist'); if (!el) return; const i = stageIdx(); if (i >= STAGES.length) return;
 const p = curPos(), b = $('#arrBtn'), nt = $('#arrNote');
 if (!p) { el.textContent = '–'; b.disabled = !ui.demo; nt.textContent = ui.demo ? '' : 'Location not available yet (turn on Demo on the map to try without walking).'; return; }
 const d = hav(p, STAGES[i].ll); el.textContent = fmtDist(d);
 const ok = ui.demo || d <= ARRIVE_M; b.disabled = !ok; nt.textContent = ok ? '' : `Get closer than ${ARRIVE_M} m (or turn on Demo on the map).`;
}

/* ---------- Actions ---------- */
function act(a, el) {
 switch (a) {
  case 'toSplash': show('splash'); break;
  case 'toStart': if (G && !isOver() && !confirm('Start a new game? Your current game will be lost.')) break; show('start'); break;
  case 'go': newGame(el.team.value.trim()); break;
  case 'resume': show('game'); break;
  case 'result': show('result'); break;
  case 'quit': if (confirm('End the game now and see your result?')) { G.finishedAt = Date.now(); save(); show('result'); } break;
  case 'tab': ui.view = el.dataset.v; $('#gm').className = 'gm view-' + ui.view; if (map) { if (ui.view === 'map') setTimeout(() => map.invalidateSize(), 60); else map.stop(); } break;
  case 'arrived': { const st = STAGES[stageIdx()]; if (st) { G.arrived[st.id] = true; save(); updateGame(); } break; }
  case 'answer': answer(parseInt(el.dataset.o)); break;
  case 'demo': ui.demo = !ui.demo; if (!ui.demo && meM && myPos) drawMe(myPos); updMapBar(); updDist(); updLine(); break;
  case 'goStage': { const i = stageIdx(); if (i >= STAGES.length) break; simPos = STAGES[i].ll.slice(); drawMe(simPos, 20); if (map) map.setView(simPos, 17); updDist(); break; }
  case 'retryMap': initMap(); break;
  case 'center': { const p = curPos(); if (map && p) map.flyTo(p, 17, { duration: .8 }); break; }
 }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act, b); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target.closest('[data-submit]'); if (f) act(f.dataset.submit, f); });

/* ---------- Start-up ---------- */
async function boot() {
 try {
  const r = await fetch('data/monuments.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const p = parseMonuments(await r.json());
  STAGES = p.stages; ARRIVE_M = p.arrive; DUR_MIN = p.minutes;
 } catch (e) { ui.err = String(e.message || e); show('dataErr'); return; }
 if (G && STAGES.some(s => G.done[s.id] === undefined) && Object.keys(G.done).some(k => !STAGES.find(s => s.id === k))) G = null; // data file changed
 show(G && !isOver() ? 'game' : 'splash');
 setInterval(() => { if (ui.screen === 'game') tick(); }, 1000);
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
window.addEventListener('load', boot);
window.__erg = { get state() { return { screen: ui.screen, G }; } };
