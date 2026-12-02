/* Gambit — app logic. Part A: settings, state, board rendering, input. */
'use strict';

const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

/* ---------------- settings ---------------- */
const THEMES = [
  { id:'walnut',  name:'Walnut'   }, { id:'slate',   name:'Slate'  },
  { id:'emerald', name:'Emerald'  }, { id:'ocean',   name:'Ocean'  },
  { id:'rose',    name:'Rose'     }, { id:'midnight',name:'Midnight'},
  { id:'coral',   name:'Coral'    }, { id:'mono',    name:'Mono'   },
  { id:'forest',  name:'Forest'   }, { id:'sunset',  name:'Sunset' },
  { id:'ice',     name:'Ice'      }, { id:'plum',    name:'Plum'   },
  { id:'sand',    name:'Sand'     }, { id:'carbon',  name:'Carbon' },
  { id:'parchment', name:'Parchment', g:'Medieval' },
  { id:'castle',    name:'Castle',    g:'Medieval' },
  { id:'heraldry',  name:'Heraldry',  g:'Medieval' },
  { id:'royal',     name:'Royal',     g:'Medieval' },
  { id:'moss',      name:'Moss',      g:'Medieval' },
  { id:'iron',      name:'Iron',      g:'Medieval' }
];
const SKINS = [
  { id:'midnight',  name:'Midnight'  },
  { id:'parchment', name:'Parchment' },
  { id:'keep',      name:'Keep'      },
  { id:'custom',    name:'Your own'  }
];
const SKIN_SWATCH = { midnight:['#161b23','#7ea2ff'], parchment:['#f6efdd','#8a5a1e'],
                      keep:['#221c15','#d9a441'], custom:['#101722','#2a3550'] };
const DEFAULTS = { theme:'walnut', pieces:'sleek', skin:'keep', bg:'#101722', sound:true, coords:true, dots:true, anim:true,
                   splash:true, aiDepth:2, bot:null, tc:'none' };
let cfg = (function () {
  try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('gambit.cfg') || '{}')); }
  catch (e) { return Object.assign({}, DEFAULTS); }
})();
/* The bot chosen in this browser; older saves only had a strength 1-4. */
function currentBot() {
  if (G.botOverride) return G.botOverride;          /* a practice partner for scenarios */
  return chosenBot();
}
/* The bot picked on the Play page, ignoring any scenario partner. */
function chosenBot() {
  if (!window.Bots) return null;
  return Bots.byId(cfg.bot) || Bots.byId(Bots.BY_DEPTH[cfg.aiDepth]) || Bots.list[2];
}
function saveCfg() { try { localStorage.setItem('gambit.cfg', JSON.stringify(cfg)); } catch (e) {} }
function remember(k, v) { try { localStorage.setItem('gambit.' + k, v); } catch (e) {} }
function recall(k) { try { return localStorage.getItem('gambit.' + k); } catch (e) { return null; } }

/* ---------------- game state ---------------- */
const G = {
  mode: 'idle',           /* 'local' | 'ai' | 'online' */
  hist: [Chess.newGame()],
  moves: [],              /* [{f,t,p}] */
  sans: [],
  keys: [Chess.positionKey(Chess.newGame())],
  myColor: 'w',
  flipped: false,
  view: -1,               /* -1 = live, else index into hist */
  sel: -1,
  legal: [],
  over: null,             /* {result, reason} */
  aiThinking: false,
  online: null,           /* server doc */
  tc: null,               /* {base, inc} or null for untimed */
  clk: null,              /* {w, b, since, run} */
  spectating: false,
  pushing: false
};
function live() { return G.hist[G.hist.length - 1]; }
function cur()  { return G.view < 0 ? live() : G.hist[G.view]; }
function atLive(){ return G.view < 0 || G.view === G.hist.length - 1; }

