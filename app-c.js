/* Part C: views, lobby, leaderboard, settings, wiring. */

const THEME_COLOURS = {
  walnut:['#f0dec4','#a3703f'], slate:['#e9edf2','#7b8da6'], emerald:['#eaf0e2','#5c8a63'],
  ocean:['#dfeaf2','#4f7fa3'], rose:['#f6e6ea','#a9607a'], midnight:['#9aa6c4','#3a4566'],
  coral:['#f7e3d3','#c1705a'], mono:['#dcdcdc','#6e6e6e'],
  forest:['#e4e7d3','#44603f'], sunset:['#fbe3c7','#b2564b'], ice:['#eef6fb','#6d94b5'],
  plum:['#efe4f2','#6b4a7d'], sand:['#f6ecd8','#b79a6b'], carbon:['#8f949c','#32363d'],
  parchment:['#ece0c6','#8a6a44'], castle:['#cfc9bd','#6f6a63'], heraldry:['#f3e2b8','#8c2f33'],
  royal:['#e9dfc0','#2f4a7a'], moss:['#d9d9c0','#5a6b4a'], iron:['#9aa0a6','#3a3f45']
};

function applyTheme() {
  document.documentElement.dataset.theme = cfg.theme;
  document.documentElement.dataset.skin = cfg.skin || 'keep';
  applyCustomBg();
}

/* The page's own colours, built from one colour the player picks. The board
   keeps its own palette — this is everything around it. */
function applyCustomBg() {
  const s = document.documentElement.style;
  ['--bg','--bg2','--panel','--panel2','--line','--line2','--txt','--txt2','--txt3']
    .forEach(k => s.removeProperty(k));
  if ((cfg.skin || 'midnight') !== 'custom') { delete document.documentElement.dataset.bglight; return; }
  const hex = /^#[0-9a-f]{6}$/i.test(cfg.bg || '') ? cfg.bg : '#101722';
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const dark = lum < 0.52;
  const towards = dark ? 255 : 0;
  const step = amt => 'rgb(' + [r, g, b].map(ch => Math.round(ch + (towards - ch) * amt)).join(',') + ')';
  s.setProperty('--bg', hex);
  s.setProperty('--bg2', step(0.04));
  s.setProperty('--panel', step(0.07));
  s.setProperty('--panel2', step(0.12));
  s.setProperty('--line', step(0.2));
  s.setProperty('--line2', step(0.3));
  s.setProperty('--txt', dark ? '#f3f6fb' : '#141922');
  s.setProperty('--txt2', dark ? 'rgba(243,246,251,.7)' : 'rgba(20,25,34,.7)');
  s.setProperty('--txt3', dark ? 'rgba(243,246,251,.46)' : 'rgba(20,25,34,.52)');
  /* gold trim needs to darken on a pale page or it disappears */
  if (dark) delete document.documentElement.dataset.bglight;
  else document.documentElement.dataset.bglight = '1';
}

let currentView = 'home';
function showView(name) {
  currentView = name;
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + name));
  $$('.nav button').forEach(b => b.classList.toggle('on', b.dataset.view === name));
  if (name === 'home') { renderHome(); demoStart(); if (typeof renderPuzzleBanner === 'function') renderPuzzleBanner(); } else { demoStop(); clearModes(); }
  if (name === 'ranks') loadRanks();
  if (name === 'settings') renderSettings();
  window.scrollTo({ top: 0, behavior: 'instant' in document.body.style ? 'instant' : 'auto' });
}


/* ---------------- the board that plays itself on the home screen ----------------
   Legal's Mate (Paris, 1750), a thirteen-ply miniature that ends in checkmate. */
const DEMO = {
  moves: [[52,36],[12,28],[62,45],[1,18],[61,34],[11,19],[57,42],[2,38],
          [45,28],[38,59],[34,13],[4,12],[42,27]],
  hist: null, i: 0, timer: null, els: {}, built: false, style: null, sans: []
};

