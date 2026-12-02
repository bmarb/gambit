/* Practice modes: opening practice, scenario positions, and the board editor
 * (three of the six mode cards on the Play page).
 *
 * Openings start a normal game against the chosen bot with the opening's
 * moves already played. Scenarios start from a set position against a
 * "sparring partner" and have a goal (checkmate, promote, or hold out).
 * The board editor lets you set up any position and play it.
 */
'use strict';

const OPENINGS = [
  { id: 'italian',   name: 'Italian Game',       side: 'w', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4', note: 'Aim your bishop at the weak f7 square and develop fast.' },
  { id: 'ruy',       name: 'Ruy Lopez',          side: 'w', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5', note: 'Pressure the knight that guards e5. A classic for centuries.' },
  { id: 'qgambit',   name: "Queen's Gambit",     side: 'w', moves: 'd2d4 d7d5 c2c4', note: 'Offer a pawn to win control of the centre.' },
  { id: 'london',    name: 'London System',      side: 'w', moves: 'd2d4 d7d5 g1f3 g8f6 c1f4', note: 'A calm, solid setup you can play against almost anything.' },
  { id: 'english',   name: 'English Opening',    side: 'w', moves: 'c2c4', note: 'Control d5 from the side and keep things flexible.' },
  { id: 'sicilian',  name: 'Sicilian Defence',   side: 'b', moves: 'e2e4 c7c5', note: 'Fight for the centre from the flank. Sharp and popular.' },
  { id: 'french',    name: 'French Defence',     side: 'b', moves: 'e2e4 e7e6 d2d4 d7d5', note: 'A sturdy pawn chain; counter-attack White’s centre later.' },
  { id: 'carokann',  name: 'Caro-Kann Defence',  side: 'b', moves: 'e2e4 c7c6 d2d4 d7d5', note: 'Like the French, but your light bishop stays free.' },
  { id: 'scandi',    name: 'Scandinavian',       side: 'b', moves: 'e2e4 d7d5', note: 'Hit White’s centre on move one.' },
  { id: 'kingsind',  name: "King's Indian",      side: 'b', moves: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7', note: 'Let White build a centre, then strike back at it.' }
];

/* Goals: 'mate' = checkmate the other side; 'promote' = make a new queen;
   'hold' = survive `n` of your own moves without losing (a draw also counts). */
const SCENARIOS = [
  { id: 'kq',     name: 'Checkmate with a queen',   side: 'w', goal: 'mate',    fen: '8/8/8/4k3/8/8/8/4K2Q w - - 0 1',
    note: 'King and queen against a lone king. Push the king to the edge, then mate. Watch out for stalemate!' },
  { id: 'kr',     name: 'Checkmate with a rook',    side: 'w', goal: 'mate',    fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    note: 'Harder than the queen: use your king to help box theirs in.' },
  { id: 'ladder', name: 'The two-rook ladder',      side: 'w', goal: 'mate',    fen: '8/8/3k4/8/8/8/8/RR2K3 w - - 0 1',
    note: 'Walk the rooks up the board one rank at a time.' },
  { id: 'promo',  name: 'Promote the pawn',         side: 'w', goal: 'promote', fen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1',
    note: 'Your king leads the way. Get the pawn to the end and make a queen.' },
  { id: 'stop',   name: 'Stop the pawn',            side: 'b', goal: 'hold', n: 20, fen: '4k3/8/8/8/8/4K3/4P3/8 b - - 0 1',
    note: 'You’re a pawn down. Keep your king in front of it and hold for 20 moves.' },
  { id: 'scholar', name: 'Survive the early attack', side: 'b', goal: 'hold', n: 12, moves: 'e2e4 e7e5 f1c4 b8c6 d1h5',
    note: 'White is going for a quick mate on f7. Defend, then fight back. Last 12 moves.' }
];

const GOAL_TEXT = {
  mate: 'Goal: checkmate',
  promote: 'Goal: promote to a queen',
  hold: s => 'Goal: hold for ' + s.n + ' moves'
};

/* The opponent in scenarios: strong, quiet, unrated. */
const SPARRING = {
  id: 'sparring', name: 'Sparring partner', short: 'Partner', elo: null,
  tag: '', bg: ['#8a7a5a', '#4a3f2c'],
  face: '<path d="M11 13h18v8c0 7-4 11-9 13-5-2-9-6-9-13z" fill="#d9c8a0" stroke="#fff3d6" stroke-width="1"/>' +
        '<path d="M20 15v17M13 21h14" stroke="#7a5a2a" stroke-width="2.2"/>',
  play: { depth: 3, window: 0, blunder: 0, flair: 0 },
  lines: {}
};

function practiceDone() {
  try { return JSON.parse(localStorage.getItem('gambit.practice.done') || '{}'); } catch (e) { return {}; }
}
function markPracticeDone(id) {
  const d = practiceDone(); d[id] = (d[id] || 0) + 1;
  try { localStorage.setItem('gambit.practice.done', JSON.stringify(d)); } catch (e) {}
}

function startOpening(o) {
  blip('ui');
  startAI(o.side, { moves: o.moves.split(' '), opening: o.id });
  toast(o.name + ' — your move as ' + (o.side === 'w' ? 'White' : 'Black') + ' against ' + ((currentBot() || {}).short || 'the computer'));
}
function startScenario(sc) {
  blip('ui');
  startAI(sc.side, {
    fen: sc.fen, moves: sc.moves ? sc.moves.split(' ') : [],
    bot: SPARRING, scenario: { id: sc.id, name: sc.name, goal: sc.goal, n: sc.n || 0 }
  });
}

/* Called after every move in a game that has a scenario. */
function checkScenario(before, m, after, st) {
  const sc = G.scenario;
  if (!sc || G.over || st.over) return;
  const mover = before.turn;
  if (sc.goal === 'promote' && mover === G.myColor && m.promo) {
    G.over = { result: G.myColor, reason: 'promotion' };
  } else if (sc.goal === 'hold') {
    if (mover !== G.myColor && m.promo) {
      G.over = { result: mover, reason: 'promotion' };
    } else if (mover !== G.myColor) {
      const startPlies = (G.startOpts && G.startOpts.moves) ? G.startOpts.moves.length : 0;
      const mine = G.hist.slice(startPlies, -1).filter(s => s.turn === G.myColor).length;
      if (mine >= sc.n) G.over = { result: 'draw', reason: 'holding out for ' + sc.n + ' moves' };
    }
  }
  if (G.over) {
    G.clk = typeof clockStop === 'function' ? clockStop(G.clk) : G.clk;
    blip('end'); render(null, false); showGameOver();
  }
}

/* For the game-over card: did the scenario's goal get met? */
function scenarioVerdict() {
  const sc = G.scenario;
  if (!sc || !G.over) return null;
  const ok = (sc.goal === 'hold') ? G.over.result !== (G.myColor === 'w' ? 'b' : 'w')
                                  : G.over.result === G.myColor;
  if (ok && !sc.recorded) { sc.recorded = true; markPracticeDone(sc.id); }
  return ok ? '✓ Goal complete!' : '✗ Goal not reached — press Play again to retry.';
}

function scenarioStatus() {
  const sc = G.scenario;
  if (!sc) return null;
  const g = GOAL_TEXT[sc.goal];
  return sc.name + ' · ' + (typeof g === 'function' ? g(sc) : g);
}

/* ---------------- the Practice page ---------------- */
function renderPractice() {
  const done = practiceDone();
  const og = $('#openinggrid'), sg = $('#scenariogrid');
  if (!og || !sg) return;
  og.innerHTML = ''; sg.innerHTML = '';
  OPENINGS.forEach(o => {
    const c = document.createElement('button');
    c.type = 'button'; c.className = 'praccard';
    const t = document.createElement('strong'); t.textContent = o.name;
    const side = document.createElement('span'); side.className = 'pracside ' + o.side;
    side.textContent = o.side === 'w' ? 'Play as White' : 'Play as Black';
    const n = document.createElement('span'); n.className = 'pracnote'; n.textContent = o.note;
    c.appendChild(t); c.appendChild(side); c.appendChild(n);
    c.onclick = () => startOpening(o);
    og.appendChild(c);
  });
  SCENARIOS.forEach(sc => {
    const c = document.createElement('button');
    c.type = 'button'; c.className = 'praccard';
    const t = document.createElement('strong'); t.textContent = sc.name;
    const g = document.createElement('span'); g.className = 'pracside ' + sc.side;
    const gt = GOAL_TEXT[sc.goal];
    g.textContent = (typeof gt === 'function' ? gt(sc) : gt) + ' · as ' + (sc.side === 'w' ? 'White' : 'Black');
    const n = document.createElement('span'); n.className = 'pracnote'; n.textContent = sc.note;
    c.appendChild(t); c.appendChild(g); c.appendChild(n);
    if (done[sc.id]) { const w = document.createElement('span'); w.className = 'botwon'; w.textContent = '✓ Completed'; c.appendChild(w); }
    c.onclick = () => startScenario(sc);
    sg.appendChild(c);
  });
  const bot = chosenBot();
  const who = $('#practicebot');
  if (who && bot) who.textContent = bot.name + ' (' + bot.elo + ')';
}

/* ---------------- board editor ---------------- */
const ED = { board: null, turn: 'w', piece: 'wK', flipped: false };
const ED_PIECES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP', 'x'];

function edFromState(s) { ED.board = s.board.slice(); ED.turn = s.turn; }
function edFen() {
  let rows = [];
  for (let r = 0; r < 8; r++) {
    let row = '', empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = ED.board[r * 8 + f];
      if (!p) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      row += p[0] === 'w' ? p[1] : p[1].toLowerCase();
    }
    if (empty) row += empty;
    rows.push(row);
  }
  const b = ED.board;
  let c = '';
  if (b[60] === 'wK' && b[63] === 'wR') c += 'K';
  if (b[60] === 'wK' && b[56] === 'wR') c += 'Q';
  if (b[4] === 'bK' && b[7] === 'bR') c += 'k';
  if (b[4] === 'bK' && b[0] === 'bR') c += 'q';
  return rows.join('/') + ' ' + ED.turn + ' ' + (c || '-') + ' - 0 1';
}
/* Returns a reason the position can't be played, or null if it's fine. */
function edProblem() {
  const b = ED.board;
  const count = p => b.filter(x => x === p).length;
  if (count('wK') !== 1 || count('bK') !== 1) return 'Each side needs exactly one king.';
  for (let f = 0; f < 8; f++) if ((b[f] && b[f][1] === 'P') || (b[56 + f] && b[56 + f][1] === 'P')) return 'Pawns can’t stand on the first or last rank.';
  const s = Chess.fromFen(edFen());
  if (!s) return 'That position can’t be read.';
  const notToMove = ED.turn === 'w' ? 'b' : 'w';
  if (Chess.inCheck(s, notToMove)) return 'The side that isn’t moving is in check — that can’t happen.';
  if (Chess.statusOf(s, [Chess.positionKey(s)]).over) return 'The game would already be over in this position.';
  return null;
}

function renderEditor() {
  const grid = $('#edboard'), pal = $('#edpalette');
  if (!grid || !pal) return;
  grid.innerHTML = '';
  grid.dataset.flip = ED.flipped ? '1' : '0';
  for (let slot = 0; slot < 64; slot++) {
    const i = ED.flipped ? 63 - slot : slot;
    const sq = document.createElement('button');
    sq.type = 'button';
    const f = i % 8, r = (i - f) / 8;
    sq.className = 'edsq ' + ((f + r) % 2 ? 'dark' : 'light');
    sq.setAttribute('aria-label', Chess.sqName(i) + (ED.board[i] ? ' ' + ED.board[i] : ' empty'));
    if (ED.board[i]) sq.innerHTML = Pieces.svgFor(ED.board[i], cfg.pieces);
    sq.onclick = () => {
      if (ED.piece === 'x') ED.board[i] = null;
      else ED.board[i] = (ED.board[i] === ED.piece) ? null : ED.piece;
      renderEditor();
    };
    grid.appendChild(sq);
  }
  pal.innerHTML = '';
  ED_PIECES.forEach(p => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'edpiece' + (ED.piece === p ? ' on' : '');
    b.title = p === 'x' ? 'Eraser' : (p[0] === 'w' ? 'White ' : 'Black ') + { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' }[p[1]];
    b.setAttribute('aria-label', b.title);
    b.innerHTML = p === 'x' ? '<span class="eraser">✕</span>' : Pieces.svgFor(p, cfg.pieces);
    b.onclick = () => { ED.piece = p; renderEditor(); };
    pal.appendChild(b);
  });
  $$('#edturn button').forEach(b => b.classList.toggle('primary', b.dataset.turn === ED.turn));
  const prob = edProblem();
  $('#edproblem').textContent = prob || 'Ready to play.';
  $('#edproblem').style.color = prob ? 'var(--bad)' : 'var(--good)';
  $$('.edplay').forEach(b => { b.disabled = !!prob; });
  $('#edfen').value = edFen();
}

function openEditor() {
  if (!ED.board) edFromState(Chess.newGame());
  showView('editor');
  renderEditor();
}

function practiceInit() {
  /* the three practice modes on the Play page */
  $('#m-openings').onclick = () => { blip('ui'); renderPractice(); selectMode('openings'); };
  $('#m-scenarios').onclick = () => { blip('ui'); renderPractice(); selectMode('scenarios'); };
  $('#m-anypos').onclick = () => { blip('ui'); clearModes(); openEditor(); };
  $('#edback').onclick = () => showView('home');
  $('#edclear').onclick = () => { ED.board = new Array(64).fill(null); renderEditor(); };
  $('#edstart').onclick = () => { edFromState(Chess.newGame()); renderEditor(); };
  $('#edflip').onclick = () => { ED.flipped = !ED.flipped; renderEditor(); };
  $$('#edturn button').forEach(b => b.onclick = () => { ED.turn = b.dataset.turn; renderEditor(); });
  $('#edfenload').onclick = () => {
    const s = Chess.fromFen($('#edfen').value);
    if (!s) { toast('That FEN couldn’t be read'); return; }
    edFromState(s); renderEditor();
  };
  const play = how => {
    if (edProblem()) return;
    const fen = edFen();
    if (how === 'local') startLocal({ fen });
    else startAI(how === 'white' ? 'w' : 'b', { fen });
  };
  $('#edplayw').onclick = () => play('white');
  $('#edplayb').onclick = () => play('black');
  $('#edplaylocal').onclick = () => play('local');
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', practiceInit);
else practiceInit();
