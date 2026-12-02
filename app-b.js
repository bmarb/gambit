/* Part B: move flow, computer opponent, online play, ratings, views. */

/* ---------------- judging a move ---------------- */
/* Compares the position before the move with what it is worth once both
   sides have played out their captures. A move only counts as strong if it
   still shows a gain after the opponent's best recapture — so trading
   evenly, or grabbing a defended pawn, earns nothing. */
function moveQuality(before, after, over) {
  try {
    if (over && over.reason === 'checkmate') return 2;
    const was = Chess.evaluate(before);        /* mover's point of view */
    const now = -Chess.qeval(after);           /* same point of view, after recaptures */
    const gain = now - was;
    if (gain >= 280) return 2;
    if (gain >= 90) return 1;
  } catch (e) {}
  return 0;
}

/* ---------------- committing a move ---------------- */
function commit(m) {
  const s = live();
  const sanStr = Chess.san(s, m);
  const ns = Chess.makeMove(s, m);
  G.hist.push(ns);
  G.moves.push({ f: m.from, t: m.to, p: m.promo || null });
  G.sans.push(sanStr);
  G.keys.push(Chess.positionKey(ns));
  G.sel = -1; G.legal = []; G.view = -1;

  if (G.clk && G.tc && G.mode !== 'online') G.clk = clockAfterMove(G.clk, G.tc, s.turn);
  const st = Chess.statusOf(ns, G.keys);
  if (st.over) { G.over = { result: st.result, reason: st.reason }; G.clk = clockStop(G.clk); }
  blip(st.over ? 'end' : m.cap || m.epCap ? 'capture' : st.check ? 'check' : 'move');
  render(m);
  const quality = moveQuality(s, ns, G.over);
  if (quality) { splashWhenLanded(m.to, quality); if (quality >= 2 && !st.over) blip('great'); }
  scrollMoves();

  if (G.mode === 'online') { pushMove(); if (st.over) showGameOver(); }
  else if (st.over && G.mode !== 'puzzle') showGameOver();
  else if (G.mode === 'ai' && ns.turn !== G.myColor) scheduleAI();
  if (G.mode === 'ai' && !st.over) botReact(s, m, st);
  if (G.scenario && typeof checkScenario === 'function') checkScenario(s, m, ns, st);
}

function scheduleAI() {
  G.aiThinking = true;
  renderPanel();
  const bot = currentBot();
  const t0 = Date.now();
  /* weaker bots answer quickly; give stronger ones a moment so it reads as thinking */
  const minWait = bot ? 250 + bot.play.depth * 150 : 220;
  setTimeout(() => {
    if (G.mode !== 'ai' || G.over) { G.aiThinking = false; return; }
    const s = live();
    let m = null;
    try {
      if (bot && bot.book && !(G.startOpts && G.startOpts.fen)) {
        const uci = Bots.bookMove(G.moves.map(x => Chess.sqName(x.f) + Chess.sqName(x.t)));
        if (uci) m = Chess.legalMoves(s).find(x => Chess.sqName(x.from) + Chess.sqName(x.to) === uci) || null;
      }
      if (!m) m = bot ? Chess.botMove(s, bot.play) : Chess.bestMove(s, cfg.aiDepth);
    } catch (e) { m = null; }
    const rest = Math.max(0, minWait - (Date.now() - t0));
    setTimeout(() => {
      if (G.mode !== 'ai' || G.over) { G.aiThinking = false; return; }
      G.aiThinking = false;
      if (m) commit(m);
      else renderPanel();
    }, rest);
  }, 60);
}

/* ---------------- bot chat ---------------- */
let botSayTimer = null;
function botSay(kind, force) {
  const bot = currentBot();
  const el = $('#botsay');
  if (!bot || !el || G.mode !== 'ai') return;
  const text = Bots.line(bot, kind);
  if (!text) return;
  if (!force && el.classList.contains('show') && Date.now() - (el._at || 0) < 1800) return;
  el.innerHTML = '';
  const av = document.createElement('span'); av.className = 'avatar botav'; av.innerHTML = Bots.avatarSvg(bot, 22);
  const b = document.createElement('span'); b.className = 'saytext'; b.textContent = text;
  el.appendChild(av); el.appendChild(b);
  el._at = Date.now();
  el.classList.add('show');
  clearTimeout(botSayTimer);
  botSayTimer = setTimeout(() => el.classList.remove('show'), 4200 + text.length * 30);
}
function botQuiet() {
  const el = $('#botsay');
  clearTimeout(botSayTimer);
  if (el) el.classList.remove('show');
}
/* Decides whether the bot has something to say about the move just played. */
function botReact(before, m, st) {
  const botMoved = before.turn !== G.myColor;
  const took = !!(m.cap || m.epCap);
  if (st.check) { botSay(botMoved ? 'check' : 'checked'); return; }
  if (took && Math.random() < 0.7) { botSay(botMoved ? 'take' : 'lose'); return; }
  if (botMoved && Math.random() < 0.12) botSay('idle');
}