function resetGame() {
  const s = Chess.newGame();
  G.hist = [s]; G.moves = []; G.sans = []; G.keys = [Chess.positionKey(s)];
  G.view = -1; G.sel = -1; G.legal = []; G.over = null; G.aiThinking = false;
  G.clk = null;
  stopTurnAlert();
}

function rebuildFrom(raw) {
  let s = Chess.newGame();
  const hist = [s], sans = [], keys = [Chess.positionKey(s)], moves = [];
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i];
    const m = Chess.moveFor(s, r.f, r.t, r.p || undefined);
    if (!m) break;
    sans.push(Chess.san(s, m));
    s = Chess.makeMove(s, m);
    hist.push(s); keys.push(Chess.positionKey(s));
    moves.push({ f: r.f, t: r.t, p: r.p || null });
  }
  return { hist, sans, keys, moves };
}

/* ---------------- sound ---------------- */
let actx = null;
function blip(kind) {
  if (!cfg.sound) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx = actx || new AC();
    if (actx.state === 'suspended') actx.resume();
    const t = actx.currentTime;
    const spec = {
      move:    [294, 0.075, 'triangle', 0.14],
      capture: [146, 0.13,  'sawtooth', 0.12],
      check:   [660, 0.16,  'square',   0.08],
      end:     [110, 0.34,  'triangle', 0.14],
      ui:      [523, 0.05,  'sine',     0.07],
      great:   [784, 0.22,  'triangle', 0.10]
    }[kind] || [294, 0.08, 'triangle', 0.1];
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = spec[2];
    o.frequency.setValueAtTime(spec[0], t);
    if (kind === 'end') o.frequency.exponentialRampToValueAtTime(60, t + spec[1]);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(spec[3], t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + spec[1]);
    o.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + spec[1] + 0.03);
  } catch (e) {}
}

/* ---------------- clocks ---------------- */
const TIME_CONTROLS = {
  none:  { label:'Untimed',  base:0,       inc:0 },
  m3:    { label:'3 min',    base:180000,  inc:0 },
  m5:    { label:'5 min',    base:300000,  inc:0 },
  m10:   { label:'10 min',   base:600000,  inc:0 },
  m10i5: { label:'10 + 5',   base:600000,  inc:5000 }
};

/* A clock is {w, b, since, run}: milliseconds left for each side, when the
   running side's turn started, and whose clock is going. */
function startClock(tc) {
  if (!tc || !tc.base) return null;
  return { w: tc.base, b: tc.base, since: Date.now(), run: 'w' };
}
function clockAfterMove(clk, tc, mover) {
  if (!clk || !tc) return null;
  const spent = Date.now() - clk.since;
  const left = Math.max(0, clk[mover] - spent) + (tc.inc || 0);
  const next = { w: clk.w, b: clk.b, since: Date.now(), run: mover === 'w' ? 'b' : 'w' };
  next[mover] = left;
  return next;
}
function clockStop(clk) {
  if (!clk || !clk.run) return clk;
  const spent = Date.now() - clk.since;
  const out = { w: clk.w, b: clk.b, since: clk.since, run: null };
  out[clk.run] = Math.max(0, clk[clk.run] - spent);
  return out;
}
/* Milliseconds left for a colour right now. */
function msLeft(colour) {
  const clk = G.clk;
  if (!clk) return null;
  if (clk.run !== colour || G.over) return Math.max(0, clk[colour]);
  return Math.max(0, clk[colour] - (Date.now() - clk.since));
}
function fmtClock(ms) {
  if (ms == null) return '';
  const t = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(t / 60), s = t % 60;
  if (ms < 20000) {                       /* tenths in the last seconds */
    const tenths = Math.max(0, Math.floor((ms % 1000) / 100));
    return m + ':' + String(s).padStart(2, '0') + '.' + tenths;
  }
  return m + ':' + String(s).padStart(2, '0');
}

