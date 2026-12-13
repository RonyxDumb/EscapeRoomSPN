/* Escape Room Erasmus · ITES A. Fraccacreta
   One phone per group, phones are not connected. Walk to the monuments, answer well, finish fast.
   Score: right at the 1st try = 100, 2nd try = 40, later = 0  → answering well matters most.
   Same score → the fastest group wins (time is on the result image the group sends to the teacher). */
import { parseMonuments } from './monuments.js';

const LOGO = 'assets/logo-fraccacreta.jpg', EU = 'assets/eu-cofunded.jpg';
const KEY = 'erg_play_v4';
const PTS = [100, 40, 0];               // points by number of wrong tries before the right one
const ptsFor = w => PTS[Math.min(w, PTS.length - 1)];
let STAGES = [], ARRIVE_M = 150, DUR_MIN = 60;

/* ---------- Utilities ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let toastT;
function toast(msg, type) { const el = $('#toast'); el.textContent = msg; el.className = 'toast show ' + (type || ''); clearTimeout(toastT); toastT = setTimeout(() => el.className = 'toast ' + (type || ''), 2600); }
const fmtDist = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km';
const fmtTime = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(x).padStart(2, '0'); };
function hav(a, b) { const R = 6371000, r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };

/* ---------- Game state (saved on this phone) ---------- */
let G = null; // { team, startAt, endAt, done:{'stage:q':{w,pts}}, wo:{'stage:q':[i]}, arrived:{stage:true}, finishedAt }
try { G = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
const save = () => { try { G ? localStorage.setItem(KEY, JSON.stringify(G)) : localStorage.removeItem(KEY); } catch (e) { } };
const qk = (s, k) => s.id + ':' + k;                                   // key of question k of stage s
const qDone = s => s.qs.filter((_, k) => G.done[qk(s, k)]).length;
const stageDone = s => qDone(s) === s.qs.length;
const qIdx = s => s.qs.findIndex((_, k) => !G.done[qk(s, k)]);          // next question of a stage
const stageWrong = s => s.qs.reduce((n, _, k) => n + (G.done[qk(s, k)]?.w || 0), 0);
const stagePts = s => s.qs.reduce((n, _, k) => n + (G.done[qk(s, k)]?.pts || 0), 0);
const QN = () => STAGES.reduce((n, s) => n + s.qs.length, 0);
const MAXP = () => QN() * PTS[0];
const stagesDone = () => STAGES.filter(stageDone).length;
const stageIdx = () => { let i = 0; while (i < STAGES.length && stageDone(STAGES[i])) i++; return i; };
const isArrived = s => !s.ll || !!G.arrived[s.id];                     // a stage without coordinates needs no walking
const locIdx = () => { for (let i = stageIdx(); i < STAGES.length; i++) if (STAGES[i].ll) return i; return -1; }; // next stage on the map
const points = () => Object.values(G.done).reduce((s, d) => s + d.pts, 0);
const firstTry = () => Object.values(G.done).filter(d => !d.w).length;
const isOver = () => !!G && (!!G.finishedAt || Date.now() >= G.endAt);
const elapsed = () => (G.finishedAt || Math.min(Date.now(), G.endAt)) - G.startAt;
const ui = { screen: 'splash', view: 'stage', gps: 'wait', demo: false, sel: null, tab: 'text' };

function newGame(team) {
 const now = Date.now();
 G = { team, startAt: now, endAt: now + DUR_MIN * 60000, done: {}, wo: {}, arrived: {}, finishedAt: 0 };
 save(); ui.view = 'stage'; ui.sel = null; ui.tab = 'text'; show('game');
}

/* ---------- Screens ---------- */
function show(s) {
 const go = () => { ui.screen = s; render(); };
 if (document.startViewTransition && ui.screen !== s && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const vt = document.startViewTransition(go); vt.ready.catch(() => { }); vt.finished.catch(() => { }); vt.updateCallbackDone.catch(() => { }); } else go();
}
function render() {
 const A = $('#app');
 if (ui.screen !== 'game') destroyMap();
 switch (ui.screen) {
  case 'dataErr': A.innerHTML = `<div class="scr center"><div class="col"><div class="card"><h2>Could not read the monuments file</h2><p class="note"><code>${esc(ui.err)}</code></p></div></div></div>`; break;
  case 'splash': A.innerHTML = `<div class="scr center">
   <div class="logo"><img src="${LOGO}" alt="ITES A. Fraccacreta logo"></div>
   <div class="col" style="text-align:center">
    <div class="kicker">ITES A. Fraccacreta · Erasmus+</div>
    <h1 class="hero">Escape Room<br><span class="grad">Erasmus</span></h1>
    <p class="sub">${STAGES.length} stages · ${QN()} questions · take your time, answer well</p>
    <div class="col" style="margin-top:12px">
     ${G && !isOver() ? `<button class="btn pri big" data-act="resume">Continue · ${esc(G.team)}</button>` : ''}
     ${G && isOver() ? `<button class="btn pri big" data-act="result">See your result</button>` : ''}
     <button class="btn ${G ? '' : 'pri big'}" data-act="toStart">${G ? 'New game' : 'Start'}</button>
    </div>
   </div>
   <div class="eu"><img src="${EU}" alt="Co-funded by the European Union"></div></div>`; break;
  case 'start': A.innerHTML = `<div class="scr"><div class="col">
   <button class="back" data-act="toSplash">‹ Back</button>
   <h1 class="large">New game</h1>
   <div class="sec">How it works</div>
   <div class="list">
    <div class="li"><span class="ic" style="background:var(--blue)">📍</span><div class="tx">Walk to each monument<small>Follow the clue and the map. GPS opens the stage when you are there.</small></div></div>
    <div class="li"><span class="ic" style="background:var(--indigo)">📖</span><div class="tx">Read the text together<small>At each stage you get a text: all the answers are in it. Split the reading so everyone looks for an answer.</small></div></div>
    <div class="li"><span class="ic" style="background:var(--green)">🧠</span><div class="tx">Think, then answer<small>Right at the 1st try: <b>${PTS[0]}</b> pts · 2nd try: <b>${PTS[1]}</b> · later: <b>${PTS[2]}</b>. Guessing does not pay!</small></div></div>
    <div class="li"><span class="ic" style="background:var(--orange)">⏱</span><div class="tx">Finish first<small>Same points? The fastest group wins. Time limit: ${DUR_MIN} min.</small></div></div>
    <div class="li"><span class="ic" style="background:#25d366">💬</span><div class="tx">Send your result<small>At the end, share the result image in your class WhatsApp group.</small></div></div>
   </div>
   <form data-submit="go" style="display:flex;flex-direction:column;gap:12px">
    <div class="sec">Your group</div>
    <input class="inp" name="team" maxlength="30" placeholder="Group name (e.g. Los Fraccas)" autocomplete="off" required>
    <div class="err" id="err"></div>
    <button class="btn pri big">Start the game</button>
   </form></div></div>`; break;
  case 'game': mountGame(); break;
  case 'result': renderResult(); break;
 }
}

/* ---------- Result: image to save / send on WhatsApp ---------- */
let shotBlob = null, shotUrl = null;
const when = () => new Date(G.finishedAt || G.endAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
function summaryText() {
 return `🏛️ Escape Room Erasmus – ${G.team}\n⭐ ${points()} / ${MAXP()} points\n✅ ${firstTry()}/${QN()} answers right at the first try\n🏛️ ${stagesDone()}/${STAGES.length} stages\n⏱ Time: ${fmtTime(elapsed())}\n📅 ${when()}`;
}
function renderResult() {
 const pts = points(), max = MAXP(), n = stagesDone(), all = n === STAGES.length;
 const rows = STAGES.map(s => { const d = qDone(s), w = stageWrong(s), c = d ? (w ? 'var(--orange)' : 'var(--green)') : 'var(--label3)';
  return `<div class="li"><span class="ic" style="background:${c}">${d ? (w ? '!' : '✓') : '–'}</span><div class="tx">${esc(s.n)}<small>${d ? `${d}/${s.qs.length} answered · ${w} wrong ${w === 1 ? 'try' : 'tries'}` : 'Not reached'}</small></div><span class="val">${stagePts(s)}</span></div>`; }).join('');
 $('#app').innerHTML = `<div class="scr"><div class="col" style="text-align:center;align-items:center">
  <div class="trophy">${all ? '🏆' : '⏱️'}</div>
  <div class="kicker">${all ? 'All stages completed' : "Time's up"} · ${esc(G.team)}</div>
  <div class="score" id="score">0<small> / ${max}</small></div>
  <div class="list" style="width:100%">
   <div class="li"><span class="ic" style="background:var(--green)">✓</span><div class="tx">Right at the first try</div><span class="val">${firstTry()} / ${QN()}</span></div>
   <div class="li"><span class="ic" style="background:var(--orange)">⏱</span><div class="tx">Time</div><span class="val" id="rTime">${fmtTime(elapsed())}</span></div>
   <div class="li"><span class="ic" style="background:var(--blue)">📍</span><div class="tx">Stages</div><span class="val">${n} / ${STAGES.length}</span></div>
  </div>
  <div class="sec" style="align-self:flex-start">Send it to your class</div>
  <img class="shot" id="shot" alt="Result image">
  <button class="btn wa big" data-act="share"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1a17 17 0 0 1-1.7-.6c-3-1.3-5-4.3-5.1-4.5-.2-.2-1.2-1.6-1.2-3s.8-2.2 1-2.5c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.3.5-.4.5c-.2.2-.3.4-.1.7.2.3.8 1.4 1.8 2.2 1.3 1.1 2.3 1.5 2.6 1.6.3.2.5.1.7-.1l1-1.2c.2-.3.4-.3.7-.2l2 1c.3.1.5.2.6.3.1.2.1.8-.2 1.6z"/></svg>Send on WhatsApp</button>
  <button class="btn" data-act="saveImg">Save image</button>
  <p class="note">The teacher will announce the winners. Tip: you can also long-press the image to save it.</p>
  <div class="sec" style="align-self:flex-start">Your stages</div>
  <div class="list" style="width:100%">${rows}</div>
  <button class="btn plain" data-act="toSplash">Home</button>
 </div></div>`;
 countUp($('#score'), pts);
 if (all) confetti();
 shotBlob = null;
 makeShot().then(b => { shotBlob = b; if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = URL.createObjectURL(b); const im = $('#shot'); if (im) im.src = shotUrl; }).catch(e => console.warn('shot', e));
}
function countUp(el, to) {
 if (!el) return; const small = el.querySelector('small').outerHTML, t0 = performance.now(), d = 1100;
 const f = t => { const k = Math.min(1, (t - t0) / d), v = Math.round(to * (1 - Math.pow(1 - k, 3))); el.innerHTML = v + small; if (k < 1) requestAnimationFrame(f); };
 requestAnimationFrame(f);
}
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
async function makeShot() {
 const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
 const [logo, eu] = await Promise.all([loadImg(LOGO), loadImg(EU)]);
 const F = (w, s) => `${w} ${s}px -apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, "Segoe UI", Roboto, sans-serif`;
 const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0a84ff'); g.addColorStop(.55, '#5e5ce6'); g.addColorStop(1, '#30b0c7');
 x.fillStyle = g; x.fillRect(0, 0, W, H);
 x.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(W * (i % 3) / 2, H * (i / 6), 260 + i * 30, 0, 7); x.fill(); }
 const rr = (X, Y, w, h, r) => { x.beginPath(); x.roundRect ? x.roundRect(X, Y, w, h, r) : x.rect(X, Y, w, h); };
 x.save(); x.beginPath(); x.arc(W / 2, 150, 85, 0, 7); x.fillStyle = '#fff'; x.fill(); x.clip(); x.drawImage(logo, W / 2 - 85, 65, 170, 170); x.restore();
 x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.85)'; x.font = F(600, 34); x.fillText('ESCAPE ROOM ERASMUS · ITES FRACCACRETA', W / 2, 300);
 x.fillStyle = '#fff'; x.font = F(800, 76); x.fillText(G.team.slice(0, 24), W / 2, 395);
 rr(70, 440, W - 140, 690, 48); x.fillStyle = '#fff'; x.fill();
 x.fillStyle = '#1c1c1e'; x.font = F(800, 200); x.fillText(String(points()), W / 2, 680);
 x.fillStyle = '#8e8e93'; x.font = F(600, 44); x.fillText(`points out of ${MAXP()}`, W / 2, 745);
 const stats = [['First try', `${firstTry()}/${QN()}`, '#34c759'], ['Time', fmtTime(elapsed()), '#ff9500'], ['Stages', `${stagesDone()}/${STAGES.length}`, '#007aff']];
 stats.forEach(([l, v, col], i) => { const cx = 70 + (W - 140) / 6 * (1 + 2 * i); x.fillStyle = col; x.font = F(800, 64); x.fillText(v, cx, 880); x.fillStyle = '#8e8e93'; x.font = F(600, 32); x.fillText(l, cx, 930); });
 const n = STAGES.length, sz = 46, gap = 18, sx = W / 2 - (n * sz + (n - 1) * gap) / 2;
 STAGES.forEach((s, i) => { const d = stageDone(s), w = stageWrong(s), cx = sx + i * (sz + gap) + sz / 2; x.fillStyle = d ? (w ? '#ff9500' : '#34c759') : '#e5e5ea'; x.beginPath(); x.arc(cx, 1020, sz / 2, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = F(700, 26); x.fillText(String(i + 1), cx, 1030); });
 x.fillStyle = '#8e8e93'; x.font = F(500, 30); x.fillText(when(), W / 2, 1090);
 const ew = 460, eh = ew * eu.height / eu.width; rr(W / 2 - ew / 2 - 16, 1175, ew + 32, eh + 24, 18); x.fillStyle = '#fff'; x.fill(); x.drawImage(eu, W / 2 - ew / 2, 1187, ew, eh);
 return new Promise(r => c.toBlob(r, 'image/png'));
}
const fileName = () => `escape-room-${G.team.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
function download(blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
async function share() {
 const blob = shotBlob || await makeShot(), text = summaryText();
 const file = new File([blob], fileName(), { type: 'image/png' });
 if (navigator.canShare && navigator.canShare({ files: [file] })) {
  try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e.name === 'AbortError') return; }
 }
 download(blob); // no file sharing (e.g. on a computer): save the image, then open WhatsApp with the text
 toast('Image saved – attach it in WhatsApp', 'ok');
 window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
async function saveImg() {
 const blob = shotBlob || await makeShot(), file = new File([blob], fileName(), { type: 'image/png' });
 // on iPhone the share sheet has "Save Image" (to Photos)
 if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
 download(blob); toast('Image saved', 'ok');
}
function confetti() {
 const c = document.createElement('canvas'); c.className = 'confetti'; document.body.appendChild(c);
 const d = devicePixelRatio || 1; c.width = innerWidth * d; c.height = innerHeight * d; const x = c.getContext('2d'); x.scale(d, d);
 const cols = ['#007aff', '#34c759', '#ff9500', '#ff3b30', '#5856d6', '#ffcc00', '#30b0c7'];
 const P = Array.from({ length: 140 }, () => ({ x: innerWidth / 2, y: innerHeight * .3, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * 6.28, vr: (Math.random() - .5) * .3, w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, c: cols[Math.floor(Math.random() * cols.length)] }));
 const t0 = performance.now();
 const f = t => { x.clearRect(0, 0, innerWidth, innerHeight); const k = (t - t0) / 3200;
  for (const p of P) { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.globalAlpha = Math.max(0, 1 - k); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); }
  if (k < 1) requestAnimationFrame(f); else c.remove(); };
 requestAnimationFrame(f);
}

/* ---------- Game screen ---------- */
let map = null, meM = null, accC = null, stM = {}, watchId = null, myPos = null, simPos = null, lastGps = 0, firstFix = true, toStage = null, lastPts = -1;
const icoMap = '<svg viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>';
const icoPin = '<svg viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
function mountGame() {
 destroyMap(); lastPts = -1; lastStage = -1;
 $('#app').innerHTML = `<div class="gm view-${ui.view}" id="gm">
  <header class="top"><div class="brand"><img src="${LOGO}" alt=""><div><b>${esc(G.team)}</b><small id="hS"></small></div></div><div class="pill" id="tm">00:00</div><div class="pill pts" id="pts">0</div></header>
  <main class="main"><section class="pane pmap" id="pMap"><div id="map"></div>
    <div class="mapbar"><span class="chip" id="gpsChip"></span><button class="chip" data-act="center">◎ Me</button><button class="chip" data-act="focus">🎯 Stage</button><a class="chip" id="dirBtn" target="_blank" rel="noopener">↗ Directions</a><button class="chip" data-act="demo" id="demoBtn">Demo</button><button class="chip" data-act="goStage" id="goBtn">📍 Go to stage</button></div></section>
   <div class="side"><section class="pane pstage" id="pStage"></section></div></main>
  <nav class="nav"><button data-act="tab" data-v="stage">${icoPin}Stage</button><button data-act="tab" data-v="map">${icoMap}Map</button></nav></div>`;
 initMap(); startGps(); updateGame(); tick();
}
function updateGame() {
 if (!$('#gm')) return;
 if (isOver()) { show('result'); return; }
 const p = points(), el = $('#pts');
 el.textContent = p + ' pts'; if (lastPts >= 0 && p !== lastPts) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } lastPts = p;
 $('#hS').textContent = `Stage ${Math.min(stageIdx() + 1, STAGES.length)} of ${STAGES.length}`;
 renderStage(); updateMap(); updMapBar(); updDist();
 const si = stageIdx(); if (si !== lastStage) { if (lastStage >= 0) focus(); lastStage = si; }
}
const para = t => t.startsWith('## ') ? `<h4>${esc(t.slice(3))}</h4>` : `<p>${esc(t)}</p>`;
function renderStage() {
 const el = $('#pStage'), idx = stageIdx(), n = STAGES.length; if (!el) return;
 const prog = `<div class="prog">${STAGES.map((s, i) => { const d = stageDone(s); return `<i class="${d ? (stageWrong(s) ? 'w' : 'ok') : i === idx ? 'cur' : ''}"></i>`; }).join('')}</div>`;
 const st = STAGES[idx], arr = isArrived(st);
 const head = `<div class="row"><span class="kicker">STAGE ${idx + 1} OF ${n} · ${esc(st.c).toUpperCase()}</span><span class="tag ${arr ? 'on' : ''}">${!st.ll ? 'No walking' : arr ? 'On site' : 'On the way'}</span></div><h2>${esc(st.n)}</h2>`;
 let b;
 if (!arr) b = `<div class="card">${head}<div class="quote"><b>Clue</b>${esc(st.h)}</div></div>
  <div class="card"><div class="row"><span class="mut">Distance</span><span class="dist" id="dist">–</span></div><button class="btn pri big" data-act="arrived" id="arrBtn">We have arrived</button><div class="note" id="arrNote"></div></div>`;
 else {
  const k = qIdx(st), q = st.qs[k], key = qk(st, k), wo = G.wo[key] || [], worth = ptsFor(wo.length);
  const seg = `<div class="seg" role="tablist"><button class="${ui.tab !== 'q' ? 'on' : ''}" data-act="stab" data-t="text">📖 Text</button><button class="${ui.tab === 'q' ? 'on' : ''}" data-act="stab" data-t="q">❓ Question ${k + 1}/${st.qs.length}</button></div>`;
  if (ui.tab !== 'q') b = `<div class="card">${head}${!st.ll ? `<div class="quote">${esc(st.h)}</div>` : ''}</div>${seg}
  <div class="card read">${st.t.map(para).join('')}</div>
  <button class="btn pri big" data-act="stab" data-t="q">Go to the questions</button>
  <p class="note" style="text-align:center">Tip: split the text – everyone looks for one answer.</p>`;
  else b = `<div class="card">${head}</div>${seg}
  <div class="card" style="padding-bottom:12px"><div class="row"><span class="kicker">QUESTION ${k + 1} OF ${st.qs.length}</span><span class="tag ${worth ? 'on' : ''}">Worth ${worth} pts</span></div><h3>${esc(q.q)}</h3></div>
  <div class="list" id="opts">${q.o.map((o, i) => `<button class="opt ${ui.sel === i ? 'sel' : ''}" data-act="pick" data-o="${i}" ${wo.includes(i) ? 'disabled' : ''}><span class="rd"></span>${esc(o)}</button>`).join('')}</div>
  <button class="btn pri big" data-act="check" id="checkBtn" ${ui.sel == null ? 'disabled' : ''}>Check answer</button>
  <p class="note" style="text-align:center">No rush: look for the answer in the text before you check.</p>`;
 }
 el.innerHTML = `<div class="stk">${prog}${b}<button class="btn danger" data-act="quit">End game</button></div>`;
}
function check() {
 if (isOver() || ui.sel == null) return;
 const i = stageIdx(), st = STAGES[i]; if (!st || !isArrived(st)) return;
 const k = qIdx(st), q = st.qs[k], key = qk(st, k);
 const o = ui.sel, wo = (G.wo[key] = G.wo[key] || []); if (wo.includes(o)) return;
 ui.sel = null;
 if (o === q.a) {
  const pts = ptsFor(wo.length); G.done[key] = { w: wo.length, pts };
  const last = stageDone(st);
  if (stageIdx() >= STAGES.length) G.finishedAt = Date.now();
  if (last) ui.tab = 'text';
  save(); buzz(40);
  success(pts, last ? 'Stage completed!' : `Question ${k + 2} of ${st.qs.length} next`, () => { updateGame(); const p = $('#pStage'); if (p) p.scrollTop = 0; });
 } else {
  wo.push(o); save(); buzz([60, 40, 60]);
  renderStage(); const l = $('#opts'); if (l) l.classList.add('shake');
  toast(`Not quite. Look in the text again – next right answer: ${ptsFor(wo.length)} pts`, 'bad');
 }
}
function success(pts, sub, done) {
 const ov = document.createElement('div'); ov.className = 'ok-ov';
 ov.innerHTML = `<div class="ok-box"><svg class="check" viewBox="0 0 84 84"><circle cx="42" cy="42" r="38"/><path d="M25 43l11 11 23-24"/></svg><b>Correct!</b><span>+${pts} points</span><small>${esc(sub)}</small></div>`;
 document.body.appendChild(ov);
 setTimeout(() => { ov.classList.add('out'); setTimeout(() => { ov.remove(); done(); }, 300); }, 1300);
}
function tick() {
 const el = $('#tm'); if (!el || !G) return;
 const left = G.endAt - Date.now();
 if (left <= 5 * 60000) { el.textContent = '⏳ ' + fmtTime(left + 999) + ' left'; el.classList.add('low'); }
 else el.textContent = '⏱ ' + fmtTime(elapsed());
 if (isOver() && !$('.ok-ov')) updateGame();
}

/* ---------- Map (streets visible) + GPS ---------- */
let L_ = null;
const pinIcon = (n, c) => L_.divIcon({ className: '', html: `<div class="pin ${c}">${n}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] });
function initMap() {
 const box = $('#map'); if (!box) return;
 if (!(window.L && window.L.map)) { box.innerHTML = '<div class="mapfail"><div>Map not loaded.<br><br><button class="btn" data-act="retryMap">Retry</button></div></div>'; return; }
 L_ = window.L;
 map = L_.map('map', { zoomControl: false, maxZoom: 19 });
 // OpenStreetMap only: free, no API key, light map with all the small streets and their names
 L_.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
 L_.control.zoom({ position: 'bottomleft' }).addTo(map);
 stM = {}; STAGES.forEach((s, i) => { if (!s.ll) return; const m = L_.marker(s.ll, { icon: pinIcon(i + 1, 'p-lock') }).addTo(map); m.bindTooltip(esc(s.n), { direction: 'top', offset: [0, -18] }); m._k = ''; stM[s.id] = m; });
 focus(false); setTimeout(() => focus(false), 300);
 updateMap(); const p = curPos(); if (p) drawMe(p, 30);
}
// Street-level camera: show me + the current stage (zoom 16–18), so you can see which little streets to take.
const NEAR = 3000; // m: farther than this, just show the stage
let needFocus = false, lastStage = -1;
function focus(anim = true) {
 if (!map) return;
 if (!map.getContainer().offsetWidth) { needFocus = true; return; } // map tab hidden: do it when shown
 needFocus = false; map.invalidateSize();
 const i = locIdx(); if (i < 0) return;
 const st = STAGES[i].ll, p = curPos(), o = { animate: anim, duration: .9 };
 if (p && hav(p, st) < NEAR) map.flyToBounds(L_.latLngBounds([p, st]), { padding: [70, 70], maxZoom: 18, ...o });
 else map.flyTo(st, 17, o);
}
function destroyMap() { if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; } if (map) { map.stop(); map.remove(); map = null; } meM = null; accC = null; toStage = null; stM = {}; firstFix = true; }
function updateMap() {
 if (!map) return; const idx = locIdx();
 STAGES.forEach((s, i) => { const d = stageDone(s), c = d ? (stageWrong(s) ? 'p-w' : 'p-ok') : i === idx ? 'p-cur' : 'p-lock', m = stM[s.id]; if (m && m._k !== c) { m.setIcon(pinIcon(i + 1, c)); m._k = c; } });
 updLine();
}
function updLine() {
 if (!map) return; const i = locIdx(), p = curPos();
 if (!p || i < 0) { if (toStage) { map.removeLayer(toStage); toStage = null; } return; }
 const ll = [p, STAGES[i].ll];
 if (!toStage) toStage = L_.polyline(ll, { color: '#007aff', weight: 4, opacity: .8, dashArray: '1 9', lineCap: 'round', interactive: false }).addTo(map); else toStage.setLatLngs(ll);
}
const curPos = () => (ui.demo && simPos) ? simPos : myPos;
function drawMe(ll, acc) {
 if (!map) return;
 if (!meM) { meM = L_.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#007aff', fillOpacity: 1 }).addTo(map); accC = L_.circle(ll, { radius: acc || 30, color: '#007aff', weight: 1, opacity: .4, fillOpacity: .1, interactive: false }).addTo(map); }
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
  if (firstFix && map) { firstFix = false; focus(); }
  updMapBar();
 }, () => { ui.gps = 'err'; updMapBar(); }, { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 });
}
function updMapBar() {
 const c = $('#gpsChip'); if (!c) return;
 const m = { wait: 'Looking for GPS…', ok: 'GPS on', err: 'GPS off', na: 'No GPS', https: 'GPS needs HTTPS' };
 c.textContent = (ui.gps === 'ok' ? '● ' : '○ ') + m[ui.gps]; c.style.color = ui.gps === 'ok' ? 'var(--green)' : '';
 const d = $('#demoBtn'); if (d) d.classList.toggle('on', ui.demo);
 const g = $('#goBtn'); if (g) g.style.display = ui.demo ? '' : 'none';
 const dir = $('#dirBtn'), i = locIdx();
 if (dir && i >= 0) { const [la, ln] = STAGES[i].ll; dir.href = `https://www.google.com/maps/dir/?api=1&destination=${la},${ln}&travelmode=walking`; }
}
function updDist() {
 const el = $('#dist'); if (!el) return; const i = stageIdx(); if (i >= STAGES.length || !STAGES[i].ll) return;
 const p = curPos(), b = $('#arrBtn'), nt = $('#arrNote');
 if (!p) { el.textContent = '–'; b.disabled = !ui.demo; nt.textContent = ui.demo ? '' : 'Waiting for your location… (Demo on the map lets you try without walking.)'; return; }
 const d = hav(p, STAGES[i].ll), R = STAGES[i].r || ARRIVE_M; el.textContent = fmtDist(d);
 const ok = ui.demo || d <= R; b.disabled = !ok; nt.textContent = ok ? '' : `Get closer than ${R} m to unlock the stage.`;
}