function undoMove() {
  if (G.mode === 'online') { toast('Moves cannot be taken back in an online game'); return; }
  if (G.mode === 'puzzle') return;
  const startPlies = (G.startOpts && G.startOpts.moves) ? G.startOpts.moves.length : 0;
  if (G.moves.length <= startPlies) return;
  if (G.over && G.over.reason === 'time') { toast('Out of time — start a new game'); return; }
  const back = (G.mode === 'ai' && G.hist.length > 2 && live().turn === G.myColor) ? 2 : 1;
  for (let k = 0; k < back && G.moves.length; k++) {
    G.hist.pop(); G.moves.pop(); G.sans.pop(); G.keys.pop();
  }
  G.over = null; G.sel = -1; G.legal = []; G.view = -1;
  /* the clocks keep the time already used; whoever is to move now is on the clock */
  if (G.clk) { const c = clockStop(G.clk); c.since = Date.now(); c.run = live().turn; G.clk = c; }
  closeOverlays();
  blip('ui');
  buildBoard(); render(null, true);
}

/* ---------------- game over ---------------- */
function closeOverlays() { $('#overlays').innerHTML = ''; }

function resultLine() {
  if (!G.over) return '';
  if (G.over.result === 'draw') return 'Draw';
  const w = G.over.result === 'w' ? 'White' : 'Black';
  if (G.mode === 'online' || G.mode === 'ai') {
    const mine = G.over.result === G.myColor;
    const bot = G.mode === 'ai' ? currentBot() : null;
    return (mine ? 'You won' : (bot ? bot.short + ' won' : G.mode === 'ai' ? 'The computer won' : 'You lost')) + ' — ' + w + ' wins';
  }
  return w + ' wins';
}

function showGameOver() {
  const hold = splashUntil - Date.now();
  if (hold > 0) {                       /* let the gold finish first */
    setTimeout(() => { if (G.over) showGameOver(); }, hold);
    return;
  }
  closeOverlays();
  if (G.mode === 'ai' && G.over && !G.botEndSaid) {
    G.botEndSaid = true;
    const bot = currentBot();
    if (G.over.result === 'draw') botSay('draw', true);
    else if (G.over.result === G.myColor) { botSay('loss', true); if (bot && Bots.byId(bot.id) && !G.startOpts) Bots.markBeaten(bot.id); }
    else botSay('win', true);
  }
  const wrap = document.createElement('div');
  wrap.className = 'gameover';
  const inner = document.createElement('div');
  inner.className = 'inner';
  const h = document.createElement('h3'); h.textContent = resultLine(); inner.appendChild(h);
  const p = document.createElement('p');
  p.textContent = 'by ' + (G.over ? G.over.reason : '');
  inner.appendChild(p);
  const verdict = (G.scenario && typeof scenarioVerdict === 'function') ? scenarioVerdict() : null;
  if (verdict) {
    const v = document.createElement('p'); v.className = 'elodelta'; v.textContent = verdict;
    v.style.color = verdict.charAt(0) === '\u2713' ? 'var(--good)' : 'var(--bad)';
    inner.appendChild(v);
  }

  if (G.mode === 'online' && G.online && G.online.rated && MYID) {
    const d = G.online.white === MYID ? G.online.deltaW : G.online.deltaB;
    if (typeof d === 'number') {
      const e = document.createElement('p');
      e.className = 'elodelta';
      e.style.color = d > 0 ? 'var(--good)' : d < 0 ? 'var(--bad)' : 'var(--txt2)';
      e.textContent = (d > 0 ? '+' : '') + d + ' rating';
      inner.appendChild(e);
    }
  }
  const row = document.createElement('div');
  row.className = 'row';
  row.style.justifyContent = 'center';
  if (G.mode === 'online') {
    const r = document.createElement('button');
    r.className = 'btn primary'; r.textContent = 'Offer rematch';
    r.onclick = offerRematch; row.appendChild(r);
  } else {
    const r = document.createElement('button');
    r.className = 'btn primary'; r.textContent = 'Play again';
    r.onclick = () => { closeOverlays(); startSame(); };
    row.appendChild(r);
  }
  const b = document.createElement('button');
  b.className = 'btn ghost'; b.textContent = 'Review the game';
  b.onclick = closeOverlays; row.appendChild(b);
  const hm = document.createElement('button');
  hm.className = 'btn ghost'; hm.textContent = 'Home';
  hm.onclick = () => { closeOverlays(); leaveGame(); showView('home'); };
  row.appendChild(hm);
  inner.appendChild(row);
  wrap.appendChild(inner);
  $('#overlays').appendChild(wrap);
}