/* ---------------- "your turn" while the tab is in the background -------- */
let turnAlert = { timer: null, original: null };
function startTurnAlert() {
  if (turnAlert.timer || !document.hidden) return;
  turnAlert.original = document.title;
  let on = false;
  turnAlert.timer = setInterval(() => {
    on = !on;
    document.title = on ? '\u25cf Your move \u2014 Gambit' : turnAlert.original;
  }, 900);
  document.title = '\u25cf Your move \u2014 Gambit';
  blip('check');
}
function stopTurnAlert() {
  if (!turnAlert.timer) return;
  clearInterval(turnAlert.timer);
  turnAlert.timer = null;
  if (turnAlert.original) document.title = turnAlert.original;
}

/* ---------------- toast ---------------- */
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
}

/* ---------------- board rendering ---------------- */
const boardEl  = () => $('#board');
const piecesEl = () => $('#pieces');
let pcEls = {};           /* board index -> element */
let sqEls = [];           /* display slot -> element */

function disp(i) { return G.flipped ? 63 - i : i; }

function buildBoard() {
  const b = boardEl();
  b.innerHTML = '';
  sqEls = [];
  for (let slot = 0; slot < 64; slot++) {
    const i = G.flipped ? 63 - slot : slot;
    const f = i % 8, r = (i - f) / 8;
    const d = document.createElement('div');
    d.className = 'sq ' + ((f + r) % 2 === 0 ? 'l' : 'd');
    d.dataset.i = String(i);
    if (cfg.coords) {
      const showFile = G.flipped ? r === 0 : r === 7;
      const showRank = G.flipped ? f === 7 : f === 0;
      if (showFile) {
        const c = document.createElement('span');
        c.className = 'coord f'; c.textContent = Chess.FILES[f]; d.appendChild(c);
      }
      if (showRank) {
        const c = document.createElement('span');
        c.className = 'coord r'; c.textContent = String(8 - r); d.appendChild(c);
      }
    }
    b.appendChild(d);
    sqEls[slot] = d;
  }
  pcEls = {};
  piecesEl().innerHTML = '';
  syncPieces(null, true);
}

function place(el, i) {
  const d = disp(i);
  el.style.left = (d % 8) * 12.5 + '%';
  el.style.top  = Math.floor(d / 8) * 12.5 + '%';
}

function mkPiece(p, i) {
  const el = document.createElement('div');
  el.className = 'pc';
  el.dataset.p = p;
  el.innerHTML = Pieces.svgFor(p, cfg.pieces);
  place(el, i);
  piecesEl().appendChild(el);
  return el;
}

/* move: the move just played (enables the slide animation), or null */
function syncPieces(move, instant) {
  const b = cur().board;
  if (move && cfg.anim && !instant) {
    const el = pcEls[move.from];
    if (el) {
      if (pcEls[move.to] && pcEls[move.to] !== el) pcEls[move.to].remove();
      delete pcEls[move.from];
      pcEls[move.to] = el;
      place(el, move.to);
      if (move.promo) { el.dataset.p = b[move.to]; el.innerHTML = Pieces.svgFor(b[move.to], cfg.pieces); }
    }
    if (move.castle) {
      const pair = { wk:[63,61], wq:[56,59], bk:[7,5], bq:[0,3] }[move.castle];
      const rk = pcEls[pair[0]];
      if (rk) {
        delete pcEls[pair[0]];
        if (pcEls[pair[1]]) pcEls[pair[1]].remove();
        pcEls[pair[1]] = rk; place(rk, pair[1]);
      }
    }
    if (move.epCap) {
      const victim = move.to + (b[move.to] && b[move.to][0] === 'w' ? 8 : -8);
      if (pcEls[victim]) { pcEls[victim].remove(); delete pcEls[victim]; }
    }
  }
  for (let i = 0; i < 64; i++) {
    const want = b[i], el = pcEls[i];
    if (want && !el) pcEls[i] = mkPiece(want, i);
    else if (!want && el) { el.remove(); delete pcEls[i]; }
    else if (want && el && el.dataset.p !== want) {
      el.dataset.p = want; el.innerHTML = Pieces.svgFor(want, cfg.pieces); place(el, i);
    } else if (el) place(el, i);
  }
}