function demoBuild() {
  const b = $('#demoboard');
  if (!b) return false;
  b.innerHTML = '';
  for (let i = 0; i < 64; i++) {
    const f = i % 8, r = (i - f) / 8;
    const d = document.createElement('div');
    d.className = 'dsq ' + ((f + r) % 2 === 0 ? 'l' : 'd');
    b.appendChild(d);
  }
  DEMO.built = true;
  return true;
}
function demoPlace(el, i) {
  el.style.left = (i % 8) * 12.5 + '%';
  el.style.top = Math.floor(i / 8) * 12.5 + '%';
}
function demoRender(state, move) {
  const host = $('#demopieces');
  if (!host) return;
  const board = state.board;
  if (move && DEMO.els[move.from]) {
    const el = DEMO.els[move.from];
    if (DEMO.els[move.to] && DEMO.els[move.to] !== el) DEMO.els[move.to].remove();
    delete DEMO.els[move.from];
    DEMO.els[move.to] = el;
    demoPlace(el, move.to);
  }
  for (let i = 0; i < 64; i++) {
    const want = board[i], el = DEMO.els[i];
    if (want && !el) {
      const e = document.createElement('div');
      e.className = 'dpc';
      e.dataset.p = want;
      e.innerHTML = Pieces.svgFor(want, cfg.pieces);
      demoPlace(e, i);
      host.appendChild(e);
      DEMO.els[i] = e;
    } else if (!want && el) { el.remove(); delete DEMO.els[i]; }
    else if (want && el && el.dataset.p !== want) {
      el.dataset.p = want;
      el.innerHTML = Pieces.svgFor(want, cfg.pieces);
    }
  }
}
function demoFlash(i, big) {
  const host = $('#demopieces');
  if (!host || !cfg.splash) return;
  const el = document.createElement('div');
  el.className = 'dsplash' + (big ? ' big' : '');
  demoPlace(el, i);
  host.appendChild(el);
  setTimeout(() => el.remove(), 1250);
}
function demoReset() {
  const host = $('#demopieces');
  if (host) host.innerHTML = '';
  DEMO.els = {};
  DEMO.hist = [Chess.newGame()];
  DEMO.i = 0;
  DEMO.sans = [];
  DEMO.style = cfg.pieces;
  demoRender(DEMO.hist[0], null);
  const cap = $('#demomove');
  if (cap) cap.textContent = '';
}
function demoTick() {
  if (!DEMO.hist) { demoReset(); return; }
  if (DEMO.i >= DEMO.moves.length) { demoReset(); return; }   /* a beat, then round again */
  const s = DEMO.hist[DEMO.hist.length - 1];
  const pair = DEMO.moves[DEMO.i];
  const m = Chess.moveFor(s, pair[0], pair[1]);
  if (!m) { demoReset(); return; }
  const san = Chess.san(s, m);
  const ns = Chess.makeMove(s, m);
  DEMO.hist.push(ns);
  DEMO.sans.push(san);
  DEMO.i++;
  demoRender(ns, m);
  const last = DEMO.i === DEMO.moves.length;
  if (m.cap || last) setTimeout(() => demoFlash(m.to, last), 180);
  const cap = $('#demomove');
  if (cap) cap.textContent = Math.ceil(DEMO.i / 2) + (DEMO.i % 2 ? '. ' : '... ') + san;
}
function demoStart() {
  if (DEMO.timer) return;
  if (!DEMO.built && !demoBuild()) return;
  if (!DEMO.hist || DEMO.style !== cfg.pieces) demoReset();
  let still = false;
  try {
    still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {}
  if (still) { while (DEMO.i < DEMO.moves.length) demoTick(); return; }
  DEMO.timer = setInterval(demoTick, 1150);
}
function demoStop() { if (DEMO.timer) { clearInterval(DEMO.timer); DEMO.timer = null; } }

/* After a reload, step back into the game that was running. */
function tryResumeLive() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('gambit.live') || 'null'); } catch (e) {}
  if (!saved || !saved.code) return;
  const fresh = Date.now() - (saved.at || 0) < 6 * 3600 * 1000;
  if (!fresh || saved.status === 'finished') { try { localStorage.removeItem('gambit.live'); } catch (e) {} return; }
  if (G.mode === 'online' && G.online) return;         /* a #code link already took us somewhere */
  toast('Picking your game back up\u2026');
  joinByCode(saved.code);
}