/* ---------------- side panel ---------------- */
let panelTab = 'moves';

function renderPanel() {
  /* status */
  const st = G.over ? null : Chess.statusOf(live(), G.keys);
  const sEl = $('#statusline');
  sEl.innerHTML = '';
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.textContent = G.mode === 'online' ? (G.spectating ? 'Spectating' : 'Online') :
                      G.mode === 'ai' ? 'Computer' : 'Two players';
  sEl.appendChild(badge);
  const txt = document.createElement('span');
  if (G.over) txt.textContent = resultLine() + ' (' + G.over.reason + ')';
  else if (G.mode === 'online' && G.online && G.online.status === 'waiting') txt.textContent = 'Waiting for an opponent…';
  else if (G.aiThinking) txt.textContent = ((currentBot() || {}).short || 'Computer') + ' is thinking…';
  else {
    const who = live().turn === 'w' ? 'White' : 'Black';
    const mine = (G.mode === 'local') ? false : live().turn === G.myColor;
    txt.textContent = (mine ? 'Your move' : who + ' to move') + (st && st.check ? ' — check!' : '');
  }
  sEl.appendChild(txt);

  /* invite code box */
  const inv = $('#invite');
  if (G.mode === 'online' && G.online && G.online.status === 'waiting') {
    inv.style.display = '';
    $('#invitecode').textContent = G.online.code;
  } else inv.style.display = 'none';

  /* draw offer */
  const dr = $('#drawoffer');
  if (G.mode === 'online' && G.online && G.online.drawFrom && G.online.drawFrom !== MYID && !G.over) {
    dr.style.display = ''; 
  } else dr.style.display = 'none';

  /* rematch invitation */
  const rm = $('#rematchbox');
  if (G.mode === 'online' && G.online && G.online.rematch && G.online.rematchBy !== MYID) {
    rm.style.display = '';
  } else rm.style.display = 'none';

  /* controls */
  $('#btnundo').style.display = (G.mode === 'online') ? 'none' : '';
  $('#btnresign').style.display = (G.mode === 'online' && !G.spectating && G.online &&
      G.online.status === 'active' && !G.over) ? '' : 'none';
  $('#btndraw').style.display = (G.mode === 'online' && !G.spectating && G.online &&
      G.online.status === 'active' && !G.over) ? '' : 'none';

  /* move list */
  const box = $('#movelist');
  box.innerHTML = '';
  if (!G.sans.length) {
    const e = document.createElement('div');
    e.className = 'empty'; e.textContent = 'No moves yet.';
    box.appendChild(e);
  } else {
    const tb = document.createElement('table');
    for (let i = 0; i < G.sans.length; i += 2) {
      const tr = document.createElement('tr');
      const n = document.createElement('td'); n.className = 'n';
      n.textContent = (i / 2 + 1) + '.'; tr.appendChild(n);
      for (let k = 0; k < 2; k++) {
        const idx = i + k;
        const td = document.createElement('td');
        if (idx < G.sans.length) {
          td.className = 'm';
          td.textContent = G.sans[idx];
          const target = idx + 1;
          if ((G.view < 0 ? G.hist.length - 1 : G.view) === target) td.classList.add('on');
          td.onclick = () => { G.view = target === G.hist.length - 1 ? -1 : target; buildBoard(); render(null, true); };
        }
        tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
    box.appendChild(tb);
  }
  $('#btnlive').style.display = atLive() ? 'none' : '';
  if (typeof renderPuzzlePanel === 'function') renderPuzzlePanel();
  if (G.scenario && typeof scenarioStatus === 'function') {
    const b = $('#statusline .badge'); if (b) b.textContent = 'Practice';
    const g = document.createElement('div'); g.className = 'hint'; g.style.margin = '8px 0 0';
    g.textContent = scenarioStatus(); $('#statusline').appendChild(g);
  }
}

function scrollMoves() {
  const m = $('#movelist');
  if (m) m.scrollTop = m.scrollHeight;
}

function pgn() {
  const tags = ['[Event "Gambit game"]', '[Site "Gambit"]',
    '[Date "' + new Date().toISOString().slice(0, 10).replace(/-/g, '.') + '"]',
    '[White "' + playerName('w').replace(/"/g, '') + '"]',
    '[Black "' + playerName('b').replace(/"/g, '') + '"]',
    '[Result "' + (!G.over ? '*' : G.over.result === 'draw' ? '1/2-1/2' : G.over.result === 'w' ? '1-0' : '0-1') + '"]'];
  let body = '';
  for (let i = 0; i < G.sans.length; i++) {
    if (i % 2 === 0) body += (i / 2 + 1) + '. ';
    body += G.sans[i] + ' ';
  }
  body += (!G.over ? '*' : G.over.result === 'draw' ? '1/2-1/2' : G.over.result === 'w' ? '1-0' : '0-1');
  return tags.join('\n') + '\n\n' + body.trim() + '\n';
}

/* ---------------- names and ratings ---------------- */
const nameCache = {}, ratingCache = {};

function playerName(colour) {
  if (G.mode === 'local') return colour === 'w' ? 'White' : 'Black';
  if (G.mode === 'puzzle') return colour === G.myColor ? 'You' : 'Puzzle';
  if (G.mode === 'ai') {
    const bot = currentBot();
    return colour === G.myColor ? 'You' : (bot ? bot.name : 'Computer');
  }
  const id = G.online ? (colour === 'w' ? G.online.white : G.online.black) : null;
  if (!id) return 'Waiting…';
  if (id === MYID) return 'You';
  return nameCache[id] || 'Opponent';
}
function playerRating(colour) {
  if (G.mode === 'ai') {
    const bot = currentBot();
    return bot && colour !== G.myColor ? bot.elo : null;
  }
  if (G.mode !== 'online' || !G.online) return null;
  const id = colour === 'w' ? G.online.white : G.online.black;
  if (!id) return null;
  const r = ratingCache[id];
  return typeof r === 'number' ? r : null;
}

async function resolveNames(ids) {
  if (!USER) return;
  const need = ids.filter(i => i && i !== MYID && !(i in nameCache));
  if (!need.length) return;
  try {
    const ps = await USER.profiles(need);
    need.forEach(i => { nameCache[i] = (ps && ps[i] && ps[i].name) || 'Player'; });
    renderStrips();
  } catch (e) { need.forEach(i => { nameCache[i] = 'Player'; }); }
}
async function fetchRatings(ids) {
  if (!DB) return;
  for (const id of ids) {
    if (!id || typeof ratingCache[id] === 'number') continue;
    try {
      const snap = await DB.doc('players/' + id).get();
      ratingCache[id] = snap.exists ? (snap.data().rating || 1200) : 1200;
    } catch (e) { ratingCache[id] = 1200; }
  }
  renderStrips();
}

/* ---------------- cloud wiring ---------------- */
let DB = null, USER = null, MYID = null, CANWRITE = null;
let unsubGame = null, unsubMe = null, cloudState = 'connecting';
let myStats = null, ratingLock = false;

/* The same app runs inside Claude and as a standalone site. Messages about
   online play being unavailable should only mention Claude inside Claude. */
const STANDALONE = typeof window !== 'undefined' && typeof window.CloudProvider === 'function';
function offlineText(inClaude, onSite) { return STANDALONE ? onSite : inClaude; }

async function initCloud() {
  const timer = setTimeout(() => { if (cloudState === 'connecting') { cloudState = 'offline'; renderHome(); renderWhoami(); } }, 10000);
  try {
    if (typeof window !== 'undefined' && typeof window.CloudProvider === 'function') {
      /* standalone build (e.g. Firebase): supplies the same db/user surface */
      const c = await window.CloudProvider();
      if (c) { DB = c.db || null; USER = c.user || null; }
    } else if (typeof claude !== 'undefined' && claude && typeof claude.use === 'function') {
      DB = await claude.use('db');
      USER = await claude.use('user');
    }
  } catch (e) { /* leave null */ }
  if (USER) {
    try { MYID = await USER.id(); } catch (e) { MYID = null; }
    try { CANWRITE = await USER.can('data.write'); } catch (e) { CANWRITE = null; }
  }
  clearTimeout(timer);
  cloudState = (DB && MYID) ? 'on' : 'off';
  renderWhoami();
  renderHome();
  if (cloudState === 'on') {
    watchMyStats();
    if (typeof tryHashJoin === 'function') tryHashJoin();
    if (typeof tryResumeLive === 'function') tryResumeLive();
  }
}

function watchMyStats() {
  if (unsubMe) { unsubMe(); unsubMe = null; }
  try {
    unsubMe = DB.doc('players/' + MYID).onSnapshot(snap => {
      myStats = snap.exists ? snap.data() : null;
      if (myStats && typeof myStats.rating === 'number') ratingCache[MYID] = myStats.rating;
      renderWhoami(); renderHome(); renderStrips();
    }, () => {});
  } catch (e) {}
}

function accountsOn() { return !!(window.Accounts && window.Accounts.available); }
function signedIn() { return accountsOn() ? window.Accounts.current() : null; }

async function doSignIn() {
  if (!accountsOn()) { toast('Accounts are not switched on for this site yet'); return; }
  try {
    await window.Accounts.signIn();
    toast('Signed in \u2014 reloading');
    setTimeout(() => location.reload(), 500);
  } catch (e) {
    toast('Sign-in did not complete');
  }
}
async function doSignOut() {
  try { await window.Accounts.signOut(); } catch (e) {}
  toast('Signed out \u2014 reloading');
  setTimeout(() => location.reload(), 500);
}

/* The signed-in bar: who you are, your rating, and a way out. */
function renderAccountBar(el) {
  const acct = signedIn();
  if (!acct) {
    const b = document.createElement('button');
    b.className = 'btn sm';
    b.textContent = 'Sign in';
    b.onclick = doSignIn;
    el.appendChild(b);
    return;
  }
  const av = document.createElement('span');
  av.className = 'avatar';
  av.textContent = acct.name.trim().charAt(0).toUpperCase();
  const nm = document.createElement('span');
  nm.textContent = acct.name;
  const chip = document.createElement('span');
  chip.className = 'rating-chip';
  chip.textContent = (myStats && myStats.rating != null) ? String(myStats.rating) : '1200';
  const out = document.createElement('button');
  out.className = 'btn sm ghost';
  out.textContent = 'Sign out';
  out.onclick = doSignOut;
  el.appendChild(av); el.appendChild(nm); el.appendChild(chip); el.appendChild(out);
}

function renderWhoami() {
  const el = $('#whoami');
  el.innerHTML = '';
  if (cloudState === 'connecting') { el.textContent = 'connecting…'; return; }
  if (accountsOn()) { renderAccountBar(el); return; }
  if (cloudState !== 'on') {
    el.textContent = 'Offline — local play only';
    return;
  }
  const av = document.createElement('span');
  av.className = 'avatar';
  av.textContent = 'U';
  const nm = document.createElement('span');
  nm.textContent = 'Signed in';
  if (USER) {
    USER.me().then(m => {
      const n = (m && m.name) || '';
      if (n) { nm.textContent = n; av.textContent = n.trim().charAt(0).toUpperCase(); }
    }).catch(() => {});
  }
  const chip = document.createElement('span');
  chip.className = 'rating-chip';
  chip.textContent = (myStats && myStats.rating != null) ? String(myStats.rating) : '1200';
  el.appendChild(av); el.appendChild(nm); el.appendChild(chip);
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}

function dbErr(e) {
  const c = e && e.code;
  if (c === 'invalid_argument') return 'You have view-only access to this page, so you cannot play online games here.';
  if (c === 'quota_exceeded')   return 'The games store is full — older games need clearing out.';
  if (c === 'resource_exhausted') return 'Too many requests at once. Give it a second.';
  if (c === 'revoked')          return 'Your access to this page changed. Reload to continue.';
  return 'Could not reach the game server. Check your connection.';
}

async function createOnlineGame(choice) {
  if (cloudState !== 'on') { toast(offlineText('Online play needs you signed in to Claude', 'Online play could not connect. Check your connection and reload the page.')); return; }
  blip('ui');
  const colour = choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = newCode();
    const ref = DB.doc('games/' + code);
    try {
      const lease = await ref.acquire({ holder: MYID, ttlMs: 4000 });
      if (!lease.acquired) continue;
      const snap = await ref.get();
      if (snap.exists) continue;
      const tcKey = (cfg.tc && TIME_CONTROLS[cfg.tc]) ? cfg.tc : 'none';
      const tcDef = TIME_CONTROLS[tcKey];
      const doc = {
        code: code, host: MYID, hostColour: colour,
        tc: tcDef.base ? { base: tcDef.base, inc: tcDef.inc, key: tcKey } : null, clk: null,
        white: colour === 'w' ? MYID : null,
        black: colour === 'b' ? MYID : null,
        moves: [], status: 'waiting', result: null, reason: null,
        rated: true, deltaW: null, deltaB: null,
        drawFrom: null, rematch: null, rematchBy: null,
        createdAt: Date.now(), updatedAt: Date.now()
      };
      await ref.set(doc);
      enterOnline(code);
      return;
    } catch (e) { toast(dbErr(e)); return; }
  }
  toast('Could not create a game — try once more');
}

async function joinByCode(raw) {
  if (cloudState !== 'on') { toast(offlineText('Online play needs you signed in to Claude', 'Online play could not connect. Check your connection and reload the page.')); return; }
  const code = String(raw || '').trim().toUpperCase();
  if (code.length !== 4) { toast('Game codes are 4 characters'); return; }
  let snap;
  try { snap = await DB.doc('games/' + code).get(); }
  catch (e) { toast(dbErr(e)); return; }
  if (!snap.exists) { toast('No game found with code ' + code); return; }
  const g = snap.data();
  if (g.white === MYID || g.black === MYID) { enterOnline(code); return; }
  if (g.status === 'waiting') {
    const seat = g.white ? { black: MYID } : { white: MYID };
    if (g.tc && g.tc.base) seat.clk = startClock(g.tc);
    try {
      await DB.doc('games/' + code).update(Object.assign(seat, { status: 'active', updatedAt: Date.now() }));
    } catch (e) { toast(dbErr(e)); return; }
    blip('ui');
    enterOnline(code);
  } else {
    enterOnline(code);                 /* already full: watch as a spectator */
    toast('That game is full — you are watching');
  }
}

function enterOnline(code) {
  leaveGame();
  G.mode = 'online';
  resetGame();
  G.online = null;
  G.spectating = false;
  remember('lastgame', code);
  showView('game');
  buildBoard(); render(null, true);
  let loaded = false;
  const t = setTimeout(() => { if (!loaded) toast('Still reaching the game server…'); }, 10000);
  try {
    unsubGame = DB.doc('games/' + code).onSnapshot(snap => {
      if (!snap.exists) return;
      loaded = true; clearTimeout(t);
      applyServerGame(snap.data());
    }, e => { clearTimeout(t); toast(dbErr(e)); });
  } catch (e) { clearTimeout(t); toast(dbErr(e)); }
}

function applyServerGame(g) {
  const first = !G.online;
  G.online = g;
  G.myColor = g.white === MYID ? 'w' : g.black === MYID ? 'b' : 'w';
  G.spectating = !(g.white === MYID || g.black === MYID);
  if (first) {
    G.flipped = G.myColor === 'b';
    buildBoard();
  }
  const raw = Array.isArray(g.moves) ? g.moves : [];
  const serverCount = raw.length;
  if (serverCount !== G.moves.length) {
    const onePly = serverCount === G.moves.length + 1;
    const built = rebuildFrom(raw);
    const lastMove = onePly && built.hist.length > 1
      ? Chess.moveFor(built.hist[built.hist.length - 2], raw[serverCount - 1].f, raw[serverCount - 1].t, raw[serverCount - 1].p || undefined)
      : null;
    G.hist = built.hist; G.moves = built.moves; G.sans = built.sans; G.keys = built.keys;
    G.sel = -1; G.legal = []; G.view = -1;
    if (lastMove) blip(lastMove.cap || lastMove.epCap ? 'capture' : 'move');
    if (!lastMove) { buildBoard(); render(null, true); } else render(lastMove);
    if (lastMove) {
      const fin = g.status === 'finished' ? { result: g.result, reason: g.reason } : null;
      splashWhenLanded(lastMove.to,
        moveQuality(built.hist[built.hist.length - 2], built.hist[built.hist.length - 1], fin));
    }
    scrollMoves();
  }
  G.tc = g.tc || null;
  G.clk = g.clk || null;
  try {
    if (g.status === 'finished') localStorage.removeItem('gambit.live');
    else if (!G.spectating) localStorage.setItem('gambit.live',
      JSON.stringify({ code: g.code, status: g.status, at: Date.now() }));
  } catch (e) {}
  const wasOver = !!G.over;
  G.over = (g.status === 'finished') ? { result: g.result, reason: g.reason || 'unknown' } : null;
  if (!G.over && !G.spectating && g.status === 'active' && live().turn === G.myColor) startTurnAlert();
  else if (G.over) stopTurnAlert();
  if (G.over && !wasOver) { blip('end'); showGameOver(); }   /* holds for a decisive splash */
  if (!G.over) closeOverlaysIfResult();
  render(null, false);
  resolveNames([g.white, g.black]);
  fetchRatings([g.white, g.black]);
  maybeApplyRatings(g);
  if (G.over && g.rated && typeof g.deltaW === 'number') refreshGameOver();
}
function closeOverlaysIfResult() {
  const o = $('#overlays').querySelector('.gameover');
  if (o) o.remove();
}
function refreshGameOver() {
  if ($('#overlays').querySelector('.gameover')) showGameOver();
}

async function pushMove() {
  if (!DB || !G.online || G.spectating) return;
  G.pushing = true;
  renderPanel();
  const payload = {
    moves: G.moves.map(m => ({ f: m.f, t: m.t, p: m.p || null })),
    updatedAt: Date.now(),
    drawFrom: null
  };
  if (G.online.clk && G.online.tc) {
    const mover = G.myColor;
    payload.clk = G.over ? clockStop(clockAfterMove(G.online.clk, G.online.tc, mover))
                         : clockAfterMove(G.online.clk, G.online.tc, mover);
    G.clk = payload.clk;
  }
  if (G.over) { payload.status = 'finished'; payload.result = G.over.result; payload.reason = G.over.reason; }
  try {
    await DB.doc('games/' + G.online.code).update(payload);
  } catch (e) {
    toast(dbErr(e));
    const built = rebuildFrom(Array.isArray(G.online.moves) ? G.online.moves : []);
    G.hist = built.hist; G.moves = built.moves; G.sans = built.sans; G.keys = built.keys;
    G.over = null; buildBoard(); render(null, true);
  }
  G.pushing = false;
  renderPanel();
}

function resign() {
  if (!G.online || G.spectating) return;
  const el = $('#confirmbar');
  el.innerHTML = '';
  const t = document.createElement('span');
  t.textContent = 'Resign this game?';
  const yes = document.createElement('button');
  yes.className = 'btn sm danger'; yes.textContent = 'Resign';
  const no = document.createElement('button');
  no.className = 'btn sm ghost'; no.textContent = 'Keep playing';
  el.appendChild(t); el.appendChild(yes); el.appendChild(no);
  el.style.display = 'flex';
  no.onclick = () => { el.style.display = 'none'; };
  yes.onclick = async () => {
    el.style.display = 'none';
    try {
      await DB.doc('games/' + G.online.code).update({
        status: 'finished', result: G.myColor === 'w' ? 'b' : 'w',
        reason: 'resignation', updatedAt: Date.now()
      });
    } catch (e) { toast(dbErr(e)); }
  };
}
async function offerDraw() {
  if (!G.online || G.spectating) return;
  try {
    await DB.doc('games/' + G.online.code).update({ drawFrom: MYID, updatedAt: Date.now() });
    toast('Draw offered');
  } catch (e) { toast(dbErr(e)); }
}
async function answerDraw(accept) {
  if (!G.online) return;
  try {
    if (accept) await DB.doc('games/' + G.online.code).update({
      status: 'finished', result: 'draw', reason: 'agreement', drawFrom: null, updatedAt: Date.now() });
    else await DB.doc('games/' + G.online.code).update({ drawFrom: null, updatedAt: Date.now() });
  } catch (e) { toast(dbErr(e)); }
}
async function offerRematch() {
  if (!G.online) return;
  const mine = G.online.white === MYID ? 'w' : 'b';
  const colour = mine === 'w' ? 'b' : 'w';          /* swap colours */
  const opp = G.online.white === MYID ? G.online.black : G.online.white;
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = newCode();
    const ref = DB.doc('games/' + code);
    try {
      const lease = await ref.acquire({ holder: MYID, ttlMs: 4000 });
      if (!lease.acquired) continue;
      if ((await ref.get()).exists) continue;
      await ref.set({
        code: code, host: MYID, hostColour: colour,
        white: colour === 'w' ? MYID : null, black: colour === 'b' ? MYID : null,
        moves: [], status: 'waiting', result: null, reason: null,
        rated: true, deltaW: null, deltaB: null, drawFrom: null,
        rematch: null, rematchBy: null, invitedTo: opp || null,
        createdAt: Date.now(), updatedAt: Date.now()
      });
      try { await DB.doc('games/' + G.online.code).update({ rematch: code, rematchBy: MYID }); } catch (e) {}
      closeOverlays();
      enterOnline(code);
      return;
    } catch (e) { toast(dbErr(e)); return; }
  }
}