/* While a decisive splash is playing, the game-over panel holds back so the
   burst is not hidden behind it. */
let splashUntil = 0;

/* A burst of gold under the piece that just landed. level 1 = a move that
   wins something, level 2 = a decisive one (a piece, a promotion, mate). */
function splash(i, level) {
  if (!cfg.splash || !level) return;
  const host = piecesEl();
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'splash' + (level >= 2 ? ' big' : '');
  const d = disp(i);
  el.style.left = (d % 8) * 12.5 + '%';
  el.style.top = Math.floor(d / 8) * 12.5 + '%';
  const glow = document.createElement('span'); glow.className = 'glow';
  const ring = document.createElement('span'); ring.className = 'ring2';
  el.appendChild(glow); el.appendChild(ring);
  const n = level >= 2 ? 9 : 6;
  for (let k = 0; k < n; k++) {
    const sp = document.createElement('span');
    sp.className = 'spark';
    const ang = (Math.PI * 2 * k) / n + Math.random() * 0.5;
    const far = (level >= 2 ? 30 : 21) + Math.random() * 8;
    sp.style.setProperty('--dx', (Math.cos(ang) * far).toFixed(1) + 'px');
    sp.style.setProperty('--dy', (Math.sin(ang) * far).toFixed(1) + 'px');
    sp.style.animationDelay = Math.round(Math.random() * 70) + 'ms';
    el.appendChild(sp);
  }
  host.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

/* fired as the piece lands rather than as it leaves */
function splashWhenLanded(i, level) {
  if (!level) return;
  if (level >= 2 && cfg.splash) splashUntil = Date.now() + 980;
  setTimeout(() => splash(i, level), cfg.anim ? 150 : 10);
}

function lastMoveObj() {
  const n = G.view < 0 ? G.hist.length - 1 : G.view;
  if (n <= 0) return null;
  const before = G.hist[n - 1], r = G.moves[n - 1];
  return Chess.moveFor(before, r.f, r.t, r.p || undefined);
}

function paintSquares() {
  const s = cur();
  const lm = lastMoveObj();
  const st = G.over ? null : Chess.statusOf(s, G.view < 0 ? G.keys : G.keys.slice(0, G.view + 1));
  const checked = st ? st.check : (Chess.inCheck(s, s.turn) && !G.over);
  const kingAt = (checked || (G.over && G.over.reason === 'checkmate')) ? Chess.kingSq(s.board, s.turn) : -1;
  for (let slot = 0; slot < 64; slot++) {
    const el = sqEls[slot];
    if (!el) continue;
    const i = Number(el.dataset.i);
    el.className = 'sq ' + (((i % 8) + Math.floor(i / 8)) % 2 === 0 ? 'l' : 'd');
    $$('.dot,.ring', el).forEach(x => x.remove());
    if (lm && (i === lm.from || i === lm.to)) el.classList.add('last');
    if (i === G.sel) el.classList.add('sel');
    if (kingAt === i) el.classList.add('chk');
    if (cfg.dots && G.sel >= 0) {
      const mv = G.legal.filter(m => m.to === i);
      if (mv.length) {
        const d = document.createElement('span');
        d.className = cur().board[i] || mv[0].epCap ? 'ring' : 'dot';
        el.appendChild(d);
      }
    }
  }
}

function render(move, instant) {
  const shell = $('#boardshell');
  shell.dataset.flip = G.flipped ? '1' : '0';
  syncPieces(move, instant);
  paintSquares();
  renderStrips();
  renderPanel();
}

/* ---------------- player strips ---------------- */
const START_COUNT = { P:8, N:2, B:2, R:2, Q:1 };
function capturedBy(board, colour) {   /* pieces of `colour` that are gone */
  const have = { P:0, N:0, B:0, R:0, Q:0 };
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p[0] === colour && p[1] !== 'K') have[p[1]]++;
  }
  const gone = [];
  Object.keys(START_COUNT).forEach(t => {
    for (let k = 0; k < START_COUNT[t] - have[t]; k++) gone.push(colour + t);
  });
  return gone;
}
function material(board, colour) {
  const v = { P:1, N:3, B:3, R:5, Q:9 };
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p[0] === colour && p[1] !== 'K') s += v[p[1]];
  }
  return s;
}