/* ---------- Actions ---------- */
function act(a, el) {
 switch (a) {
  case 'toSplash': show('splash'); break;
  case 'toStart': if (G && !isOver() && !confirm('Start a new game? The current game will be lost.')) break; show('start'); break;
  case 'go': { const t = el.team.value.trim(); if (!t) { $('#err').textContent = 'Please write your group name.'; break; } newGame(t); break; }
  case 'resume': show('game'); break;
  case 'result': show('result'); break;
  case 'quit': if (confirm('End the game now? Your result will be final.')) { G.finishedAt = Date.now(); save(); show('result'); } break;
  case 'tab': ui.view = el.dataset.v; $('#gm').className = 'gm view-' + ui.view; if (map) { if (ui.view === 'map') setTimeout(() => { map.invalidateSize(); if (needFocus) focus(false); }, 60); else map.stop(); } break;
  case 'arrived': { const st = STAGES[stageIdx()]; if (st) { G.arrived[st.id] = true; ui.tab = 'text'; save(); buzz(30); updateGame(); } break; }
  case 'stab': ui.tab = el.dataset.t; ui.sel = null; renderStage(); { const p = $('#pStage'); if (p) p.scrollTop = 0; } break;
  case 'pick': { ui.sel = parseInt(el.dataset.o); document.querySelectorAll('.opt').forEach(b => b.classList.toggle('sel', b === el)); $('#checkBtn').disabled = false; buzz(10); break; }
  case 'check': check(); break;
  case 'share': share().catch(e => { console.warn(e); toast('Could not share – use “Save image”', 'bad'); }); break;
  case 'saveImg': saveImg().catch(e => console.warn(e)); break;
  case 'demo': ui.demo = !ui.demo; if (!ui.demo && meM && myPos) drawMe(myPos); updMapBar(); updDist(); updLine(); break;
  case 'goStage': { const i = locIdx(); if (i < 0) break; simPos = STAGES[i].ll.slice(); drawMe(simPos, 20); if (map) map.setView(simPos, 18); updDist(); break; }
  case 'retryMap': initMap(); break;
  case 'center': { const p = curPos(); if (map && p) map.flyTo(p, 18, { duration: .8 }); break; }
  case 'focus': focus(); break;
 }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) act(b.dataset.act, b); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target.closest('[data-submit]'); if (f) act(f.dataset.submit, f); });

/* ---------- Start-up ---------- */
async function boot() {
 try {
  const r = await fetch('data/monuments.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const p = parseMonuments(await r.json());
  STAGES = p.stages; ARRIVE_M = p.arrive; DUR_MIN = p.minutes;
 } catch (e) { ui.err = String(e.message || e); ui.screen = 'dataErr'; render(); return; }
 if (G && Object.keys(G.done).some(k => { const [id, n] = k.split(':'), s = STAGES.find(s => s.id === id); return !s || !s.qs[n]; })) G = null; // data file changed
 ui.screen = G && !isOver() ? 'game' : 'splash'; render();
 setInterval(() => { if (ui.screen === 'game') tick(); }, 1000);
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
window.addEventListener('load', boot);
window.__erg = { get state() { return { screen: ui.screen, G }; } };