/* Elo. White's client is the single applier so a result is only counted once. */
function eloDelta(mine, theirs, score, k) {
  const exp = 1 / (1 + Math.pow(10, (theirs - mine) / 400));
  return Math.round(k * (score - exp));
}
function blankPlayer(id) { return { id: id, rating: 1200, wins: 0, losses: 0, draws: 0, games: 0 }; }

async function maybeApplyRatings(g) {
  if (!DB || !MYID) return;
  if (g.status !== 'finished' || g.rated !== true) return;
  if (typeof g.deltaW === 'number') return;         /* already counted */
  if (!g.white || !g.black || g.white === g.black) return;
  if (g.white !== MYID) return;
  if (ratingLock) return;
  ratingLock = true;
  try {
    const ws = await DB.doc('players/' + g.white).get();
    const bs = await DB.doc('players/' + g.black).get();
    const W = ws.exists ? Object.assign(blankPlayer(g.white), ws.data()) : blankPlayer(g.white);
    const B = bs.exists ? Object.assign(blankPlayer(g.black), bs.data()) : blankPlayer(g.black);
    const sw = g.result === 'w' ? 1 : g.result === 'b' ? 0 : 0.5;
    const kw = W.games < 15 ? 40 : 24, kb = B.games < 15 ? 40 : 24;
    const dW = eloDelta(W.rating, B.rating, sw, kw);
    const dB = eloDelta(B.rating, W.rating, 1 - sw, kb);
    await DB.doc('players/' + g.white).set({
      id: g.white, rating: Math.max(100, W.rating + dW), games: W.games + 1,
      wins: W.wins + (sw === 1 ? 1 : 0), losses: W.losses + (sw === 0 ? 1 : 0),
      draws: W.draws + (sw === 0.5 ? 1 : 0), updatedAt: Date.now()
    });
    await DB.doc('players/' + g.black).set({
      id: g.black, rating: Math.max(100, B.rating + dB), games: B.games + 1,
      wins: B.wins + (sw === 0 ? 1 : 0), losses: B.losses + (sw === 1 ? 1 : 0),
      draws: B.draws + (sw === 0.5 ? 1 : 0), updatedAt: Date.now()
    });
    await DB.doc('games/' + g.code).update({ deltaW: dW, deltaB: dB, updatedAt: Date.now() });
  } catch (e) { /* ratings are best effort */ }
  ratingLock = false;
}