function stripFor(colour, where) {
  const s = cur();
  const el = $(where === 'top' ? '#ptop' : '#pbot');
  const lost = capturedBy(s.board, colour === 'w' ? 'b' : 'w');
  const diff = material(s.board, colour) - material(s.board, colour === 'w' ? 'b' : 'w');
  const nm = playerName(colour);
  const rt = playerRating(colour);
  el.className = 'pstrip' + (where === 'bot' ? ' bottom' : '') +
    (!G.over && s.turn === colour ? ' active' : '');
  el.innerHTML = '';
  const led = document.createElement('span'); led.className = 'turnled'; el.appendChild(led);
  const av = document.createElement('span'); av.className = 'avatar';
  const bot = (G.mode === 'ai' && colour !== G.myColor) ? currentBot() : null;
  if (bot) { av.className = 'avatar botav'; av.innerHTML = Bots.avatarSvg(bot, 27); }
  else av.textContent = (nm || '?').trim().charAt(0).toUpperCase();
  el.appendChild(av);
  const name = document.createElement('span'); name.className = 'nm'; name.textContent = nm;
  el.appendChild(name);
  if (rt != null) {
    const c = document.createElement('span'); c.className = 'rating-chip';
    c.textContent = String(rt); el.appendChild(c);
  }
  const taken = document.createElement('span'); taken.className = 'taken';
  lost.forEach(p => {
    const g = document.createElement('span');
    g.textContent = Pieces.SOLID[p[1]];
    g.style.fontFamily = "'DejaVu Sans','Segoe UI Symbol',serif";
    g.style.opacity = p[0] === 'w' ? '.95' : '.7';
    taken.appendChild(g);
  });
  el.appendChild(taken);
  const sp = document.createElement('span'); sp.className = 'spacer'; el.appendChild(sp);
  if (diff > 0) {
    const a = document.createElement('span'); a.className = 'adv'; a.textContent = '+' + diff;
    el.appendChild(a);
  }
  if (G.clk) {
    const left = msLeft(colour);
    const c = document.createElement('span');
    c.className = 'clock' + (G.clk.run === colour && !G.over ? ' running' : '') +
      (left < 20000 ? ' low' : '') + (left <= 0 ? ' out' : '');
    c.textContent = fmtClock(left);
    clockEls[colour] = c;
    el.appendChild(c);
  }
}
const clockEls = {};

/* Repaints just the clock text, and calls time when a flag falls. */
function tickClocks() {
  if (!G.clk || G.over || !G.clk.run) return;
  ['w', 'b'].forEach(c => {
    const el = clockEls[c];
    if (!el) return;
    const left = msLeft(c);
    el.textContent = fmtClock(left);
    el.classList.toggle('low', left < 20000);
    el.classList.toggle('out', left <= 0);
  });
  if (msLeft(G.clk.run) <= 0 && typeof onFlagFall === 'function') onFlagFall(G.clk.run);
}
function renderStrips() {
  const bottom = G.flipped ? 'b' : 'w';
  const top = bottom === 'w' ? 'b' : 'w';
  stripFor(top, 'top');
  stripFor(bottom, 'bot');
}

/* ---------------- input ---------------- */
let drag = null;

function sqFromPoint(x, y) {
  const r = boardEl().getBoundingClientRect();
  const fx = Math.floor((x - r.left) / r.width * 8);
  const fy = Math.floor((y - r.top) / r.height * 8);
  if (fx < 0 || fx > 7 || fy < 0 || fy > 7) return -1;
  const slot = fy * 8 + fx;
  return G.flipped ? 63 - slot : slot;
}

