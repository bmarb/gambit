/* Piece artwork. Original designs drawn as inline SVG, plus two
   typographic sets built from standard Unicode chess characters.
   White pieces carry a dark outline, black pieces a light one, so the
   lines stay visible on both light and dark squares. */
'use strict';
(function (global) {

  const SOLID  = { K:'♚', Q:'♛', R:'♜', B:'♝', N:'♞', P:'♟' };
  const HOLLOW = { K:'♔', Q:'♕', R:'♖', B:'♗', N:'♘', P:'♙' };

  /* ---- "Sleek": drawn silhouettes with interior detail ---- */
  const SLEEK = {
    P: {
      body: 'M50 14c7.5 0 13.6 6.1 13.6 13.6 0 4.3-2 8.1-5.1 10.6h4.9v7.6h-4.3c1.4 9.6 4.6 17.6 9.6 24H31.3c5-6.4 8.2-14.4 9.6-24h-4.3v-7.6h4.9a13.56 13.56 0 0 1-5.1-10.6C36.4 20.1 42.5 14 50 14z'
         + 'M27 71h46v8H27zM21 82h58a4.5 4.5 0 0 1 0 9H21a4.5 4.5 0 0 1 0-9z',
      line: 'M36.5 45.8h27M31.3 70.8h37.4M27 79h46'
    },
    R: {
      body: 'M23 13h13v8.5h9.5V13h9v8.5H64V13h13v24.5H23zM27 41h46v6H27z'
          + 'M31 50h38l4.5 26H26.5zM24 79h52v7H24zM18 89h64a4.5 4.5 0 0 1 0 9H18a4.5 4.5 0 0 1 0-9z',
      line: 'M23 37.5h54M31 50h38M35 59h30M33.5 67h33M24 79h52'
    },
    N: {
      body: 'M40 11c3.9 3.2 6 6.9 6.3 11.1l8.2-3.4c12.6 2.6 21.6 11.8 24.3 25.9 1.9 10 2.2 20.3.9 30.9H33.9c-1-8 .6-14.4 4.4-19.6 3.3-4.6 7.5-8.3 12.4-11.2l-13.4 5-5.6 7.9c-3.9-1.5-6.3-4.2-7.1-8 .4-8.6 4-16.2 10.5-22.9-1.8-2.3-2.4-5-1.8-8.1.5-2.6 2-4.9 4.4-6.6z'
          + 'M30 78h47a4.5 4.5 0 0 1 0 9H30a4.5 4.5 0 0 1 0-9zM23 90h61a4 4 0 0 1 0 8H23a4 4 0 0 1 0-8z',
      line: 'M46.3 22.1 36 27M57 32.5c5 3.5 8.2 9 9.6 16.5M51.2 44.7c-5.4 4.4-8.8 9.9-10.2 16.4M30 78h47',
      dot:  'M45.5 30.5a3.1 3.1 0 1 1-6.2 0 3.1 3.1 0 0 1 6.2 0z'
    },
    B: {
      body: 'M50 8a6.2 6.2 0 0 1 3.4 11.4c10.9 5.9 17.9 15.1 21 27.3 1.3 5-.6 9.3-5.6 12.9H31.2c-5-3.6-6.9-7.9-5.6-12.9 3.1-12.2 10.1-21.4 21-27.3A6.2 6.2 0 0 1 50 8z'
          + 'M31 63h38v8.5H31zM26 75.5h48v8H26zM20 87h60a4.5 4.5 0 0 1 0 9H20a4.5 4.5 0 0 1 0-9z',
      line: 'M43 50 59 27M31 63h38M26 75.5h48M50 19v4'
    },
    Q: {
      body: 'M50 6a7 7 0 0 1 4 12.8l6.8 17.6 11.4-13.4a6.6 6.6 0 1 1 7.6 2.3L73 56H27L20.2 25.3a6.6 6.6 0 1 1 7.6-2.3l11.4 13.4L46 18.8A7 7 0 0 1 50 6z'
          + 'M26 59h48v8H26zM29 70h42v8H29zM20 81h60a4.5 4.5 0 0 1 0 9H20a4.5 4.5 0 0 1 0-9z',
      line: 'M26 59h48M29 70h42M39.2 36.2 46 52M60.8 36.2 54 52M50 20v32'
    },
    K: {
      body: 'M43 2h14v10h10v13H57v6.4c12.4 2.6 21.4 12.4 21.4 24 0 4.6-1.4 8.8-3.8 12.2H25.4A20.9 20.9 0 0 1 21.6 55.4c0-11.6 9-21.4 21.4-24V25H33V12h10V2z'
          + 'M25 68h50v9H25zM29 81h42v8H29zM19 92h62a4.5 4.5 0 0 1 0 9H19a4.5 4.5 0 0 1 0-9z',
      line: 'M25 68h50M29 81h42M50 36v22M38.5 40.5 34 57M61.5 40.5 66 57'
    }
  };

  /* ---- "Prism": geometric, with interior marks ---- */
  const PRISM = {
    P: { body:'<circle cx="50" cy="42" r="21"/><path d="M30 92h40l-6-22H36z"/>',
         line:'M36 70h28M34 81h32' },
    N: { body:'<path d="M50 14 80 70H20z"/><path d="M28 92h44v-12H28z"/>',
         line:'M50 36 64 62H36zM28 86h44' },
    B: { body:'<path d="M50 12 82 46 50 80 18 46z"/><path d="M30 92h40v-10H30z"/>',
         line:'M50 28 68 46 50 64 32 46zM30 87h40' },
    R: { body:'<rect x="22" y="20" width="56" height="52" rx="7"/><path d="M26 92h48V80H26z"/>',
         line:'M36 34h28v24H36zM26 86h48' },
    Q: { body:'<path d="M50 10 80 28v34L50 80 20 62V28z"/>',
         line:'M50 10v70M20 28l60 34M80 28 20 62M50 32a10 10 0 1 1 0 20 10 10 0 0 1 0-20z' },
    K: { body:'<path d="M34 14h32l18 18v32L66 82H34L16 64V32z"/>',
         line:'M44 32h12v12h12v12H56v12H44V56H32V44h12zM16 32l18 18M84 32 66 50' }
  };


  /* ---- "Pixel": 12x12 bitmaps, drawn as crisp blocks ---- */
  const PIXEL = {
    P: ['....####....','...######...','...######...','....####....',
        '...######...','...######...','..########..','..########..',
        '.##########.','.##########.','############','############'],
    R: ['..##.##.##..','..##.##.##..','..########..','...######...',
        '...######...','...######...','...######...','...######...',
        '..########..','.##########.','############','############'],
    N: ['....####....','...######...','..########..','.####.#####.',
        '.###..#####.','.##...#####.','.....######.','....#######.',
        '...########.','..#########.','############','############'],
    B: ['.....##.....','....####....','...##..##...','...##..##...',
        '...######...','..########..','..###..###..','..########..',
        '...######...','.##########.','############','############'],
    Q: ['#....##....#','##..####..##','############','.##########.',
        '.##########.','..########..','..########..','..########..',
        '.##########.','.##########.','############','############'],
    K: ['.....##.....','.....##.....','...######...','.....##.....',
        '...######...','..########..','..########..','..########..',
        '.##########.','.##########.','############','############']
  };
  /* merge each row's runs into as few rectangles as possible */
  function pixelRects(rows, inset) {
    const u = 100 / 12, out = [];
    rows.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        if (row[x] !== '#') { x++; continue; }
        let w = 0;
        while (x + w < row.length && row[x + w] === '#') w++;
        out.push('<rect x="' + (x * u - inset).toFixed(2) + '" y="' + (y * u - inset).toFixed(2) +
                 '" width="' + (w * u + inset * 2).toFixed(2) + '" height="' + (u + inset * 2).toFixed(2) + '"/>');
        x += w;
      }
    });
    return out.join('');
  }

  const STYLES = [
    { id:'sleek',   name:'Sleek'   },
    { id:'classic', name:'Classic' },
    { id:'outline', name:'Outline' },
    { id:'prism',   name:'Prism'   },
    { id:'letters', name:'Letters' },
    { id:'pixel',   name:'Pixel'   },
    { id:'neon',    name:'Neon'    },
    { id:'marble',  name:'Marble'  }
  ];
  let gradSeq = 0;

  function palette(light) {
    return light
      ? { fill:'#fbfcfe', edge:'#161c26', detail:'#273140', shade:'#d7dde7' }
      : { fill:'#252b36', edge:'#0a0e14', detail:'#aeb9cb', shade:'#141922', rim:'#7c889b' };
  }

  /* piece = 'wQ' etc. Returns an HTML string. */
  function svgFor(piece, style) {
    const c = piece[0], t = piece[1];
    const light = c === 'w';
    const p = palette(light);

    if (style === 'sleek') {
      const d = SLEEK[t];
      return '<svg viewBox="0 0 100 100" aria-hidden="true">' +
        /* outer edge, drawn first and wide so it reads as a bold outline */
        '<path d="' + d.body + '" fill="none" stroke="' + (light ? p.edge : (p.rim || p.edge)) +
          '" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<path d="' + d.body + '" fill="' + p.fill + '" stroke="' + p.edge +
          '" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="' + d.line + '" fill="none" stroke="' + p.detail +
          '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>' +
        (d.dot ? '<path d="' + d.dot + '" fill="' + p.detail + '"/>' : '') +
        '</svg>';
    }
    if (style === 'prism') {
      const d = PRISM[t];
      return '<svg viewBox="0 0 100 100" aria-hidden="true">' +
        '<g fill="' + p.fill + '" stroke="' + (light ? p.edge : (p.rim || p.edge)) +
          '" stroke-width="7.5" stroke-linejoin="round">' + d.body + '</g>' +
        '<g fill="' + p.fill + '" stroke="' + p.edge + '" stroke-width="3" stroke-linejoin="round">' +
          d.body + '</g>' +
        '<path d="' + d.line + '" fill="none" stroke="' + p.detail +
          '" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>' +
        '</svg>';
    }
    if (style === 'pixel') {
      const rows = PIXEL[t];
      return '<svg viewBox="0 0 100 100" shape-rendering="crispEdges" aria-hidden="true">' +
        '<g fill="' + (light ? p.edge : (p.rim || p.edge)) + '">' + pixelRects(rows, 1.6) + '</g>' +
        '<g fill="' + p.fill + '">' + pixelRects(rows, 0) + '</g></svg>';
    }
    if (style === 'neon') {
      const d = SLEEK[t];
      const hue = light ? '#7df9ff' : '#ffb347';
      const core = light ? '#ffffff' : '#ffe6b8';
      return '<svg viewBox="0 0 100 100" aria-hidden="true">' +
        '<path d="' + d.body + '" fill="rgba(6,10,18,.78)" stroke="' + hue +
          '" stroke-width="9" stroke-linejoin="round" opacity=".28"/>' +
        '<path d="' + d.body + '" fill="none" stroke="' + hue +
          '" stroke-width="4.5" stroke-linejoin="round" opacity=".75"/>' +
        '<path d="' + d.body + '" fill="none" stroke="' + core +
          '" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<path d="' + d.line + '" fill="none" stroke="' + hue +
          '" stroke-width="2.4" stroke-linecap="round" opacity=".85"/></svg>';
    }
    if (style === 'marble') {
      const d = SLEEK[t];
      const id = 'mg' + (++gradSeq);
      const a = light ? '#ffffff' : '#5a6474';
      const bC = light ? '#c3ccda' : '#171c25';
      return '<svg viewBox="0 0 100 100" aria-hidden="true">' +
        '<defs><linearGradient id="' + id + '" x1="0.25" y1="0" x2="0.75" y2="1">' +
        '<stop offset="0" stop-color="' + a + '"/>' +
        '<stop offset="0.52" stop-color="' + (light ? '#eef1f6' : '#2b313c') + '"/>' +
        '<stop offset="1" stop-color="' + bC + '"/></linearGradient></defs>' +
        '<path d="' + d.body + '" fill="none" stroke="' + (light ? p.edge : (p.rim || p.edge)) +
          '" stroke-width="7" stroke-linejoin="round"/>' +
        '<path d="' + d.body + '" fill="url(#' + id + ')" stroke="' + p.edge +
          '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="' + d.line + '" fill="none" stroke="' + p.detail +
          '" stroke-width="2.6" stroke-linecap="round" opacity=".5"/></svg>';
    }
    if (style === 'letters') {
      return '<svg viewBox="0 0 100 100" aria-hidden="true">' +
        '<rect x="11" y="11" width="78" height="78" rx="20" fill="' + p.fill +
          '" stroke="' + p.edge + '" stroke-width="5"/>' +
        '<rect x="19" y="19" width="62" height="62" rx="14" fill="none" stroke="' + p.detail +
          '" stroke-width="2.4" opacity=".55"/>' +
        '<text x="50" y="52" text-anchor="middle" dominant-baseline="central" ' +
          'font-family="Inter,system-ui,sans-serif" font-size="48" font-weight="800" ' +
          'fill="' + p.detail + '">' + t + '</text></svg>';
    }
    /* typographic sets — thicker glyph edges so the lines stay visible */
    const glyph  = (style === 'outline' && light) ? HOLLOW[t] : SOLID[t];
    const colour = light ? '#ffffff' : '#20262f';
    const stroke = light ? '#141a23' : '#8d99ad';
    return '<span class="glyph" aria-hidden="true" style="color:' + colour +
      ';-webkit-text-stroke:2.4px ' + stroke + ';paint-order:stroke fill' +
      ';text-shadow:0 2px 3px rgba(0,0,0,.4)">' + glyph + '</span>';
  }

  global.Pieces = { STYLES, svgFor, SOLID };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.Pieces;

})(typeof window !== 'undefined' ? window : globalThis);
