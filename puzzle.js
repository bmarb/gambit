/* Daily Puzzle Rush.
 *
 * Once a day, everyone gets the same run of puzzles: three minutes on the
 * clock, puzzles getting harder as you go, and three wrong moves end it.
 * Puzzles come from puzzles.json, a fixed set taken from the lichess.org
 * puzzle database (public domain). The day's run is picked from it with a
 * seed made from the date, so every visitor gets the same sequence.
 *
 * Puzzles play on the normal game screen as G.mode === 'puzzle': the player
 * makes the solution's moves and the other side's replies play automatically.
 * Scores, best score and the daily streak are kept in this browser.
 */
'use strict';

const RUSH_SECONDS = 180;
const RUSH_STRIKES = 3;
const RUSH_LENGTH = 60;          /* more than anyone will solve in 3 minutes */
const PUZZLE_STATS = 'gambit.rush.stats';

function todayKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function dayBefore(key) {
  const [y, m, d] = key.split('-').map(Number);
  return todayKey(new Date(y, m - 1, d - 1));
}

/* { day, score } for today's run; best; streak of days played; last day played */
function rushStats() {
  try { return Object.assign({ best: 0, streak: 0, last: null, today: null }, JSON.parse(localStorage.getItem(PUZZLE_STATS) || '{}')); }
  catch (e) { return { best: 0, streak: 0, last: null, today: null }; }
}
function saveRushStats(s) { try { localStorage.setItem(PUZZLE_STATS, JSON.stringify(s)); } catch (e) {} }
function currentStreak(s) {
  s = s || rushStats();
  const t = todayKey();
  return (s.last === t || s.last === dayBefore(t)) ? s.streak : 0;
}
function playedToday(s) { s = s || rushStats(); return !!(s.today && s.today.day === todayKey()); }

/* ---------------- the day's puzzles ---------------- */
let PUZZLE_BANK = null;
async function loadBank() {
  if (PUZZLE_BANK) return PUZZLE_BANK;
  const r = await fetch('puzzles.json');
  if (!r.ok) throw new Error('HTTP ' + r.status);
  PUZZLE_BANK = (await r.json()).filter(p => p && p.fen && p.solution && p.solution.length).sort((a, b) => a.rating - b.rating);
  return PUZZLE_BANK;
}
/* A small seeded random generator, so a date always gives the same run. */
function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1e6) / 1e6; };
}
function dailyRun(bank, day) {
  const rnd = seeded('gambit-rush-' + day);
  const lo = bank[0].rating, hi = bank[bank.length - 1].rating;
  const used = new Set(), out = [];
  for (let k = 0; k < Math.min(RUSH_LENGTH, bank.length); k++) {
    /* aim for a rating that climbs from the easiest to about 2300 */
    const target = lo + (Math.min(2300, hi) - lo) * Math.pow(k / (RUSH_LENGTH - 1), 0.8);
    let best = -1, bestD = Infinity;
    for (let i = 0; i < bank.length; i++) {
      if (used.has(i)) continue;
      const d = Math.abs(bank[i].rating - target) + rnd() * 120;
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) break;
    used.add(best); out.push(bank[best]);
  }
  return out;
}

/* ---------------- one puzzle on the board ---------------- */
function uciOf(m) { return Chess.sqName(m.from) + Chess.sqName(m.to) + (m.promo ? m.promo.toLowerCase() : ''); }
function moveFromUci(s, uci) {
  return Chess.legalMoves(s).find(m => uciOf(m) === uci) ||
         Chess.legalMoves(s).find(m => uciOf(m) === uci.slice(0, 4) && !m.promo) || null;
}

function showPuzzle(p) {
  const s0 = Chess.fromFen(p.fen);
  if (!s0) return false;
  resetGame();
  G.mode = 'puzzle';
  G.hist = [s0]; G.keys = [Chess.positionKey(s0)];
  G.myColor = s0.turn;
  G.flipped = G.myColor === 'b';
  G.puzzle = { p, step: 0, done: false, busy: false, msg: G.puzzle && G.puzzle.carryMsg || null };
  buildBoard(); render(null, true);
  return true;
}

/* Every move the player makes in puzzle mode comes through here. */
function puzzlePlayerMove(m) {
  const z = G.puzzle, R = G.rush;
  if (!z || z.done || z.busy || !R || R.over) return;
  const s = live();
  const after = Chess.makeMove(s, m);
  const mates = Chess.statusOf(after, G.keys.concat([Chess.positionKey(after)])).reason === 'checkmate';
  if (uciOf(m) !== z.p.solution[z.step] && !mates) {
    /* wrong: show the move, then a strike and on to the next puzzle */
    commit(m);
    z.done = true;
    rushResult(false);
    return;
  }
  commit(m);
  z.step++;
  if (mates || z.step >= z.p.solution.length) { z.done = true; rushResult(true); return; }
  z.busy = true;
  renderPanel();
  setTimeout(() => {
    if (G.mode !== 'puzzle' || G.puzzle !== z || R.over) return;
    const reply = moveFromUci(live(), z.p.solution[z.step]);
    z.busy = false;
    if (reply) { commit(reply); z.step++; }
    if (z.step >= z.p.solution.length) { z.done = true; rushResult(true); }
    else renderPanel();
  }, 350);
}