function myTurn() {
  if (G.over || !atLive()) return false;
  const s = live();
  if (G.mode === 'local') return true;
  if (G.mode === 'puzzle') return s.turn === G.myColor && !!G.puzzle && !G.puzzle.done && !G.puzzle.busy;
  if (G.mode === 'ai') return s.turn === G.myColor && !G.aiThinking;
  if (G.mode === 'online') {
    if (G.spectating) return false;
    if (!G.online || G.online.status !== 'active') return false;
    return s.turn === G.myColor && !G.pushing;
  }
  return false;
}

function selectSquare(i) {
  const s = live();
  const p = s.board[i];
  if (!p || p[0] !== s.turn) { G.sel = -1; G.legal = []; return false; }
  if (G.mode !== 'local' && p[0] !== G.myColor) { G.sel = -1; G.legal = []; return false; }
  G.sel = i;
  G.legal = Chess.statusOf(s, G.keys).moves.filter(m => m.from === i);
  return true;
}

function onPointerDown(e) {
  if (!atLive()) { toast('You are reviewing an earlier move — press Live to continue'); return; }
  const i = sqFromPoint(e.clientX, e.clientY);
  if (i < 0) return;
  const s = live();
  if (G.sel >= 0 && G.legal.some(m => m.to === i)) { tryMove(G.sel, i); return; }
  if (!myTurn()) {
    if (s.board[i]) toast(G.mode === 'online' && G.spectating ? 'Spectating' : 'Not your turn');
    return;
  }
  if (selectSquare(i)) {
    paintSquares();
    const el = pcEls[i];
    if (el) {
      drag = { from: i, el, x0: e.clientX, y0: e.clientY, moved: false };
      try { boardEl().setPointerCapture(e.pointerId); } catch (err) {}
    }
  } else { paintSquares(); }
}

function onPointerMove(e) {
  if (!drag) return;
  const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
  drag.moved = true;
  drag.el.classList.add('drag');
  drag.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
}

function onPointerUp(e) {
  if (!drag) return;
  const d = drag; drag = null;
  d.el.classList.remove('drag');
  d.el.style.transform = '';
  try { boardEl().releasePointerCapture(e.pointerId); } catch (err) {}
  if (!d.moved) return;                      /* plain click: keep selection */
  const to = sqFromPoint(e.clientX, e.clientY);
  if (to < 0 || to === d.from) { place(d.el, d.from); return; }
  if (!G.legal.some(m => m.to === to)) { place(d.el, d.from); toast('Illegal move'); return; }
  tryMove(d.from, to);
}

function tryMove(from, to) {
  const opts = G.legal.filter(m => m.from === from && m.to === to);
  if (!opts.length) return;
  if (opts.length > 1 && opts[0].promo) { askPromotion(from, to, opts); return; }
  playerMove(opts[0]);
}
/* A move made by the person at this screen (puzzles check it first). */
function playerMove(m) {
  if (G.mode === 'puzzle' && typeof puzzlePlayerMove === 'function') puzzlePlayerMove(m);
  else commit(m);
}

function askPromotion(from, to, opts) {
  const host = $('#overlays');
  const wrap = document.createElement('div');
  wrap.className = 'promo';
  const inner = document.createElement('div');
  inner.className = 'inner';
  const colour = live().turn;
  ['Q','R','B','N'].forEach(t => {
    const b = document.createElement('button');
    b.innerHTML = Pieces.svgFor(colour + t, cfg.pieces);
    b.title = { Q:'Queen', R:'Rook', B:'Bishop', N:'Knight' }[t];
    b.onclick = () => {
      wrap.remove();
      const m = opts.find(o => o.promo === t);
      if (m) playerMove(m);
    };
    inner.appendChild(b);
  });
  wrap.appendChild(inner);
  wrap.addEventListener('pointerdown', ev => { if (ev.target === wrap) { wrap.remove(); paintSquares(); } });
  host.appendChild(wrap);
}