/* A link like .../#AB12 joins that game as soon as the connection is ready. */
function tryHashJoin() {
  let h = '';
  try { h = (location.hash || '').replace('#', '').trim().toUpperCase(); } catch (e) {}
  if (!/^[A-Z0-9]{4}$/.test(h)) return;
  if (cloudState !== 'on') return;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  joinByCode(h);
}

/* ---------------- home ---------------- */
function renderHome() {
  const box = $('#mystats');
  box.innerHTML = '';
  const pill = (value, label, gold) => {
    const d = document.createElement('div');
    d.className = 'statpill' + (gold ? ' gold' : '');
    const b = document.createElement('b'); b.textContent = value;
    const i = document.createElement('i'); i.textContent = label;
    d.appendChild(b); d.appendChild(i);
    return d;
  };
  if (cloudState === 'connecting') {
    const p = document.createElement('div');
    p.className = 'statnote'; p.textContent = 'Connecting\u2026';
    box.appendChild(p);
  } else if (cloudState !== 'on') {
    const p = document.createElement('div');
    p.className = 'statnote';
    p.textContent = offlineText('Sign in to Claude for a rating and online games. Playing on this screen, '
      + 'and against the computer, needs no account at all.', 'Online play could not connect, so ratings are paused. Playing on this screen, ' + 'and against the computer, still works.');
    box.appendChild(p);
  } else {
    const r = myStats || { rating:1200, wins:0, losses:0, draws:0, games:0 };
    box.appendChild(pill(String(r.rating || 1200), 'rating', true));
    box.appendChild(pill(String(r.games || 0), 'games'));
    box.appendChild(pill((r.wins||0) + '\u2009/\u2009' + (r.losses||0) + '\u2009/\u2009' + (r.draws||0), 'w / l / d'));
    if (!r.games) {
      const p = document.createElement('div');
      p.className = 'statnote';
      p.textContent = 'Everyone starts at 1200. Win an online game to climb.';
      box.appendChild(p);
    }
    if (typeof accountsOn === 'function' && accountsOn()) {
      const acct = signedIn();
      const p = document.createElement('div');
      p.className = 'statnote';
      if (acct) {
        p.textContent = 'Signed in as ' + acct.name + '. Your rating follows you to any device you sign in on.';
      } else {
        p.textContent = 'Playing as a guest, so this record lives in this browser only. '
          + 'Sign in at the top to keep it and join the global rankings.';
        const b = document.createElement('button');
        b.className = 'btn sm'; b.style.marginTop = '8px';
        b.textContent = 'Sign in with Google';
        b.onclick = doSignIn;
        p.appendChild(document.createElement('br'));
        p.appendChild(b);
      }
      box.appendChild(p);
    }
    if (CANWRITE === false) {
      const p = document.createElement('div');
      p.className = 'statnote';
      p.textContent = 'You have view-only access to this page, so online games are read-only for you.';
      box.appendChild(p);
    }
  }
  const meta = $('#createmeta');
  if (meta) {
    const tc = TIME_CONTROLS[cfg.tc] || TIME_CONTROLS.none;
    meta.textContent = 'Random colour \u00b7 ' + tc.label.toLowerCase()
      + '. You get a code to send.';
  }
  const last = recall('lastgame');
  const res = $('#resume');
  if (last && cloudState === 'on') {
    res.style.display = '';
    $('#resumecode').textContent = last;
  } else res.style.display = 'none';

  loadLobby();
}

function timeAgo(ms) {
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (s < 60) return s + 's ago';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  return Math.floor(s / 86400) + 'd ago';
}