/* ---------------- the rush ---------------- */
let rushTimer = null;

async function openRush() {
  blip('ui');
  if (playedToday()) { showRushCard(); return; }
  let bank;
  try { bank = await loadBank(); }
  catch (e) { toast("Couldn't load the puzzles. Check your connection and try again."); return; }
  leaveGame();
  G.rush = { day: todayKey(), list: dailyRun(bank, todayKey()), idx: 0, score: 0, strikes: 0, endsAt: 0, started: false, over: false };
  showPuzzle(G.rush.list[0]);
  showView('game');
  render(null, true);
  showRushIntro();
}

function showRushIntro() {
  closeOverlays();
  const wrap = document.createElement('div'); wrap.className = 'gameover';
  const inner = document.createElement('div'); inner.className = 'inner';
  inner.innerHTML = '<h3>Daily Puzzle Rush</h3>' +
    '<p>Solve as many puzzles as you can in <b>3 minutes</b>. They start easy and get harder. ' +
    'A wrong move is a strike — <b>3 strikes</b> and you’re out.</p>' +
    '<p class="hint">You get one run per day, and everyone gets the same puzzles. Leaving partway counts as your run.</p>';
  const row = document.createElement('div'); row.className = 'row'; row.style.justifyContent = 'center';
  const go = document.createElement('button'); go.className = 'btn primary'; go.textContent = 'Start';
  go.onclick = startRushClock;
  const back = document.createElement('button'); back.className = 'btn ghost'; back.textContent = 'Not now';
  back.onclick = () => { closeOverlays(); leaveGame(); G.mode = 'idle'; showView('home'); };
  row.appendChild(go); row.appendChild(back); inner.appendChild(row);
  wrap.appendChild(inner); $('#overlays').appendChild(wrap);
}

function startRushClock() {
  const R = G.rush;
  if (!R || R.started) return;
  closeOverlays();
  R.started = true;
  R.endsAt = Date.now() + RUSH_SECONDS * 1000;
  /* the run counts from the moment it starts, even if the page is left */
  const st = rushStats();
  st.today = { day: R.day, score: 0, done: false };
  saveRushStats(st);
  blip('ui');
  clearInterval(rushTimer);
  rushTimer = setInterval(rushTick, 200);
  renderPanel();
}

function rushTick() {
  const R = G.rush;
  if (!R || R.over || G.mode !== 'puzzle') { clearInterval(rushTimer); return; }
  if (Date.now() >= R.endsAt) { endRush('time'); return; }
  const el = $('#rushclock');
  if (el) el.textContent = fmtClock(R.endsAt - Date.now());
}

function rushResult(correct) {
  const R = G.rush;
  if (!R || R.over) return;
  if (correct) { R.score++; blip('great'); G.puzzle.msg = 'good'; }
  else { R.strikes++; blip('end'); G.puzzle.msg = 'wrong'; }
  const st = rushStats();
  st.today = { day: R.day, score: R.score, done: false };
  saveRushStats(st);
  renderPanel();
  if (R.strikes >= RUSH_STRIKES) { setTimeout(() => endRush('strikes'), 700); return; }
  setTimeout(() => {
    if (!G.rush || G.rush !== R || R.over) return;
    R.idx++;
    if (R.idx >= R.list.length) { endRush('done'); return; }
    const carry = G.puzzle.msg;
    G.puzzle.carryMsg = carry;
    showPuzzle(R.list[R.idx]);
  }, correct ? 450 : 900);
}

/* Leaving the game screen mid-run ends it; the score so far stands. */
function rushLeft() {
  const R = G.rush;
  if (R && R.started && !R.over) endRush('left', true);
}

function endRush(why, silent) {
  const R = G.rush;
  if (!R || R.over) return;
  R.over = true; R.why = why;
  clearInterval(rushTimer);
  const st = rushStats();
  const t = R.day;
  st.today = { day: t, score: R.score, done: true };
  st.best = Math.max(st.best || 0, R.score);
  if (st.last !== t) {
    st.streak = (st.last === dayBefore(t) ? st.streak : 0) + 1;
    st.last = t;
  }
  saveRushStats(st);
  if (G.puzzle) G.puzzle.done = true;
  renderPuzzleBanner();
  if (silent) return;
  render(null, true);
  showRushCard();
}

