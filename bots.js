/* The computer opponents: who they are, how they play, and what they say.
 *
 * Each bot's `play` settings feed Chess.botMove (engine.js):
 *   depth   plies it looks ahead      window  how loosely it picks (centipawns)
 *   blunder chance of a random move   flair   bonus for captures and checks
 * Ratings are rough guides for how a typical player of that strength fares
 * against them, not calibrated Elo.
 *
 * To add a bot, copy an entry, give it a new `id`, and draw its portrait in
 * `face` (an SVG on a 40x40 grid; `bg` is the circle behind it).
 */
'use strict';

(function () {
  const BOTS = [
    {
      id: 'pip', name: 'Pip the Page', short: 'Pip', elo: 300,
      tag: 'An eager page boy. Moves fast, thinks later.',
      bg: ['#7fb069', '#3f6b35'],
      face: '<circle cx="20" cy="22" r="9" fill="#f4d8b4"/>' +
            '<path d="M10.5 19c0-6 4.5-9.5 9.5-9.5s9.5 3.5 9.5 9.5c-2-2.5-5-3.4-9.5-3.4s-7.5.9-9.5 3.4z" fill="#c8402f"/>' +
            '<path d="M27 11.5l5-3.5-1.4 5.6z" fill="#f1cc74"/>' +
            '<circle cx="16.8" cy="22.5" r="1.2" fill="#2b2118"/><circle cx="23.2" cy="22.5" r="1.2" fill="#2b2118"/>' +
            '<path d="M16.5 26.2q3.5 3 7 0" stroke="#2b2118" stroke-width="1.3" fill="none" stroke-linecap="round"/>',
      play: { depth: 1, window: 220, blunder: 0.35, flair: 0 },
      lines: {
        greet:   ['Ooh, a game! I have been practising. Sort of.', 'Hello! I am going to be a knight one day!', 'Let us play! I will try not to drop my pieces.'],
        idle:    ['Which one was the horse again?', 'I think this is a good move. Probably.', 'Wheee!', 'Is it my turn? It is my turn!'],
        take:    ['I got one! I got one!', 'Mine now!', 'Ha! Did you see that?'],
        lose:    ['Hey, I needed that!', 'Oops. I was not looking there.', 'Can I have it back? No? Fine.'],
        check:   ['Check! I think. Is that check?', 'Your king is in trouble! Maybe!'],
        checked: ['Eek! My king!', 'Run, little king, run!'],
        win:     ['I WON? Wait until I tell the stable boys!', 'Victory! I am basically a knight now.'],
        loss:    ['Good game! Again? Please?', 'You are really good. Teach me that one?'],
        draw:    ['Nobody won? That is a bit strange.']
      }
    },
    {
      id: 'ambrose', name: 'Brother Ambrose', short: 'Ambrose', elo: 650,
      tag: 'A patient monk who plays slowly and speaks in proverbs.',
      bg: ['#a8835a', '#5e4227'],
      face: '<path d="M8 36c0-12 5-22 12-22s12 10 12 22z" fill="#6b4a2b"/>' +
            '<path d="M11 19c0-6 4-10 9-10s9 4 9 10l-2 3H13z" fill="#7a5533"/>' +
            '<ellipse cx="20" cy="22" rx="6.5" ry="7.5" fill="#efcfa6"/>' +
            '<path d="M16.4 21.5h2.4M21.2 21.5h2.4" stroke="#3b2a1b" stroke-width="1.3" stroke-linecap="round"/>' +
            '<path d="M17.8 25.8q2.2 1.4 4.4 0" stroke="#3b2a1b" stroke-width="1.1" fill="none" stroke-linecap="round"/>',
      play: { depth: 1, window: 90, blunder: 0.12, flair: 0 },
      lines: {
        greet:   ['Peace be with you. Shall we begin?', 'A quiet game is a gift. Thank you for it.', 'Sit, friend. The board is patient, and so am I.'],
        idle:    ['Slow water carves the deepest stone.', 'Every pawn dreams of the far shore.', 'Hmm. Let me pray on this one.', 'Haste is the thief of good moves.'],
        take:    ['Forgive me, but I shall take that.', 'The harvest comes to those who wait.'],
        lose:    ['Ah. A lesson in humility.', 'What is given may be taken. So it goes.'],
        check:   ['Your king should reflect on his choices.', 'Check, gently meant.'],
        checked: ['My king must seek sanctuary.', 'A trial. I accept it.'],
        win:     ['Grace was with me today. Well played, friend.', 'The bell rings for me this time.'],
        loss:    ['Well played. I shall meditate on my errors.', 'You have a clever mind. Bless it.'],
        draw:    ['Balance. There is a lesson in that too.']
      }
    },
    {
      id: 'maren', name: 'Maren the Falconer', short: 'Maren', elo: 1000,
      tag: 'Sharp-eyed and aggressive. Loves to hunt your loose pieces.',
      bg: ['#4f9d94', '#24524d'],
      face: '<path d="M9 36c0-9 5-14 11-14s11 5 11 14z" fill="#3c6e48"/>' +
            '<path d="M11 21c0-7 4-11 9-11s9 4 9 11c0 4-1 7-2 9-1-5-2-7-7-7s-6 2-7 7c-1-2-2-5-2-9z" fill="#8a4b2a"/>' +
            '<ellipse cx="20" cy="21" rx="6" ry="7" fill="#e6be97"/>' +
            '<path d="M16.2 20.2l2.6.6M23.8 20.2l-2.6.6" stroke="#2b2118" stroke-width="1.3" stroke-linecap="round"/>' +
            '<path d="M17.8 25q2.4.9 4.6-.4" stroke="#2b2118" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
            '<path d="M29 8l5 2-3.4 1.2 1.6 3.4-4-2.2z" fill="#f1e3c4"/>',
      play: { depth: 2, window: 40, blunder: 0.04, flair: 25 }, book: true,
      lines: {
        greet:   ['My falcon is hungry. Let us see what you leave lying about.', 'Ready? I do not wait for prey to get comfortable.', 'Show me your pieces. I will show you my talons.'],
        idle:    ['Circling...', 'I can see that undefended pawn from here.', 'Patience before the dive.', 'Keep your pieces close. Or do not. I prefer that.'],
        take:    ['Snatched!', 'Too slow. That one is mine.', 'The falcon never misses twice.'],
        lose:    ['Clever. You set a trap for the hunter.', 'Hm. I flew too close.'],
        check:   ['Your king is in my sights.', 'Check. Run if you can.'],
        checked: ['Bold. Now watch me answer.', 'You have teeth. Good.'],
        win:     ['Caught. A good hunt.', 'The falcon eats tonight.'],
        loss:    ['You out-hunted the hunter. I respect that.', 'Well flown. Next time I will be sharper.'],
        draw:    ['Neither of us landed the kill. A rematch, then.']
      }
    },
    {
      id: 'aldric', name: 'Sir Aldric', short: 'Aldric', elo: 1350,
      tag: 'A knight of the Keep. Solid, careful, and very polite.',
      bg: ['#7d8ea8', '#3c4a61'],
      face: '<path d="M9 36c0-8 5-12 11-12s11 4 11 12z" fill="#8c2f33"/>' +
            '<path d="M10 22c0-8 4.5-13 10-13s10 5 10 13v5H10z" fill="#b9c2cf"/>' +
            '<path d="M10 22c0-8 4.5-13 10-13s10 5 10 13" fill="none" stroke="#e8edf3" stroke-width="1"/>' +
            '<rect x="12.5" y="19" width="15" height="3.2" rx="1.2" fill="#2a3140"/>' +
            '<path d="M20 9v13" stroke="#8a95a6" stroke-width="1.2"/>' +
            '<path d="M14 25.5h12M15 28h10" stroke="#8a95a6" stroke-width="1" stroke-linecap="round"/>' +
            '<path d="M20 9c3-5 7-5 9-3" stroke="#c8402f" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
      play: { depth: 3, window: 35, blunder: 0.03, flair: 0 }, book: true,
      lines: {
        greet:   ['Well met! May the better player prevail.', 'I salute you. Let us have an honourable game.', 'For the Keep! And for good sportsmanship.'],
        idle:    ['A sound position is a strong wall.', 'Steady now.', 'I shall hold the centre, as my order taught me.', 'A fine move, if I may say so. Mine, I mean.'],
        take:    ['I am obliged to accept that piece.', 'A fair capture, by the rules of war.'],
        lose:    ['A worthy blow. I yield the piece.', 'Well struck!'],
        check:   ['Check, with all due respect.', 'Your king must look to his defences.'],
        checked: ['A bold charge! I shall parry.', 'You press me well.'],
        win:     ['Victory, but you fought bravely.', 'The Keep stands. Well played, friend.'],
        loss:    ['I am bested! You have my sword and my respect.', 'A glorious game. You have earned this.'],
        draw:    ['An honourable draw. Neither banner falls today.']
      }
    },
    {
      id: 'queen', name: 'The Iron Queen', short: 'The Iron Queen', elo: 1700,
      tag: 'Rules the board with cold precision. Bring your best.',
      bg: ['#5a5f6b', '#1f2229'],
      face: '<path d="M9 36c0-9 5-13 11-13s11 4 11 13z" fill="#3a3f48"/>' +
            '<path d="M11 24c0-8 4-12 9-12s9 4 9 12c0 5-1 8-2 10-1-6-3-8-7-8s-6 2-7 8c-1-2-2-5-2-10z" fill="#1d1f24"/>' +
            '<ellipse cx="20" cy="22" rx="6" ry="7" fill="#e9d3c0"/>' +
            '<path d="M16.3 21.4h2.6M21.1 21.4h2.6" stroke="#1d1f24" stroke-width="1.3" stroke-linecap="round"/>' +
            '<path d="M18 26h4" stroke="#7a2a30" stroke-width="1.3" stroke-linecap="round"/>' +
            '<path d="M12.5 14.5l2-6 3 3.5 2.5-5 2.5 5 3-3.5 2 6z" fill="#c9ced6" stroke="#eef1f5" stroke-width=".8" stroke-linejoin="round"/>' +
            '<circle cx="20" cy="11.5" r="1.1" fill="#b8323a"/>',
      play: { depth: 4, window: 0, blunder: 0, flair: 0 }, book: true,
      lines: {
        greet:   ['You may begin. Do try to make it interesting.', 'Kneel later. Play now.', 'Another challenger. How quaint.'],
        idle:    ['Predictable.', 'I saw that coming three moves ago.', 'Every piece serves the crown.', 'Continue.'],
        take:    ['Mine.', 'That piece was never truly yours.', 'Taxed.'],
        lose:    ['A small loss. The crown endures.', 'Interesting. You have some steel.'],
        check:   ['Check. Your king should have stayed home.', 'Bow, little king.'],
        checked: ['Impertinent.', 'You dare?'],
        win:     ['As expected. You may go.', 'The throne remains mine.'],
        loss:    ['...Impossible. Again. Now.', 'You have beaten the Iron Queen. Remember this day.'],
        draw:    ['A draw. I will allow it. This once.']
      }
    }
  ];

  /* A few sound opening moves for bots with `book: true`, keyed by the moves
     played so far (from-to squares, space separated). The engine's own
     judgement can't tell opening moves apart, so without this the stronger
     bots would sometimes start with odd moves like a3. */
  const BOOK = {
    '':                     ['e2e4', 'd2d4', 'g1f3', 'c2c4'],
    'e2e4':                 ['e7e5', 'c7c5', 'e7e6', 'c7c6'],
    'd2d4':                 ['d7d5', 'g8f6'],
    'g1f3':                 ['d7d5', 'g8f6'],
    'c2c4':                 ['e7e5', 'g8f6'],
    'e2e4 e7e5':            ['g1f3'],
    'e2e4 c7c5':            ['g1f3', 'b1c3'],
    'e2e4 e7e6':            ['d2d4'],
    'e2e4 c7c6':            ['d2d4'],
    'd2d4 d7d5':            ['c2c4', 'g1f3'],
    'd2d4 g8f6':            ['c2c4', 'g1f3'],
    'g1f3 d7d5':            ['d2d4', 'g2g3'],
    'g1f3 g8f6':            ['c2c4', 'g2g3'],
    'c2c4 e7e5':            ['b1c3'],
    'c2c4 g8f6':            ['b1c3', 'g1f3'],
    'e2e4 e7e5 g1f3':       ['b8c6'],
    'e2e4 c7c5 g1f3':       ['d7d6', 'b8c6'],
    'e2e4 e7e6 d2d4':       ['d7d5'],
    'e2e4 c7c6 d2d4':       ['d7d5'],
    'd2d4 d7d5 c2c4':       ['e7e6', 'c7c6'],
    'd2d4 g8f6 c2c4':       ['e7e6', 'g7g6'],
    'e2e4 e7e5 g1f3 b8c6':  ['f1b5', 'f1c4', 'd2d4']
  };
  function bookMove(history) {
    const opts = BOOK[history.join(' ')];
    return opts ? opts[Math.floor(Math.random() * opts.length)] : null;
  }

  /* Older saves stored a strength 1-4; map those to the nearest bot. */
  const BY_DEPTH = { 1: 'ambrose', 2: 'maren', 3: 'aldric', 4: 'queen' };

  function byId(id) { return BOTS.find(b => b.id === id) || null; }

  function avatarSvg(bot, size) {
    const s = size || 40, g = 'g' + bot.id;
    return '<svg class="botface" width="' + s + '" height="' + s + '" viewBox="0 0 40 40" aria-hidden="true">' +
      '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + bot.bg[0] + '"/><stop offset="1" stop-color="' + bot.bg[1] + '"/></linearGradient>' +
      '<clipPath id="c' + g + '"><circle cx="20" cy="20" r="20"/></clipPath></defs>' +
      '<g clip-path="url(#c' + g + ')"><rect width="40" height="40" fill="url(#' + g + ')"/>' + bot.face + '</g></svg>';
  }

  function line(bot, kind) {
    const pool = bot && bot.lines[kind];
    return pool && pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  }

  /* Bots you have beaten, kept in this browser. */
  function beaten() {
    try { return JSON.parse(localStorage.getItem('gambit.botsBeaten') || '{}'); } catch (e) { return {}; }
  }
  function markBeaten(id) {
    const b = beaten(); b[id] = (b[id] || 0) + 1;
    try { localStorage.setItem('gambit.botsBeaten', JSON.stringify(b)); } catch (e) {}
  }

  window.Bots = { list: BOTS, byId, BY_DEPTH, avatarSvg, line, beaten, markBeaten, bookMove };
})();