async function loadLobby() {
  const box = $('#lobby');
  box.innerHTML = '';
  if (window.CLOUD_KIND === 'p2p') {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = 'Games are not listed publicly in this mode \u2014 your friend joins with the '
      + 'code or link you send them, while you keep this page open.';
    box.appendChild(e);
    return;
  }
  if (cloudState !== 'on') {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = cloudState === 'connecting' ? 'Connecting…' : offlineText('Open games appear here once you are signed in.', 'Online play could not connect. Reload the page to try again.');
    box.appendChild(e);
    return;
  }
  let snap;
  try {
    snap = await DB.collection('games').where('status', '==', 'waiting')
      .orderBy('createdAt', 'desc').limit(12).get();
  } catch (e) {
    const el = document.createElement('div');
    el.className = 'empty'; el.textContent = dbErr(e);
    box.appendChild(el); return;
  }
  const rows = snap.docs.map(d => d.data()).filter(g => g && g.code);
  await resolveNames(rows.map(r => r.host));
  if (!rows.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = 'No open games right now. Create one and share the code.';
    box.appendChild(e); return;
  }
  const t = document.createElement('table');
  t.className = 'list';
  const head = document.createElement('tr');
  ['Host', 'Code', 'Plays', 'Opened', ''].forEach(x => {
    const th = document.createElement('th'); th.textContent = x; head.appendChild(th);
  });
  t.appendChild(head);
  rows.forEach(g => {
    const tr = document.createElement('tr');
    const mine = g.host === MYID;
    const c1 = document.createElement('td');
    c1.textContent = mine ? 'You' : (nameCache[g.host] || 'Player');
    const c2 = document.createElement('td');
    c2.style.cssText = 'font-family:ui-monospace,Menlo,monospace;letter-spacing:.12em;font-weight:700';
    c2.textContent = g.code;
    const c3 = document.createElement('td');
    c3.className = 'wl';
    c3.textContent = g.hostColour === 'w' ? 'White' : 'Black';
    const c4 = document.createElement('td');
    c4.className = 'wl';
    c4.textContent = timeAgo(g.createdAt || Date.now());
    const c5 = document.createElement('td');
    c5.style.textAlign = 'right';
    const b = document.createElement('button');
    b.className = 'btn sm ' + (mine ? 'ghost' : 'primary');
    b.textContent = mine ? 'Open' : 'Join';
    b.onclick = () => joinByCode(g.code);
    c5.appendChild(b);
    [c1, c2, c3, c4, c5].forEach(c => tr.appendChild(c));
    if (mine) tr.className = 'me-row';
    t.appendChild(tr);
  });
  box.appendChild(t);
}