window.onP2PPeerLeft = function () {
  if (G.mode === 'online' && !G.over && G.online && G.online.status === 'active') {
    toast('Your opponent has left the page \u2014 the game cannot continue');
  }
};
window.onP2PNames = function () { try { renderStrips(); } catch (e) {} };

/* A clock hitting zero ends the game. Either side may call it; the write is
   the same either way, so a double call is harmless. */
let flagClaimed = false;
function onFlagFall(colour) {
  if (G.over || flagClaimed) return;
  flagClaimed = true;
  const result = colour === 'w' ? 'b' : 'w';
  if (G.mode === 'online' && DB && G.online && !G.spectating) {
    DB.doc('games/' + G.online.code).update({
      status: 'finished', result: result, reason: 'time', clk: clockStop(G.clk), updatedAt: Date.now()
    }).catch(() => {});
  } else {
    G.over = { result: result, reason: 'time' };
    G.clk = clockStop(G.clk);
    blip('end'); render(null, false); showGameOver();
  }
  setTimeout(() => { flagClaimed = false; }, 4000);
}

function leaveGame() {
  if (unsubGame) { unsubGame(); unsubGame = null; }
  closeOverlays();
  botQuiet();
  G.puzzle = null; G.rush = null; G.botOverride = null; G.scenario = null; G.startOpts = null;
  G.online = null; G.spectating = false; G.pushing = false;
}

