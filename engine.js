/* Chess rules engine — original implementation.
   Board is a 64-entry array. Index 0 = a8, 7 = h8, 56 = a1, 63 = h1.
   Pieces are 2-char strings: colour ('w'|'b') + type ('P','N','B','R','Q','K'). */
'use strict';
(function (global) {

  const FILES = 'abcdefgh';
  const KN = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
  const BD = [[1,1],[1,-1],[-1,1],[-1,-1]];
  const RD = [[1,0],[-1,0],[0,1],[0,-1]];
  const KD = BD.concat(RD);
  const VAL = { P:100, N:320, B:330, R:500, Q:900, K:0 };

  function sqName(i) { return FILES[i % 8] + (8 - ((i - (i % 8)) / 8)); }
  function other(c) { return c === 'w' ? 'b' : 'w'; }

  function initialBoard() {
    const b = new Array(64).fill(null);
    const back = ['R','N','B','Q','K','B','N','R'];
    for (let f = 0; f < 8; f++) {
      b[f] = 'b' + back[f];
      b[8 + f] = 'bP';
      b[48 + f] = 'wP';
      b[56 + f] = 'w' + back[f];
    }
    return b;
  }

  /* A position from FEN notation (used for puzzles). Returns null if the
     text isn't a usable position. Index 0 is a8, as everywhere else here. */
  function fromFen(fen) {
    const parts = String(fen || '').trim().split(/\s+/);
    if (parts.length < 2) return null;
    const rows = parts[0].split('/');
    if (rows.length !== 8) return null;
    const board = new Array(64).fill(null);
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (/[1-8]/.test(ch)) { f += Number(ch); continue; }
        if (!/[pnbrqkPNBRQK]/.test(ch) || f > 7) return null;
        board[r * 8 + f] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();
        f++;
      }
      if (f !== 8) return null;
    }
    const turn = parts[1] === 'b' ? 'b' : 'w';
    const c = parts[2] || '-';
    const ep = parts[3] && parts[3] !== '-'
      ? FILES.indexOf(parts[3][0]) + (8 - Number(parts[3][1])) * 8 : -1;
    return {
      board, turn,
      castle: { wk: c.includes('K'), wq: c.includes('Q'), bk: c.includes('k'), bq: c.includes('q') },
      ep: ep >= 0 && ep < 64 ? ep : -1,
      half: Number(parts[4]) || 0, full: Number(parts[5]) || 1
    };
  }

  function newGame() {
    return {
      board: initialBoard(), turn: 'w',
      castle: { wk:true, wq:true, bk:true, bq:true },
      ep: -1, half: 0, full: 1
    };
  }

  function cloneState(s) {
    return {
      board: s.board.slice(), turn: s.turn,
      castle: { wk:s.castle.wk, wq:s.castle.wq, bk:s.castle.bk, bq:s.castle.bq },
      ep: s.ep, half: s.half, full: s.full
    };
  }

  /* Is square `sq` attacked by any piece of colour `by`? */
  function attacked(b, sq, by) {
    const f = sq % 8, r = (sq - f) / 8;
    const pr = by === 'w' ? r + 1 : r - 1;          // where an attacking pawn would stand
    if (pr >= 0 && pr < 8) {
      if (f > 0 && b[pr * 8 + f - 1] === by + 'P') return true;
      if (f < 7 && b[pr * 8 + f + 1] === by + 'P') return true;
    }
    for (let k = 0; k < 8; k++) {
      const nf = f + KN[k][0], nr = r + KN[k][1];
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
      if (b[nr * 8 + nf] === by + 'N') return true;
    }
    for (let k = 0; k < 8; k++) {
      const nf = f + KD[k][0], nr = r + KD[k][1];
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
      if (b[nr * 8 + nf] === by + 'K') return true;
    }
    for (let k = 0; k < 4; k++) {
      let nf = f + BD[k][0], nr = r + BD[k][1];
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        const p = b[nr * 8 + nf];
        if (p) { if (p === by + 'B' || p === by + 'Q') return true; break; }
        nf += BD[k][0]; nr += BD[k][1];
      }
    }
    for (let k = 0; k < 4; k++) {
      let nf = f + RD[k][0], nr = r + RD[k][1];
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        const p = b[nr * 8 + nf];
        if (p) { if (p === by + 'R' || p === by + 'Q') return true; break; }
        nf += RD[k][0]; nr += RD[k][1];
      }
    }
    return false;
  }

  function kingSq(b, c) {
    const k = c + 'K';
    for (let i = 0; i < 64; i++) if (b[i] === k) return i;
    return -1;
  }

  function inCheck(s, c) {
    const k = kingSq(s.board, c);
    return k >= 0 && attacked(s.board, k, other(c));
  }

  function pushPawn(arr, from, to, b, promo) {
    if (promo) {
      arr.push({ from, to, cap: b[to] || null, promo: 'Q' });
      arr.push({ from, to, cap: b[to] || null, promo: 'R' });
      arr.push({ from, to, cap: b[to] || null, promo: 'B' });
      arr.push({ from, to, cap: b[to] || null, promo: 'N' });
    } else {
      arr.push({ from, to, cap: b[to] || null });
    }
  }

  /* All moves ignoring whether they leave the mover's king in check. */
  function genPseudo(s) {
    const b = s.board, c = s.turn, moves = [];
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p || p[0] !== c) continue;
      const f = i % 8, r = (i - f) / 8, t = p[1];

      if (t === 'P') {
        const dr = c === 'w' ? -1 : 1;
        const startR = c === 'w' ? 6 : 1;
        const promoR = c === 'w' ? 0 : 7;
        const nr = r + dr;
        if (nr >= 0 && nr < 8) {
          if (!b[nr * 8 + f]) {
            pushPawn(moves, i, nr * 8 + f, b, nr === promoR);
            const r2 = r + 2 * dr;
            if (r === startR && !b[r2 * 8 + f]) moves.push({ from: i, to: r2 * 8 + f, cap: null });
          }
          for (const df of [-1, 1]) {
            const nf = f + df;
            if (nf < 0 || nf > 7) continue;
            const to = nr * 8 + nf;
            if (b[to]) { if (b[to][0] !== c) pushPawn(moves, i, to, b, nr === promoR); }
            else if (to === s.ep) moves.push({ from: i, to, cap: other(c) + 'P', epCap: true });
          }
        }
      } else if (t === 'N') {
        for (let k = 0; k < 8; k++) {
          const nf = f + KN[k][0], nr = r + KN[k][1];
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          const to = nr * 8 + nf;
          if (!b[to] || b[to][0] !== c) moves.push({ from: i, to, cap: b[to] || null });
        }
      } else if (t === 'K') {
        for (let k = 0; k < 8; k++) {
          const nf = f + KD[k][0], nr = r + KD[k][1];
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          const to = nr * 8 + nf;
          if (!b[to] || b[to][0] !== c) moves.push({ from: i, to, cap: b[to] || null });
        }
        if (c === 'w' && i === 60) {
          if (s.castle.wk && !b[61] && !b[62] && b[63] === 'wR' &&
              !attacked(b, 60, 'b') && !attacked(b, 61, 'b') && !attacked(b, 62, 'b'))
            moves.push({ from: 60, to: 62, cap: null, castle: 'wk' });
          if (s.castle.wq && !b[59] && !b[58] && !b[57] && b[56] === 'wR' &&
              !attacked(b, 60, 'b') && !attacked(b, 59, 'b') && !attacked(b, 58, 'b'))
            moves.push({ from: 60, to: 58, cap: null, castle: 'wq' });
        }
        if (c === 'b' && i === 4) {
          if (s.castle.bk && !b[5] && !b[6] && b[7] === 'bR' &&
              !attacked(b, 4, 'w') && !attacked(b, 5, 'w') && !attacked(b, 6, 'w'))
            moves.push({ from: 4, to: 6, cap: null, castle: 'bk' });
          if (s.castle.bq && !b[3] && !b[2] && !b[1] && b[0] === 'bR' &&
              !attacked(b, 4, 'w') && !attacked(b, 3, 'w') && !attacked(b, 2, 'w'))
            moves.push({ from: 4, to: 2, cap: null, castle: 'bq' });
        }
      } else {
        const dirs = t === 'B' ? BD : t === 'R' ? RD : KD;
        for (let k = 0; k < dirs.length; k++) {
          let nf = f + dirs[k][0], nr = r + dirs[k][1];
          while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
            const to = nr * 8 + nf;
            if (!b[to]) moves.push({ from: i, to, cap: null });
            else { if (b[to][0] !== c) moves.push({ from: i, to, cap: b[to] }); break; }
            nf += dirs[k][0]; nr += dirs[k][1];
          }
        }
      }
    }
    return moves;
  }

  function makeMove(s, m) {
    const n = cloneState(s);
    const b = n.board;
    const p = s.board[m.from];
    b[m.from] = null;
    b[m.to] = m.promo ? p[0] + m.promo : p;
    if (m.epCap) b[m.to + (p[0] === 'w' ? 8 : -8)] = null;
    if (m.castle === 'wk') { b[63] = null; b[61] = 'wR'; }
    if (m.castle === 'wq') { b[56] = null; b[59] = 'wR'; }
    if (m.castle === 'bk') { b[7] = null; b[5] = 'bR'; }
    if (m.castle === 'bq') { b[0] = null; b[3] = 'bR'; }

    n.ep = (p[1] === 'P' && Math.abs(m.to - m.from) === 16) ? (m.from + m.to) / 2 : -1;

    if (p[1] === 'K') {
      if (p[0] === 'w') { n.castle.wk = false; n.castle.wq = false; }
      else { n.castle.bk = false; n.castle.bq = false; }
    }
    if (m.from === 63 || m.to === 63) n.castle.wk = false;
    if (m.from === 56 || m.to === 56) n.castle.wq = false;
    if (m.from === 7  || m.to === 7)  n.castle.bk = false;
    if (m.from === 0  || m.to === 0)  n.castle.bq = false;

    n.half = (m.cap || p[1] === 'P') ? 0 : s.half + 1;
    if (s.turn === 'b') n.full = s.full + 1;
    n.turn = other(s.turn);
    return n;
  }

  function legalMoves(s) {
    const out = [];
    const ps = genPseudo(s);
    for (let i = 0; i < ps.length; i++) {
      const n = makeMove(s, ps[i]);
      if (!inCheck(n, s.turn)) out.push(ps[i]);
    }
    return out;
  }

  function moveFor(s, from, to, promo) {
    const lm = legalMoves(s);
    for (const m of lm) {
      if (m.from === from && m.to === to && (!m.promo || !promo || m.promo === promo)) {
        if (m.promo && promo && m.promo !== promo) continue;
        return m;
      }
    }
    return null;
  }

  function san(s, m) {
    const b = s.board, p = b[m.from], t = p[1];
    let out;
    if (m.castle) out = (m.castle[1] === 'k') ? 'O-O' : 'O-O-O';
    else if (t === 'P') {
      out = (m.cap ? FILES[m.from % 8] + 'x' : '') + sqName(m.to) + (m.promo ? '=' + m.promo : '');
    } else {
      let dis = '';
      const rivals = legalMoves(s).filter(x => x.to === m.to && x.from !== m.from && b[x.from] === p);
      if (rivals.length) {
        const sameFile = rivals.some(x => x.from % 8 === m.from % 8);
        const sameRank = rivals.some(x => Math.floor(x.from / 8) === Math.floor(m.from / 8));
        if (!sameFile) dis = FILES[m.from % 8];
        else if (!sameRank) dis = String(8 - Math.floor(m.from / 8));
        else dis = sqName(m.from);
      }
      out = t + dis + (m.cap ? 'x' : '') + sqName(m.to);
    }
    const n = makeMove(s, m);
    if (inCheck(n, n.turn)) out += legalMoves(n).length ? '+' : '#';
    return out;
  }

  function positionKey(s) {
    return s.board.map(x => x || '.').join('') + s.turn +
      (s.castle.wk ? 'K' : '') + (s.castle.wq ? 'Q' : '') +
      (s.castle.bk ? 'k' : '') + (s.castle.bq ? 'q' : '') + s.ep;
  }

  function insufficient(b) {
    let wm = 0, bm = 0;
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p) continue;
      const t = p[1];
      if (t === 'P' || t === 'R' || t === 'Q') return false;
      if (t === 'N' || t === 'B') { if (p[0] === 'w') wm++; else bm++; }
    }
    return wm <= 1 && bm <= 1;
  }

  /* keys: array of positionKey() for every position seen so far, this one included. */
  function statusOf(s, keys) {
    const lm = legalMoves(s);
    const checked = inCheck(s, s.turn);
    if (!lm.length) {
      return checked
        ? { over: true, result: other(s.turn), reason: 'checkmate', check: true, moves: lm }
        : { over: true, result: 'draw', reason: 'stalemate', check: false, moves: lm };
    }
    if (s.half >= 100) return { over: true, result: 'draw', reason: 'fifty-move rule', check: checked, moves: lm };
    if (insufficient(s.board)) return { over: true, result: 'draw', reason: 'insufficient material', check: checked, moves: lm };
    if (keys && keys.length) {
      const k = keys[keys.length - 1];
      let n = 0;
      for (const x of keys) if (x === k) n++;
      if (n >= 3) return { over: true, result: 'draw', reason: 'threefold repetition', check: checked, moves: lm };
    }
    return { over: false, result: null, reason: null, check: checked, moves: lm };
  }

  /* ---------- computer opponent ---------- */

  const CENTRE = (function () {
    const t = new Array(64);
    for (let i = 0; i < 64; i++) {
      const f = i % 8, r = (i - f) / 8;
      t[i] = (3.5 - Math.abs(f - 3.5)) + (3.5 - Math.abs(r - 3.5));
    }
    return t;
  })();

  function evaluate(s) {
    let sc = 0;
    for (let i = 0; i < 64; i++) {
      const p = s.board[i];
      if (!p) continue;
      let v = VAL[p[1]] + CENTRE[i] * 2;
      if (p[1] === 'P') {
        const r = Math.floor(i / 8);
        v += (p[0] === 'w' ? (6 - r) : (r - 1)) * 5;
      }
      sc += p[0] === 'w' ? v : -v;
    }
    return s.turn === 'w' ? sc : -sc;
  }

  function orderMoves(ms) {
    return ms.slice().sort((a, b) =>
      ((b.cap ? VAL[b.cap[1]] : 0) + (b.promo ? 800 : 0)) -
      ((a.cap ? VAL[a.cap[1]] : 0) + (a.promo ? 800 : 0)));
  }

  function qsearch(s, alpha, beta, depth) {
    const stand = evaluate(s);
    if (depth <= 0) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const caps = orderMoves(genPseudo(s).filter(m => m.cap || m.promo));
    for (const m of caps) {
      const n = makeMove(s, m);
      if (inCheck(n, s.turn)) continue;
      const sc = -qsearch(n, -beta, -alpha, depth - 1);
      if (sc >= beta) return sc;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function negamax(s, depth, alpha, beta) {
    if (depth === 0) return qsearch(s, alpha, beta, 3);
    const ms = orderMoves(genPseudo(s));
    let best = -Infinity, any = false;
    for (const m of ms) {
      const n = makeMove(s, m);
      if (inCheck(n, s.turn)) continue;
      any = true;
      const sc = -negamax(n, depth - 1, -beta, -alpha);
      if (sc > best) best = sc;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    if (!any) return inCheck(s, s.turn) ? -90000 - depth : 0;
    return best;
  }

  /* depth 1 = beginner (plays a random move from the top few), 2-4 = stronger. */
  function bestMove(s, depth) {
    const lm = legalMoves(s);
    if (!lm.length) return null;
    const scored = [];
    for (const m of orderMoves(lm)) {
      const n = makeMove(s, m);
      scored.push({ m, sc: -negamax(n, Math.max(0, depth - 1), -Infinity, Infinity) });
    }
    scored.sort((a, b) => b.sc - a.sc);
    if (depth <= 1) {
      const pool = scored.filter(x => x.sc >= scored[0].sc - 70);
      return pool[Math.floor(Math.random() * pool.length)].m;
    }
    const tied = scored.filter(x => x.sc >= scored[0].sc - 8);
    return tied[Math.floor(Math.random() * tied.length)].m;
  }

  /* A move for a named bot. `o` describes how it plays:
       depth   how far it looks ahead (1-4)
       window  it picks at random among moves scoring within this many
               centipawns of its best, so a wider window means looser play
       blunder chance (0-1) of playing a completely random legal move
       flair   bonus for captures and checks, for bots that like to attack
     Mate-in-one is never ignored by bots that look at least 2 ply ahead. */
  function botMove(s, o) {
    const lm = legalMoves(s);
    if (!lm.length) return null;
    o = o || {};
    const depth = Math.max(1, Math.min(4, o.depth || 2));
    if (o.blunder && Math.random() < o.blunder) return lm[Math.floor(Math.random() * lm.length)];
    const scored = [];
    for (const m of orderMoves(lm)) {
      const n = makeMove(s, m);
      let sc = -negamax(n, depth - 1, -Infinity, Infinity);
      if (o.flair && (m.cap || inCheck(n, n.turn))) sc += o.flair;
      scored.push({ m, sc });
    }
    scored.sort((a, b) => b.sc - a.sc);
    if (depth >= 2 && scored[0].sc > 50000) return scored[0].m;   /* take a mate */
    const win = Math.max(8, o.window || 0);
    const pool = scored.filter(x => x.sc >= scored[0].sc - win);
    return pool[Math.floor(Math.random() * pool.length)].m;
  }

  /* Score of a position from the side-to-move's point of view, after
     letting both sides play out any immediate captures. Used to judge
     whether a move actually won something once recaptures are allowed. */
  function qeval(s) { return qsearch(s, -Infinity, Infinity, 4); }

  function perft(s, depth) {
    if (depth === 0) return 1;
    let n = 0;
    for (const m of legalMoves(s)) n += perft(makeMove(s, m), depth - 1);
    return n;
  }

  const api = {
    FILES, newGame, fromFen, cloneState, initialBoard, sqName, other,
    genPseudo, legalMoves, makeMove, moveFor, san, inCheck, kingSq,
    attacked, statusOf, positionKey, evaluate, qeval, bestMove, botMove, perft
  };
  global.Chess = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

})(typeof window !== 'undefined' ? window : globalThis);