/* ---------------- leaderboard ---------------- */
async function loadRanks() {
  const box = $('#ranktable');
  const accountBoard = !!(window.Accounts && window.Accounts.boardAvailable);
  const localNote = window.CLOUD_KIND === 'p2p' && !accountBoard;
  box.innerHTML = '';
  if (cloudState !== 'on') {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = cloudState === 'connecting' ? 'Connecting…' : offlineText('Sign in to Claude to see the rankings.', 'Rankings appear once online play connects. Reload the page to try again.');
    box.appendChild(e); return;
  }
  const load = document.createElement('div');
  load.className = 'empty'; load.textContent = 'Loading rankings…';
  box.appendChild(load);
  let snap;
  try {
    snap = await DB.collection('players').orderBy('rating', 'desc').limit(25).get();
  } catch (e) {
    box.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'empty'; el.textContent = dbErr(e);
    box.appendChild(el); return;
  }
  const rows = snap.docs.map(d => d.data()).filter(r => r && r.id);
  await resolveNames(rows.map(r => r.id));
  box.innerHTML = '';
  if (accountBoard) {
    const n = document.createElement('div');
    n.className = 'hint';
    n.style.cssText = 'margin:0 0 14px;padding:10px 12px;border-radius:10px;' +
      'background:#16211a;border:1px solid #2a4435;color:#bfe0cb';
    n.textContent = signedIn()
      ? 'The worldwide board: every signed-in player, ranked together. Your place here follows you to any device.'
      : 'The worldwide board: every signed-in player, ranked together. Sign in (top right) to get your own place on it.';
    box.appendChild(n);
  }
  if (localNote) {
    const n = document.createElement('div');
    n.className = 'hint';
    n.style.cssText = 'margin:0 0 14px;padding:10px 12px;border-radius:10px;' +
      'background:#1a2030;border:1px solid #2c3a55;color:#c3d0e8';
    n.textContent = 'You and the people you have played, as recorded by this browser. '
      + 'There is no central server keeping scores, so this is your own record rather than a world ranking.';
    box.appendChild(n);
  }
  if (!rows.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = 'No rated games yet. Finish an online game and it lands here.';
    box.appendChild(e); return;
  }
  const t = document.createElement('table');
  t.className = 'list';
  const head = document.createElement('tr');
  ['#', 'Player', 'Rating', 'Games', 'W / L / D', 'Win rate'].forEach((x, k) => {
    const th = document.createElement('th');
    th.textContent = x;
    if (k > 1) th.style.textAlign = 'right';
    head.appendChild(th);
  });
  t.appendChild(head);
  rows.forEach((r, i) => {
    const tr = document.createElement('tr');
    if (r.id === MYID) tr.className = 'me-row';
    const c0 = document.createElement('td');
    c0.className = 'rank' + (i === 0 ? ' r1' : i === 1 ? ' r2' : i === 2 ? ' r3' : '');
    c0.textContent = String(i + 1);
    const c1 = document.createElement('td');
    c1.textContent = r.id === MYID ? 'You' : (r.name || nameCache[r.id] || 'Player');
    c1.style.fontWeight = '600';
    const c2 = document.createElement('td');
    c2.className = 'rt'; c2.style.textAlign = 'right';
    c2.textContent = String(r.rating != null ? r.rating : 1200);
    const c3 = document.createElement('td');
    c3.className = 'wl'; c3.style.textAlign = 'right';
    c3.textContent = String(r.games || 0);
    const c4 = document.createElement('td');
    c4.className = 'wl'; c4.style.textAlign = 'right';
    c4.textContent = (r.wins||0) + ' / ' + (r.losses||0) + ' / ' + (r.draws||0);
    const c5 = document.createElement('td');
    c5.className = 'wl'; c5.style.textAlign = 'right';
    const played = (r.wins||0) + (r.losses||0) + (r.draws||0);
    c5.textContent = played ? Math.round(((r.wins||0) + (r.draws||0) * 0.5) / played * 100) + '%' : '—';
    [c0, c1, c2, c3, c4, c5].forEach(c => tr.appendChild(c));
    t.appendChild(tr);
  });
  box.appendChild(t);
}