/* ---------------- local / computer games ---------------- */
/* Sets up the chosen clock for a computer or two-player game. White's
   clock starts at once, as in a real game. */
function startOfflineClock() {
  const tc = TIME_CONTROLS[cfg.tc];
  G.tc = tc && tc.base ? { base: tc.base, inc: tc.inc, key: cfg.tc } : null;
  G.clk = G.tc ? startClock(G.tc) : null;
  flagClaimed = false;
}
/* Optional starting point for a game: a FEN position and/or moves already
   played (from-to squares, e.g. "e2e4"). Used by practice scenarios,
   opening practice and the board editor. Returns false if it cannot be set up. */
function applyStart(opts) {
  if (!opts) return true;
  if (opts.fen) {
    const s0 = Chess.fromFen(opts.fen);
    if (!s0) return false;
    G.hist = [s0]; G.keys = [Chess.positionKey(s0)];
  }
  for (const uci of (opts.moves || [])) {
    const s = live();
    const m = Chess.legalMoves(s).find(x => Chess.sqName(x.from) + Chess.sqName(x.to) + (x.promo ? x.promo.toLowerCase() : '') === uci);
    if (!m) return false;
    const ns = Chess.makeMove(s, m);
    G.sans.push(Chess.san(s, m)); G.hist.push(ns);
    G.moves.push({ f: m.from, t: m.to, p: m.promo || null }); G.keys.push(Chess.positionKey(ns));
  }
  return true;
}
function startLocal(opts) {
  leaveGame();
  G.mode = 'local'; G.myColor = 'w'; G.flipped = false;
  resetGame();
  if (!applyStart(opts)) { toast('That position cannot be played'); return; }
  G.startOpts = opts || null;
  G.flipped = live().turn === 'b';
  startOfflineClock();
  showView('game'); buildBoard(); render(null, true);
}
function startAI(colour, opts) {
  leaveGame();
  G.mode = 'ai';
  G.myColor = colour === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colour;
  G.flipped = G.myColor === 'b';
  resetGame();
  if (!applyStart(opts)) { toast('That position cannot be played'); return; }
  G.startOpts = opts || null;
  G.botOverride = (opts && opts.bot) || null;
  G.scenario = (opts && opts.scenario) || null;
  G.botEndSaid = false; startOfflineClock();
  showView('game'); buildBoard(); render(null, true);
  botQuiet();
  setTimeout(() => { if (G.mode === 'ai' && G.moves.length <= 1 + ((G.startOpts && G.startOpts.moves) ? G.startOpts.moves.length : 0)) botSay('greet', true); }, 350);
  if (live().turn !== G.myColor) scheduleAI();
}
function startSame() {
  if (G.mode === 'ai') startAI(G.myColor, G.startOpts);
  else if (G.mode === 'puzzle') return;
  else if (G.mode === 'local') startLocal(G.startOpts);
  else showView('home');
}
