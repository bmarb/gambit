/* Peer-to-peer online play — no account, no server, nothing to configure.
 *
 * The two browsers talk directly over WebRTC. Trystero introduces them to
 * each other over the Nostr relay network; after that the game data never
 * touches anyone else's machine.
 *
 * It presents the same small surface the app expects from a shared store, so
 * the rest of the code doesn't know the difference:
 *   games/<CODE>   one live document, mirrored to whoever is in the room
 *   players/<ID>   kept in this browser; rating updates are posted to the
 *                  opponent so both sides stay in step
 */
'use strict';

(function () {
  const APP_ID = 'gambit-chess-v1';
  const ROOM_PREFIX = 'gambit-';
  const STORE_KEY = 'gambit.p2p.store';
  const SYNC_WAIT = 2500;        /* creating: how long to listen before deciding a code is unused */
  const JOIN_WAIT = 12000;       /* joining: how long to wait for the host's browser to answer */

  window.CLOUD_KIND = 'p2p';

  /* ---------- this browser's own little store ---------- */
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) { return {}; }
  }
  function writeStore(o) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (e) {}
  }
  function storeGet(path) { const s = readStore(); return s[path] ? JSON.parse(JSON.stringify(s[path])) : null; }
  function storeSet(path, data) { const s = readStore(); s[path] = JSON.parse(JSON.stringify(data)); writeStore(s); }
  function storeList(prefix) {
    const s = readStore(), out = [];
    Object.keys(s).forEach(k => { if (k.indexOf(prefix) === 0) out.push({ id: k.slice(prefix.length), data: s[k] }); });
    return out;
  }

  /* ---------- who am I ---------- */
  function myId() {
    let id = null;
    try { id = localStorage.getItem('gambit.p2p.id'); } catch (e) {}
    if (!id) {
      id = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      try { localStorage.setItem('gambit.p2p.id', id); } catch (e) {}
    }
    return id;
  }

  /* ---------- the transport ---------- */
  /* Swappable so the whole layer can be exercised without real WebRTC. */
  async function openRoom(code) {
    if (typeof window.__P2P_TRANSPORT === 'function') return window.__P2P_TRANSPORT(code);
    /* Pinned on purpose: an unpinned import silently picked up 0.27, whose
       handlers are methods (assigning to them throws), and online play broke.
       Bump this deliberately and re-test two browsers when you do. */
    const mod = await import('https://esm.run/trystero@0.27.0');
    const room = mod.joinRoom({ appId: APP_ID }, ROOM_PREFIX + code);
    const act = room.makeAction('gx');
    return {
      send: (obj, to) => act.send(obj, to),
      onMessage: cb => { act.onMessage(cb); },
      onPeerJoin: cb => { room.onPeerJoin(cb); },
      onPeerLeave: cb => { room.onPeerLeave(cb); },
      leave: () => { try { room.leave(); } catch (e) {} }
    };
  }

  /* ---------- rooms ---------- */
  const rooms = {};          /* code -> room record */
  let activeCode = null;
  const playerWatchers = {}; /* id -> Set of callbacks */

  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  /* Keep the running game on disk so a reload can step straight back into it,
     even before the other browser has answered. */
  const LIVE_KEY = 'gambit.p2p.live';
  function saveLive(rec) {
    if (!rec || !rec.state) return;
    try {
      if (rec.state.status === 'finished') { localStorage.removeItem(LIVE_KEY); return; }
      localStorage.setItem(LIVE_KEY, JSON.stringify({
        code: rec.code, state: rec.state, clock: rec.clock, at: Date.now()
      }));
    } catch (e) {}
  }
  function loadLive(code) {
    try {
      const s = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null');
      if (!s || s.code !== code) return null;
      if (Date.now() - (s.at || 0) > 6 * 3600 * 1000) return null;
      return s;
    } catch (e) { return null; }
  }

  async function ensureRoom(code) {
    if (rooms[code]) { activeCode = code; return rooms[code]; }
    const rec = {
      code: code, state: null, hasState: false, clock: 0,
      listeners: new Set(), peers: new Set(), waiters: [], transport: null
    };
    const saved = loadLive(code);
    if (saved) {                     /* back after a reload: show it at once */
      rec.state = saved.state;
      rec.clock = saved.clock || 0;
      rec.hasState = true;
    }
    rooms[code] = rec;
    activeCode = code;

    rec.transport = await openRoom(code);

    rec.transport.onMessage((msg, peerId) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'game') {
        const v = msg.clock || 0;
        if (!rec.hasState || v >= rec.clock) {
          rec.clock = v;
          rec.state = clone(msg.doc);
          rec.hasState = true;
          saveLive(rec);
          flushWaiters(rec);
          notify(rec);
        }
      } else if (msg.type === 'name' && msg.id) {
        storeSet('names/' + msg.id, { name: String(msg.name || 'Player').slice(0, 24) });
        if (typeof window.onP2PNames === 'function') window.onP2PNames();
      } else if (msg.type === 'stats' && msg.id && msg.id !== me.id && msg.data) {
        /* the opponent's own record, so ratings are worked out from real numbers */
        const d = msg.data;
        storeSet('players/' + msg.id, {
          id: msg.id, rating: Number(d.rating) || 1200, games: Number(d.games) || 0,
          wins: Number(d.wins) || 0, losses: Number(d.losses) || 0, draws: Number(d.draws) || 0
        });
      } else if (msg.type === 'player' && msg.id === me.id && msg.data) {
        /* The opponent worked out the result. Apply only what changed in this
           game to my own record, so a stale copy on their side can never
           overwrite my history. */
        const own = storeGet('players/' + me.id) || { id: me.id, rating: 1200, games: 0, wins: 0, losses: 0, draws: 0 };
        const was = msg.prev || own, now = msg.data;
        const step = k => Math.max(0, Math.min(1, (Number(now[k]) || 0) - (Number(was[k]) || 0)));
        const dw = step('wins'), dl = step('losses'), dd = step('draws');
        if (dw + dl + dd !== 1) return;                     /* not a single finished game */
        const dr = Math.max(-50, Math.min(50, (Number(now.rating) || 0) - (Number(was.rating) || 0)));
        const next = {
          id: me.id, rating: Math.max(100, (own.rating || 1200) + dr),
          games: (own.games || 0) + 1, wins: (own.wins || 0) + dw,
          losses: (own.losses || 0) + dl, draws: (own.draws || 0) + dd, updatedAt: Date.now()
        };
        storeSet('players/' + me.id, next);
        if (me.signedIn && window.Accounts) window.Accounts.saveProfile(next);
        notifyPlayer(me.id);
      }
    });

    rec.transport.onPeerJoin(peerId => {
      rec.peers.add(peerId);
      rec.transport.send({ type: 'name', id: me.id, name: me.name }, peerId);
      const mine = storeGet('players/' + me.id);
      if (mine) rec.transport.send({ type: 'stats', id: me.id, data: mine }, peerId);
      if (rec.hasState) rec.transport.send({ type: 'game', doc: rec.state, clock: rec.clock }, peerId);
      flushWaiters(rec);
    });
    rec.transport.onPeerLeave(peerId => {
      rec.peers.delete(peerId);
      if (typeof window.onP2PPeerLeft === 'function') window.onP2PPeerLeft();
    });
    return rec;
  }

  function flushWaiters(rec) {
    if (!rec.hasState) return;
    rec.waiters.splice(0).forEach(fn => fn());
  }
  function notify(rec) {
    const snap = gameSnap(rec);
    rec.listeners.forEach(cb => { try { cb(snap); } catch (e) {} });
  }
  function gameSnap(rec) {
    return {
      id: rec.code,
      exists: !!rec.state,
      data: () => clone(rec.state) || undefined,
      metadata: { fromCache: false, hasPendingWrites: false }
    };
  }
  function broadcast(rec) {
    try { rec.transport.send({ type: 'game', doc: rec.state, clock: rec.clock }); } catch (e) {}
  }
  /* Listen for an existing game on this code. If nobody else is in the room
     shortly after we arrive, the code is unused and we stop waiting — so
     creating a game stays quick, while joining one gets the longer window. */
  function waitForState(rec, creating) {
    if (rec.hasState) return Promise.resolve();
    return new Promise(resolve => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(quick); clearTimeout(slow);
        resolve();
      };
      rec.waiters.push(finish);
      /* Finding the other browser over the relays and opening a WebRTC link
         takes about a second on a good connection and several on a slow one,
         so only a creator (checking the code is free) may give up early. */
      const quick = creating ? setTimeout(() => { if (!rec.peers.size) finish(); }, 700) : null;
      const slow = setTimeout(finish, creating ? SYNC_WAIT : JOIN_WAIT);
    });
  }

  /* ---------- the document handles ---------- */
  const creating = new Set();    /* codes acquire() was called for: about to be created */
  function gameDoc(code) {
    return {
      id: code,
      path: 'games/' + code,
      async get() {
        const rec = await ensureRoom(code);
        await waitForState(rec, creating.delete(code));
        return gameSnap(rec);
      },
      async set(data) {
        const rec = await ensureRoom(code);
        rec.state = clone(data);
        rec.hasState = true;
        rec.clock = rec.clock + 1;
        saveLive(rec); broadcast(rec); notify(rec);
      },
      async update(data) {
        const rec = await ensureRoom(code);
        if (!rec.state) { const e = new Error('no such game'); e.code = 'invalid_argument'; throw e; }
        rec.state = Object.assign({}, rec.state, clone(data));
        rec.clock = rec.clock + 1;
        saveLive(rec); broadcast(rec); notify(rec);
      },
      async delete() {
        const rec = await ensureRoom(code);
        rec.state = null; rec.hasState = false; notify(rec);
      },
      acquire: async () => { creating.add(code); return { acquired: true }; },
      onSnapshot(next, onErr) {
        let live = true;
        ensureRoom(code).then(rec => {
          if (!live) return;
          rec.listeners.add(next);
          if (rec.state) next(gameSnap(rec));
        }).catch(e => { if (onErr) onErr({ code: 'unavailable', message: String(e && e.message || e) }); });
        return () => {
          live = false;
          const rec = rooms[code];
          if (rec) rec.listeners.delete(next);
        };
      },
      collection() { throw new Error('not supported'); }
    };
  }

  function playerSnap(id) {
    const d = storeGet('players/' + id);
    return { id: id, exists: !!d, data: () => d || undefined,
             metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function notifyPlayer(id) {
    (playerWatchers[id] || new Set()).forEach(cb => { try { cb(playerSnap(id)); } catch (e) {} });
  }
  function playerDoc(id) {
    return {
      id: id,
      path: 'players/' + id,
      async get() { return playerSnap(id); },
      async set(data) {
        const prev = storeGet('players/' + id);
        storeSet('players/' + id, data);
        notifyPlayer(id);
        if (id === me.id && me.signedIn && window.Accounts) {
          window.Accounts.saveProfile(data);                 /* follows you between devices */
        }
        /* the opponent's record lives with them, so post it over the link */
        if (id !== me.id && activeCode && rooms[activeCode]) {
          try { rooms[activeCode].transport.send({ type: 'player', id: id, data: clone(data), prev: clone(prev) }); } catch (e) {}
        }
      },
      async update(data) {
        const cur = storeGet('players/' + id) || {};
        return this.set(Object.assign(cur, data));
      },
      async delete() { const s = readStore(); delete s['players/' + id]; writeStore(s); notifyPlayer(id); },
      acquire: async () => ({ acquired: true }),
      onSnapshot(next) {
        if (!playerWatchers[id]) playerWatchers[id] = new Set();
        playerWatchers[id].add(next);
        next(playerSnap(id));
        return () => playerWatchers[id].delete(next);
      },
      collection() { throw new Error('not supported'); }
    };
  }

  function emptyQuery() {
    const q = {
      where: () => q, orderBy: () => q, limit: () => q,
      async get() { return { docs: [], size: 0, empty: true, docChanges: () => [],
                             metadata: { fromCache: false, hasPendingWrites: false } }; },
      onSnapshot(next) { next({ docs: [], size: 0, empty: true, docChanges: () => [],
                                metadata: { fromCache: false, hasPendingWrites: false } }); return () => {}; },
      doc: id => playerDoc(id)
    };
    return q;
  }

  function playersQuery(order, lim) {
    const q = {
      where: () => q,
      orderBy: (f, d) => playersQuery([f, d || 'asc'], lim),
      limit: n => playersQuery(order, n),
      doc: id => playerDoc(id),
      async get() {
        if (window.Accounts && window.Accounts.boardAvailable) {
          const global = await window.Accounts.leaderboard(lim || 25);
          if (global) {
            const docs = global.map(r => ({ id: r.id, exists: true, data: () => r,
              metadata: { fromCache: false, hasPendingWrites: false } }));
            return { docs: docs, size: docs.length, empty: !docs.length, docChanges: () => [],
                     metadata: { fromCache: false, hasPendingWrites: false } };
          }
        }
        let rows = storeList('players/').filter(r => r.data);
        if (order) {
          const [f, d] = order;
          rows.sort((a, b) => d === 'desc' ? (b.data[f] || 0) - (a.data[f] || 0)
                                           : (a.data[f] || 0) - (b.data[f] || 0));
        }
        if (lim) rows = rows.slice(0, lim);
        const docs = rows.map(r => ({ id: r.id, exists: true, data: () => clone(r.data),
                                      metadata: { fromCache: false, hasPendingWrites: false } }));
        return { docs: docs, size: docs.length, empty: !docs.length, docChanges: () => [],
                 metadata: { fromCache: false, hasPendingWrites: false } };
      },
      onSnapshot(next) { this.get().then(next); return () => {}; }
    };
    return q;
  }

  const db = {
    doc(path) {
      const parts = String(path).split('/');
      if (parts[0] === 'games') return gameDoc(parts[1]);
      if (parts[0] === 'players') return playerDoc(parts.slice(1).join('/'));
      return playerDoc(path.replace(/\//g, '_'));
    },
    collection(path) {
      if (path === 'players') return playersQuery(null, 0);
      return emptyQuery();          /* no lobby: there is no server to list games */
    }
  };

  /* ---------- identity ---------- */
  const me = { id: myId(), name: null, signedIn: false };
  window.__gambitMe = me;

  const user = {
    id: async () => me.id,
    me: async () => ({ name: me.name }),
    can: async () => true,
    profiles: async ids => {
      const out = {};
      (ids || []).forEach(id => {
        const n = storeGet('names/' + id);
        out[id] = { name: (n && n.name) || 'Opponent' };
      });
      return out;
    }
  };

  window.CloudProvider = async function () {
    /* A signed-in account takes over identity, so the rating follows the
       player between devices instead of living in one browser. */
    let acct = null;
    if (window.Accounts) {
      try { await window.Accounts.init(); acct = window.Accounts.current(); } catch (e) {}
    }
    if (acct) {
      me.id = acct.id;
      me.signedIn = true;
      let remote = await window.Accounts.loadProfile();      /* also picks up a saved nickname */
      if (!window.Accounts.nick) {
        /* first sign-in: reuse the nickname from this browser, or ask for one.
           The Google account name is never shown publicly. */
        let n = null;
        try { n = localStorage.getItem('gambit.name'); } catch (e) {}
        if (!n) n = await askName();
        window.Accounts.setNick(n);
        remote = await window.Accounts.loadProfile();
      }
      me.name = window.Accounts.nick;
      try { localStorage.setItem('gambit.name', me.name); } catch (e) {}
      if (remote) storeSet('players/' + me.id, remote);     /* bring the record local */
    } else {
      try { me.name = localStorage.getItem('gambit.name'); } catch (e) {}
      if (!me.name) {
        me.name = await askName();
        try { localStorage.setItem('gambit.name', me.name); } catch (e) {}
      }
    }
    storeSet('names/' + me.id, { name: me.name });
    const mine = storeGet('players/' + me.id);
    if (!mine) storeSet('players/' + me.id, { id: me.id, rating: 1200, wins: 0, losses: 0, draws: 0, games: 0 });
    return { db: db, user: user };
  };

  /* ---------- asking for a display name ---------- */
  function askName() {
    return new Promise(resolve => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;inset:0;z-index:999;display:grid;place-items:center;' +
        'background:rgba(8,11,16,.78);backdrop-filter:blur(4px)';
      const box = document.createElement('div');
      box.style.cssText = 'background:#161b23;border:1px solid #323c4b;border-radius:16px;padding:26px;' +
        'width:min(380px,90vw);box-shadow:0 20px 50px rgba(0,0,0,.5);' +
        'font-family:Inter,system-ui,sans-serif;color:#e8edf5';
      const h = document.createElement('h3');
      h.textContent = 'What should people call you?';
      h.style.cssText = 'margin:0 0 6px;font-size:19px;font-weight:650';
      const p = document.createElement('p');
      p.textContent = 'Shown to whoever you play. Kept in this browser only.';
      p.style.cssText = 'margin:0 0 14px;font-size:13px;color:#9aa6b8;line-height:1.5';
      const inp = document.createElement('input');
      inp.maxLength = 20;
      inp.placeholder = 'Your name';
      inp.style.cssText = 'width:100%;padding:11px 13px;border-radius:10px;background:#1b2129;' +
        'border:1px solid #323c4b;color:#e8edf5;font-size:15px;outline:none;margin-bottom:12px';
      const go = document.createElement('button');
      go.textContent = 'Start playing';
      go.style.cssText = 'width:100%;padding:11px;border:none;border-radius:11px;cursor:pointer;' +
        'background:linear-gradient(145deg,#7ea2ff,#5a79d8);color:#0b1018;font-weight:650;font-size:15px';
      const done = () => { wrap.remove(); resolve((inp.value || '').trim().slice(0, 20) || 'Player'); };
      go.onclick = done;
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
      box.appendChild(h); box.appendChild(p); box.appendChild(inp); box.appendChild(go);
      wrap.appendChild(box);
      document.body.appendChild(wrap);
      setTimeout(() => inp.focus(), 50);
    });
  }
})();