/* ---------------- settings ---------------- */
function renderSettings() {
  const sb = $('#skinopts');
  if (sb) {
    sb.innerHTML = '';
    SKINS.forEach(sk => {
      const b = document.createElement('button');
      b.className = 'opt' + ((cfg.skin || 'keep') === sk.id ? ' on' : '');
      const sw = document.createElement('span');
      sw.className = 'swatch';
      let cols = SKIN_SWATCH[sk.id] || ['#101722', '#2a3550'];
      if (sk.id === 'custom' && /^#[0-9a-f]{6}$/i.test(cfg.bg || '')) cols = [cfg.bg, cfg.bg];
      [cols[0], cols[1], cols[1], cols[0]].forEach(col => {
        const d = document.createElement('span'); d.style.background = col; sw.appendChild(d);
      });
      const n = document.createElement('span'); n.textContent = sk.name;
      b.appendChild(sw); b.appendChild(n);
      b.onclick = () => { cfg.skin = sk.id; saveCfg(); applyTheme(); renderSettings(); blip('ui'); };
      sb.appendChild(b);
    });
    if ((cfg.skin || 'midnight') === 'custom') {
      const row = document.createElement('div');
      row.className = 'row';
      row.style.cssText = 'grid-column:1/-1;margin-top:4px';
      const lab = document.createElement('span');
      lab.className = 'muted tiny';
      lab.textContent = 'Background colour:';
      const inp = document.createElement('input');
      inp.type = 'color';
      inp.className = 'colorpick';
      inp.value = /^#[0-9a-f]{6}$/i.test(cfg.bg || '') ? cfg.bg : '#101722';
      inp.oninput = () => { cfg.bg = inp.value; saveCfg(); applyCustomBg(); };
      const presets = ['#101722','#0f1a14','#1b1324','#241a12','#f4f1ea','#dfe7f0'];
      row.appendChild(lab); row.appendChild(inp);
      presets.forEach(p => {
        const d = document.createElement('button');
        d.className = 'bgdot';
        d.style.background = p;
        d.title = p;
        d.onclick = () => { cfg.bg = p; saveCfg(); applyCustomBg(); renderSettings(); };
        row.appendChild(d);
      });
      sb.appendChild(row);
    }
  }
  const tb = $('#themeopts');
  tb.innerHTML = '';
  let group = null;
  THEMES.forEach(th => {
    const g = th.g || 'Everyday';
    if (g !== group) {
      group = g;
      const h = document.createElement('div');
      h.className = 'optgroup';
      h.textContent = g;
      tb.appendChild(h);
    }
    const b = document.createElement('button');
    b.className = 'opt' + (cfg.theme === th.id ? ' on' : '');
    const sw = document.createElement('span');
    sw.className = 'swatch';
    const cols = THEME_COLOURS[th.id];
    [cols[0], cols[1], cols[1], cols[0]].forEach(c => {
      const d = document.createElement('span');
      d.style.background = c; sw.appendChild(d);
    });
    const n = document.createElement('span'); n.textContent = th.name;
    b.appendChild(sw); b.appendChild(n);
    b.onclick = () => {
      cfg.theme = th.id;
      if (th.g === 'Medieval' && (cfg.skin || 'midnight') === 'midnight') {
        cfg.skin = (th.id === 'parchment' || th.id === 'heraldry' || th.id === 'sand') ? 'parchment' : 'keep';
        toast('Matched the site to your board \u2014 change it under Site look');
      }
      saveCfg(); applyTheme(); renderSettings(); blip('ui');
    };
    tb.appendChild(b);
  });

  const pb = $('#pieceopts');
  pb.innerHTML = '';
  Pieces.STYLES.forEach(st => {
    const b = document.createElement('button');
    b.className = 'opt' + (cfg.pieces === st.id ? ' on' : '');
    const pv = document.createElement('span');
    pv.className = 'pvbox';
    pv.innerHTML = Pieces.svgFor('wN', st.id) + Pieces.svgFor('bQ', st.id);
    const n = document.createElement('span'); n.textContent = st.name;
    b.appendChild(pv); b.appendChild(n);
    b.onclick = () => {
      cfg.pieces = st.id; saveCfg(); renderSettings();
      buildBoard(); render(null, true); DEMO.style = null; blip('ui');
    };
    pb.appendChild(b);
  });

  const tg = $('#toggles');
  tg.innerHTML = '';
  [['sound','Sound effects'],['coords','Board coordinates'],['dots','Show legal moves'],
   ['anim','Animate pieces'],['splash','Gold splash on strong moves']]
    .forEach(([key, label]) => {
      const row = document.createElement('div');
      row.className = 'toggle';
      const l = document.createElement('span'); l.textContent = label;
      const s = document.createElement('button');
      s.className = 'sw' + (cfg[key] ? ' on' : '');
      s.setAttribute('aria-label', label);
      s.onclick = () => {
        cfg[key] = !cfg[key]; saveCfg(); renderSettings();
        if (key === 'coords') { buildBoard(); render(null, true); }
        if (key === 'dots') paintSquares();
        blip('ui');
      };
      row.appendChild(l); row.appendChild(s);
      tg.appendChild(row);
    });

  const lv = $('#ailevel');
  lv.innerHTML = '';
  const chosen = currentBot();
  Bots.list.forEach(b => {
    const o = document.createElement('option');
    o.value = b.id;
    o.textContent = b.name + ' (' + b.elo + ') — ' + b.tag;
    if (chosen && chosen.id === b.id) o.selected = true;
    lv.appendChild(o);
  });
  lv.onchange = () => { cfg.bot = lv.value; saveCfg(); renderStrips(); renderBotGrid(); };
}

/* The row of bot cards shown under "Play the computer". */
function renderBotGrid() {
  const g = $('#botgrid');
  if (!g || !window.Bots) return;
  const chosen = currentBot();
  const wins = Bots.beaten();
  g.innerHTML = '';
  Bots.list.forEach(b => {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'botcard' + (chosen && chosen.id === b.id ? ' on' : '');
    c.setAttribute('aria-pressed', chosen && chosen.id === b.id ? 'true' : 'false');
    const face = document.createElement('span'); face.className = 'botpic'; face.innerHTML = Bots.avatarSvg(b, 52);
    const nm = document.createElement('strong'); nm.textContent = b.name;
    const elo = document.createElement('span'); elo.className = 'botelo'; elo.textContent = b.elo;
    const tag = document.createElement('span'); tag.className = 'bottag'; tag.textContent = b.tag;
    c.appendChild(face); c.appendChild(nm); c.appendChild(elo); c.appendChild(tag);
    if (wins[b.id]) {
      const w = document.createElement('span'); w.className = 'botwon';
      w.textContent = '✓ Beaten' + (wins[b.id] > 1 ? ' ×' + wins[b.id] : '');
      c.appendChild(w);
    }
    c.onclick = () => { blip('ui'); cfg.bot = b.id; saveCfg(); renderBotGrid(); renderSettings(); };
    g.appendChild(c);
  });
}

/* ---------------- wiring ---------------- */
/* Shows which mode is chosen while the side picker is open, so the colour
   buttons clearly belong to something. */
function selectMode(which) {
  $$('.mode').forEach(m => {
    m.classList.toggle('on', m.id === 'm-' + which);
    if (m.parentElement) m.parentElement.classList.add('picking');
  });
  $('#onlinepick').style.display = which === 'online' ? 'flex' : 'none';
  $('#aipick').style.display = which === 'ai' ? 'flex' : 'none';
  $('#localpick').style.display = which === 'local' ? 'flex' : 'none';
  if (which) {
    renderTimeControls();
    const row = $('#' + which + 'pick');
    try { row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
  }
}
/* One clock choice, shared by online, computer and two-player games. */
function renderTimeControls() {
  $$('.tcpick').forEach(box => {
    box.innerHTML = '';
    const lab = document.createElement('span');
    lab.className = 'muted tiny';
    lab.textContent = 'Clock:';
    box.appendChild(lab);
    Object.keys(TIME_CONTROLS).forEach(k => {
      const b = document.createElement('button');
      b.className = 'btn sm' + (cfg.tc === k ? ' primary' : '');
      b.textContent = TIME_CONTROLS[k].label;
      b.onclick = () => { cfg.tc = k; saveCfg(); renderTimeControls(); renderHome(); blip('ui'); };
      box.appendChild(b);
    });
  });
}

function clearModes() {
  $$('.mode').forEach(m => {
    m.classList.remove('on');
    if (m.parentElement) m.parentElement.classList.remove('picking');
  });
  $('#onlinepick').style.display = 'none';
  $('#aipick').style.display = 'none';
  $('#localpick').style.display = 'none';
}

function wire() {
  $$('.nav button').forEach(b => b.onclick = () => { blip('ui'); showView(b.dataset.view); });
  $('#brand').onclick = () => showView('home');
  $('#herostart').onclick = () => { blip('ui'); selectMode('online'); renderTimeControls(); };
  $('#herorank').onclick = () => { blip('ui'); showView('ranks'); };

  $('#m-online').onclick = () => { blip('ui'); selectMode('online'); renderTimeControls(); };
  $$('#onlinepick [data-colour]').forEach(b =>
    b.onclick = () => { clearModes(); createOnlineGame(b.dataset.colour); });
  $('#m-ai').onclick = () => { blip('ui'); renderBotGrid(); selectMode('ai'); };
  $$('#aipick [data-colour]').forEach(b =>
    b.onclick = () => { clearModes(); startAI(b.dataset.colour); });
  $('#m-local').onclick = () => { blip('ui'); selectMode('local'); };
  $('#localstart').onclick = () => { clearModes(); startLocal(); };

  $('#createbtn').onclick = () => { blip('ui'); clearModes(); createOnlineGame('random'); };
  $('#createopts').onclick = () => { blip('ui'); selectMode('online'); renderTimeControls(); };
  $('#joinbtn').onclick = () => joinByCode($('#joininput').value);
  $('#joininput').addEventListener('keydown', e => { if (e.key === 'Enter') joinByCode(e.target.value); });
  $('#joininput').addEventListener('input', e => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  });
  $('#refreshlobby').onclick = () => { blip('ui'); loadLobby(); };
  $('#resumebtn').onclick = () => { const c = recall('lastgame'); if (c) joinByCode(c); };

  const bd = boardEl();
  bd.addEventListener('pointerdown', onPointerDown);
  bd.addEventListener('pointermove', onPointerMove);
  bd.addEventListener('pointerup', onPointerUp);
  bd.addEventListener('pointercancel', onPointerUp);
  bd.addEventListener('contextmenu', e => e.preventDefault());

  $('#btnflip').onclick = () => { G.flipped = !G.flipped; buildBoard(); render(null, true); blip('ui'); };
  $('#btnundo').onclick = undoMove;
  $('#btnresign').onclick = resign;
  $('#btndraw').onclick = offerDraw;
  $('#drawyes').onclick = () => answerDraw(true);
  $('#drawno').onclick = () => answerDraw(false);
  $('#rematchjoin').onclick = () => { if (G.online && G.online.rematch) joinByCode(G.online.rematch); };
  $('#btnlive').onclick = () => { G.view = -1; buildBoard(); render(null, true); };
  $('#btnhome').onclick = () => { leaveGame(); showView('home'); };
  $('#btnnew').onclick = () => { closeOverlays(); startSame(); };

  $('#copycode').onclick = () => copyText(G.online ? G.online.code : '', 'Code copied');
  $('#copylink').onclick = () => {
    const code = G.online && G.online.code;
    const base = location.origin + location.pathname;
    copyText(code ? base + '#' + code : location.href,
             code ? 'Invite link copied' : 'Page link copied');
  };
  $('#copypgn').onclick = () => copyText(pgn(), 'Game notation copied');

  $$('.tabs button').forEach(b => b.onclick = () => {
    panelTab = b.dataset.tab;
    $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    $('#tab-moves').style.display = panelTab === 'moves' ? '' : 'none';
    $('#tab-game').style.display = panelTab === 'game' ? '' : 'none';
  });

  document.addEventListener('keydown', e => {
    if (e.target && /input|select|textarea/i.test(e.target.tagName)) return;
    if (currentView !== 'game') return;
    if (e.key === 'ArrowLeft') {
      const n = G.view < 0 ? G.hist.length - 1 : G.view;
      if (n > 0) { G.view = n - 1; buildBoard(); render(null, true); }
    } else if (e.key === 'ArrowRight') {
      if (G.view >= 0 && G.view < G.hist.length - 1) {
        G.view = G.view + 1 === G.hist.length - 1 ? -1 : G.view + 1;
        buildBoard(); render(null, true);
      }
    } else if (e.key === 'Home') { G.view = 0; buildBoard(); render(null, true); }
    else if (e.key === 'End')   { G.view = -1; buildBoard(); render(null, true); }
    else if (e.key === 'f')     { G.flipped = !G.flipped; buildBoard(); render(null, true); }
    else if (e.key === 'u')     { undoMove(); }
    else if (e.key === 'Escape'){ G.sel = -1; G.legal = []; paintSquares(); }
  });

  window.addEventListener('beforeunload', () => { if (unsubGame) unsubGame(); if (unsubMe) unsubMe(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) demoStop();
    else { stopTurnAlert(); if (currentView === 'home') demoStart(); }
  });
  window.addEventListener('focus', stopTurnAlert);
  setInterval(tickClocks, 200);
}

function copyText(txt, msg) {
  if (!txt) return;
  try {
    navigator.clipboard.writeText(txt).then(() => toast(msg), () => toast('Copy was blocked — select it by hand'));
  } catch (e) { toast('Copy was blocked — select it by hand'); }
}

/* ---------------- start ---------------- */
function init() {
  applyTheme();
  buildBoard();
  wire();
  renderWhoami();
  render(null, true);
  showView('home');
  initCloud();
  setInterval(() => { if (currentView === 'home') loadLobby(); }, 30000);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
