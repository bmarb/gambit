/* Daily puzzle.
 *
 * The puzzle of the day comes from lichess.org's public API (its puzzles are
 * public domain), so everyone gets the same one each day. It plays on the
 * normal game screen as G.mode === 'puzzle': the player makes the moves of the
 * solution, the other side's replies are played automatically, and a wrong
 * move is refused rather than played.
 *
 * Streaks and solved puzzles are kept in this browser only.
 */
'use strict';

const PUZZLE_URL = 'https://lichess.org/api/puzzle/daily';
const PUZZLE_CACHE = 'gambit.puzzle.daily';
const PUZZLE_STATS = 'gambit.puzzle.stats';

function todayKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function dayBefore(key) {
  const [y, m, d] = key.split('-').map(Number);
  return todayKey(new Date(y, m - 1, d - 1));
}

function puzzleStats() {
  try { return Object.assign({ streak: 0, best: 0, last: null, solved: {} }, JSON.parse(localStorage.getItem(PUZZLE_STATS) || '{}')); }
  catch (e) { return { streak: 0, best: 0, last: null, solved: {} }; }
}
function savePuzzleStats(s) { try { localStorage.setItem(PUZZLE_STATS, JSON.stringify(s)); } catch (e) {} }
/* The streak only counts if the last solve was today or yesterday. */
function currentStreak(s) {
  s = s || puzzleStats();
  const t = todayKey();
  return (s.last === t || s.last === dayBefore(t)) ? s.streak : 0;
}