/* Today's result, shown after a run or when opening the rush again today. */
function showRushCard() {
  const st = rushStats();
  if (currentView !== 'game') { leaveGame(); G.mode = 'idle'; showView('game'); buildBoard(); render(null, true); }
  closeOverlays();
  const score = (st.today && st.today.day === todayKey()) ? st.today.score : 0;
  const why = G.rush && G.rush.why;
  const wrap = document.createElement('div'); wrap.className = 'gameover';
  const inner = document.createElement('div'); inner.className = 'inner';
  const h = document.createElement('h3'); h.textContent = 'Today’s Puzzle Rush: ' + score;
  const p = document.createElement('p');
  p.textContent = why === 'time' ? 'Time’s up!' : why === 'strikes' ? 'Three strikes.' : why === 'done' ? 'You solved every puzzle!' : 'You’ve played today’s rush.';
  const q = document.createElement('p'); q.className = 'hint';
  const streak = currentStreak(st);
  q.textContent = 'Best: ' + (st.best || 0) + (streak ? ' · 🔥 ' + streak + '-day streak' : '') + ' · A new rush tomorrow.';
  const row = document.createElement('div'); row.className = 'row'; row.style.justifyContent = 'center';
  const home = document.createElement('button'); home.className = 'btn primary'; home.textContent = 'Home';
  home.onclick = () => { closeOverlays(); leaveGame(); G.mode = 'idle'; showView('home'); };
  row.appendChild(home);
  inner.appendChild(h); inner.appendChild(p); inner.appendChild(q); inner.appendChild(row);
  wrap.appendChild(inner); $('#overlays').appendChild(wrap);
}

/* Status line while a rush is on. */
function renderPuzzlePanel() {
  const box = $('#puzzlebox');
  if (!box) return;
  const z = G.mode === 'puzzle' ? G.puzzle : null, R = G.rush;
  box.style.display = (z && R) ? '' : 'none';
  if (!z || !R) return;
  const side = G.myColor === 'w' ? 'White' : 'Black';
  const sEl = $('#statusline');
  sEl.innerHTML = '';
  const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = 'Puzzle Rush';
  const txt = document.createElement('span');
  txt.textContent = R.over ? 'Finished' :
    z.msg === 'wrong' && z.done ? 'Wrong — strike!' :
    z.busy ? 'Opponent is replying…' :
    (z.msg === 'good' ? '✓ ' : '') + 'Find the best move for ' + side + '.';
  if (z.msg === 'wrong' && z.done) txt.style.color = 'var(--bad)';
  sEl.appendChild(badge); sEl.appendChild(txt);
  $('#rushscore').textContent = R.score;
  $('#rushstrikes').textContent = '✖'.repeat(R.strikes) + '○'.repeat(Math.max(0, RUSH_STRIKES - R.strikes));
  $('#rushclock').textContent = R.started ? fmtClock(Math.max(0, R.endsAt - Date.now())) : '3:00';
  $('#rushrating').textContent = z.p.rating;
  $('#btnundo').style.display = 'none';
}

/* The banner on the home screen. */
function renderPuzzleBanner() {
  const st = rushStats();
  const streak = currentStreak(st);
  const s = $('#puzzlestreak'), b = $('#puzzleblurb'), go = $('#puzzlego');
  if (!s) return;
  s.textContent = streak ? '🔥 ' + streak : '';
  s.title = streak ? streak + '-day streak' : '';
  if (playedToday(st)) {
    b.textContent = 'Today’s score: ' + st.today.score + ' (best ' + (st.best || 0) + '). A new rush tomorrow.';
    go.textContent = 'View';
  } else {
    b.textContent = '3 minutes, 3 strikes, once a day.' + (streak ? ' Keep your ' + streak + '-day streak going!' : '');
    go.textContent = 'Play';
  }
}

/* If the page is left during a run, it still counts. */
window.addEventListener('pagehide', () => {
  const R = G.rush;
  if (R && R.started && !R.over) {
    const st = rushStats();
    st.today = { day: R.day, score: R.score, done: true };
    st.best = Math.max(st.best || 0, R.score);
    if (st.last !== R.day) { st.streak = (st.last === dayBefore(R.day) ? st.streak : 0) + 1; st.last = R.day; }
    saveRushStats(st);
  }
});

function puzzleInit() {
  const nav = $('#navpuzzle');
  if (nav) nav.onclick = openRush;
  const ban = $('#puzzlebanner');
  if (ban) ban.onclick = openRush;
  renderPuzzleBanner();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', puzzleInit);
else puzzleInit();