/* Today's puzzle, fetched once a day and kept for the rest of it. */
async function loadDailyPuzzle() {
  const t = todayKey();
  try {
    const c = JSON.parse(localStorage.getItem(PUZZLE_CACHE) || 'null');
    if (c && c.day === t && c.p) return c.p;
  } catch (e) {}
  const r = await fetch(PUZZLE_URL, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const d = await r.json();
  const pz = d && d.puzzle;
  if (!pz || !pz.fen || !Array.isArray(pz.solution) || !pz.solution.length) throw new Error('bad puzzle');
  const p = { id: pz.id, fen: pz.fen, solution: pz.solution, rating: pz.rating, themes: pz.themes || [], lastMove: pz.lastMove || null };
  try { localStorage.setItem(PUZZLE_CACHE, JSON.stringify({ day: t, p })); } catch (e) {}
  return p;
}

function uciOf(m) { return Chess.sqName(m.from) + Chess.sqName(m.to) + (m.promo ? m.promo.toLowerCase() : ''); }
function moveFromUci(s, uci) {
  return Chess.legalMoves(s).find(m => uciOf(m) === uci) ||
         Chess.legalMoves(s).find(m => uciOf(m) === uci.slice(0, 4) && !m.promo) || null;
}

async function openDailyPuzzle() {
  blip('ui');
  let p;
  try { p = await loadDailyPuzzle(); }
  catch (e) { toast("Couldn't load today's puzzle. Check your connection and try again."); return; }
  startPuzzle(p);
}

function startPuzzle(p) {
  const s0 = Chess.fromFen(p.fen);
  if (!s0) { toast("Today's puzzle couldn't be read. Try again later."); return; }
  leaveGame();
  resetGame();
  G.mode = 'puzzle';
  G.hist = [s0]; G.keys = [Chess.positionKey(s0)];
  G.myColor = s0.turn;
  G.flipped = G.myColor === 'b';
  G.puzzle = { p, step: 0, mistakes: 0, helped: false, done: false, busy: false, msg: null };
  showView('game'); buildBoard(); render(null, true);
}

/* Every move the player makes in puzzle mode comes through here. */
function puzzlePlayerMove(m) {
  const z = G.puzzle;
  if (!z || z.done || z.busy) return;
  const want = z.p.solution[z.step];
  const s = live();
  const after = Chess.makeMove(s, m);
  const mates = Chess.statusOf(after, G.keys.concat([Chess.positionKey(after)])).reason === 'checkmate';
  if (uciOf(m) !== want && !mates) {
    z.mistakes++;
    z.msg = 'wrong';
    G.sel = -1; G.legal = [];
    blip('ui');
    render(null, true);
    return;
  }
  z.msg = null;
  commit(m);
  z.step++;
  if (mates || z.step >= z.p.solution.length) { puzzleSolved(); return; }
  /* the other side's reply */
  z.busy = true;
  renderPanel();
  setTimeout(() => {
    if (G.mode !== 'puzzle' || G.puzzle !== z) return;
    const reply = moveFromUci(live(), z.p.solution[z.step]);
    z.busy = false;
    if (reply) { commit(reply); z.step++; }
    z.msg = 'good';
    if (z.step >= z.p.solution.length) puzzleSolved();
    else renderPanel();
  }, 550);
}

function puzzleSolved() {
  const z = G.puzzle;
  z.done = true; z.busy = false;
  const clean = !z.mistakes && !z.helped;
  const st = puzzleStats();
  const t = todayKey();
  if (!st.solved[z.p.id]) {
    st.solved[z.p.id] = { day: t, clean };
    if (st.last !== t) {
      st.streak = (st.last === dayBefore(t) ? st.streak : 0) + 1;
      st.last = t;
      st.best = Math.max(st.best || 0, st.streak);
    }
    savePuzzleStats(st);
  }
  z.msg = clean ? 'clean' : 'solved';
  blip('great');
  render(null, false);
  renderPuzzleBanner();
}

function puzzleHint() {
  const z = G.puzzle;
  if (!z || z.done || z.busy) return;
  const m = moveFromUci(live(), z.p.solution[z.step]);
  if (!m) return;
  z.helped = true;
  G.sel = m.from;
  G.legal = Chess.legalMoves(live()).filter(x => x.from === m.from);
  z.msg = 'hint';
  render(null, true);
}

function puzzleShowSolution() {
  const z = G.puzzle;
  if (!z || z.done || z.busy) return;
  z.helped = true;
  z.busy = true;
  const next = () => {
    if (G.mode !== 'puzzle' || G.puzzle !== z) return;
    if (z.step >= z.p.solution.length) { z.busy = false; z.done = true; z.msg = 'shown'; render(null, false); return; }
    const m = moveFromUci(live(), z.p.solution[z.step]);
    if (!m) { z.busy = false; z.done = true; z.msg = 'shown'; render(null, false); return; }
    commit(m); z.step++;
    setTimeout(next, 650);
  };
  G.sel = -1; G.legal = [];
  next();
}

/* Status line and buttons on the game screen while a puzzle is open. */
function renderPuzzlePanel() {
  const box = $('#puzzlebox');
  if (!box) return;
  const z = G.mode === 'puzzle' ? G.puzzle : null;
  box.style.display = z ? '' : 'none';
  if (!z) return;
  const side = G.myColor === 'w' ? 'White' : 'Black';
  const sEl = $('#statusline');
  sEl.innerHTML = '';
  const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = 'Puzzle';
  const txt = document.createElement('span');
  txt.textContent = {
    wrong:  'Not the move — try again.',
    good:   'Correct! Keep going.',
    hint:   'Hint: move the highlighted piece.',
    clean:  'Solved first try! 🎉',
    solved: 'Solved!',
    shown:  'That was the solution. Try again tomorrow.'
  }[z.msg] || (z.busy ? 'Opponent is replying…' : 'Find the best move for ' + side + '.');
  if (z.msg === 'wrong') txt.style.color = 'var(--bad)';
  if (z.msg === 'clean' || z.msg === 'solved' || z.msg === 'good') txt.style.color = 'var(--good)';
  sEl.appendChild(badge); sEl.appendChild(txt);
  const themes = (z.p.themes || []).filter(t => !/^(short|long|veryLong|oneMove|advantage|crushing|equality|master|masterVsMaster|superGM)$/.test(t))
    .slice(0, 3).map(t => t.replace(/([A-Z])/g, ' $1').toLowerCase());
  const streak = currentStreak();
  $('#puzzlemeta').textContent = 'Rated ' + z.p.rating + (themes.length ? ' · ' + themes.join(', ') : '') +
    (streak ? ' · streak ' + streak + ' day' + (streak === 1 ? '' : 's') : '');
  $('#puzzlehint').disabled = z.done || z.busy;
  $('#puzzleshow').disabled = z.done || z.busy;
  $('#btnundo').style.display = 'none';
}

/* The banner on the home screen. */
function renderPuzzleBanner() {
  const st = puzzleStats();
  const streak = currentStreak(st);
  const solvedToday = st.last === todayKey();
  const s = $('#puzzlestreak'), b = $('#puzzleblurb'), go = $('#puzzlego');
  if (!s) return;
  s.textContent = streak ? '🔥 ' + streak : '';
  s.title = streak ? streak + '-day streak (best ' + (st.best || streak) + ')' : '';
  b.textContent = solvedToday ? 'Solved today. Come back tomorrow for a new one.' :
    streak ? 'Keep your ' + streak + '-day streak going.' : 'A new position to solve every day.';
  go.textContent = solvedToday ? 'View' : 'Solve';
}

function puzzleInit() {
  const nav = $('#navpuzzle');
  if (nav) nav.onclick = openDailyPuzzle;
  const ban = $('#puzzlebanner');
  if (ban) ban.onclick = openDailyPuzzle;
  $('#puzzlehint').onclick = puzzleHint;
  $('#puzzleshow').onclick = puzzleShowSolution;
  $('#puzzleretry').onclick = () => { if (G.puzzle) startPuzzle(G.puzzle.p); };
  renderPuzzleBanner();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', puzzleInit);
else puzzleInit();
