/**
 * legendOfJack.js — "The Legend of Jack", piccolo gioco d'avventura visto dall'alto (canale G).
 *
 * In fondo al canale G c'è solo un'anteprima con il pulsante "Play": il gioco si apre in una
 * finestra sopra al sito (#lj-window), con l'avatar 3D di Jack a sinistra che commenta quello
 * che succede, lo schermo di gioco un po' spostato a destra e i comandi a destra.
 * Su telefono la finestra va a tutto schermo, con croce direzionale e pulsanti touch.
 *
 * Si parte dalla Radura (la stanza più grande). Da lì tre uscite portano a Bosco, Lago e Rovine;
 * in ognuna c'è la scala per un dungeon. In fondo a ogni dungeon c'è un boss: battuto,
 * lascia un canale (R, G o B) e un potere nuovo:
 *   - Fornace (dungeon R, dal Lago)     → Arco: frecce a distanza
 *   - Serra   (dungeon G, dal Bosco)    → Martello: colpo forte che spacca i blocchi crepati
 *   - Abisso  (dungeon B, dalle Rovine) → Scudo: tenuto alzato para colpi e proiettili
 * Con tutti e tre i canali R + G + B si fa la luce bianca: fine del gioco.
 *
 * Ci si muove su una griglia, una casella alla volta (anche i nemici).
 * Grafica, nemici e mappe sono originali (sprite disegnati qui sotto come righe di caratteri).
 * Schermo logico 256 × 208 (16 × 11 caselle da 16 px + 32 px di barra in alto),
 * ingrandito dal CSS con image-rendering: pixelated.
 * I progressi (poteri, canali, cuori) restano salvati nel browser.
 */
(function () {
  'use strict';

  const win = document.getElementById('lj-window');
  const canvas = document.getElementById('lj-canvas');
  if (!win || !canvas) return;
  const overlay = document.getElementById('lj-overlay');
  const ovTitle = overlay.querySelector('.lj-overlay-title');
  const ovText = overlay.querySelector('.lj-overlay-text');
  const btnMain = overlay.querySelector('.lj-ov-main');
  const btnSec = overlay.querySelector('.lj-ov-sec');
  const toastEl = win.querySelector('.lj-toast');
  const avatarBox = document.getElementById('lj-avatar');
  const avatarSay = document.getElementById('lj-avatar-say');
  const ctx = canvas.getContext('2d');

  const T = 16, VW = 16, VH = 11, HUD = 32;
  const W = VW * T, H = VH * T + HUD;
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  const say = (s) => (window.i18n ? window.i18n.t(s) : s);
  const beep = (f, d, type) => {
    const a = window.audioEngine;
    if (a && a.playBeep) a.playBeep(f, d, type);
  };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  /* ================================================================== */
  /* Sprite: righe di caratteri → canvas                                 */
  /* ================================================================== */
  function sprite(rows, pal) {
    const h = rows.length, w = rows[0].length;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const col = pal[rows[y][x]];
        if (!col) continue;
        g.fillStyle = col;
        g.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }
  function flipX(src) {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d');
    g.translate(src.width, 0);
    g.scale(-1, 1);
    g.drawImage(src, 0, 0);
    return c;
  }
  // q quarti di giro in senso orario
  function rot(src, q) {
    const sw = src.width, sh = src.height;
    const c = document.createElement('canvas');
    c.width = q % 2 ? sh : sw;
    c.height = q % 2 ? sw : sh;
    const g = c.getContext('2d');
    g.translate(c.width / 2, c.height / 2);
    g.rotate(q * Math.PI / 2);
    g.drawImage(src, -sw / 2, -sh / 2);
    return c;
  }

  const INK = '#0c140e';

  // ---- Jack: forme piatte e pulite — caschetto, occhiali (due quadratini), maglia lime del canale G
  const J_FACE_DOWN = [
    '................',
    '....kkkkkkkk....',
    '...khhhhhhhhk...',
    '..khhhhhhhhhhk..',
    '..khhhhhhhhhhk..',
    '..khssssssssak..',
    '..ksskksskkssk..',
    '..ksskksskkssk..',
    '..kssssssssssk..',
    '...kssssssssk...'
  ];
  const J_FACE_UP = [
    '................',
    '....kkkkkkkk....',
    '...khhhhhhhhk...',
    '..khhhhhhhhhhk..',
    '..khhhhhhhhhhk..',
    '..khhhhhhhhhhk..',
    '..khhhhhhhhhhk..',
    '..khhhhhhhhhhk..',
    '..khhhhhhhhhhk..',
    '...kssssssssk...'
  ];
  const J_FACE_RIGHT = [
    '................',
    '....kkkkkkkk....',
    '...khhhhhhhhk...',
    '..khhhhhhhhhhk..',
    '..khhhhhhhhhhk..',
    '..khhhhhssssak..',
    '..khhhhssskksk..',
    '..khhhhssskksk..',
    '..khhhsssssssk..',
    '...kssssssssk...'
  ];
  const J_BODY = [
    '...kttttttttk...',
    '..kttttttttttk..',
    '..kttttttttttk..',
    '...kppppppppk...',
    '...kppppppppk...'
  ];
  const J_BODY_SIDE = [
    '...kttttttttk...',
    '...kttttttttk...',
    '...kttttttttk...',
    '...kppppppppk...',
    '...kppppppppk...'
  ];
  const J_HEAD_DOWN = J_FACE_DOWN.concat(J_BODY);
  const J_HEAD_UP = J_FACE_UP.concat(J_BODY);
  const J_HEAD_RIGHT = J_FACE_RIGHT.concat(J_BODY_SIDE);
  const J_PAL = { k: INK, h: '#4a2c1a', a: '#4a2c1a', s: '#f2bf93', t: '#B8F23A', p: '#2b3d63' };
  const LEGS_FRONT = ['....kk....kk....', '...kk......kk...'];
  const LEGS_SIDE = ['....kk....kk....', '.....kk..kk.....'];

  const JACK = {};
  (function buildJack() {
    const mk = (head, legs) => [sprite(head.concat([legs[0]]), J_PAL), sprite(head.concat([legs[1]]), J_PAL)];
    JACK.down = mk(J_HEAD_DOWN, LEGS_FRONT);
    JACK.up = mk(J_HEAD_UP, LEGS_FRONT);
    JACK.right = mk(J_HEAD_RIGHT, LEGS_SIDE);
    JACK.left = JACK.right.map(flipX);
  })();

  // ---- Nemici (16 × 16)
  const S_BLOB = [
    '................',
    '................',
    '................',
    '......kkkk......',
    '....kkmmmmkk....',
    '...kmmllmmmmk...',
    '..kmmllmmmmmmk..',
    '..kmmmmmmmmmmk..',
    '.kmmwkmmmmwkmmk.',
    '.kmmwkmmmmwkmmk.',
    '.kmmmmmmmmmmmmk.',
    '.kmmmmmkkmmmmmk.',
    '.kmmmmmmmmmmmmk.',
    '..kmmmmmmmmmmk..',
    '...kkkkkkkkkk...',
    '................'
  ];
  const S_BUG = [
    '................',
    '...k........k...',
    '....k......k....',
    '.....kkkkkk.....',
    '....kwkmmkwk....',
    '....kmmmmmmk....',
    '...kkkkkkkkkk...',
    '.k.kmmmlmmmmk.k.',
    '..kkmmllmmmmkk..',
    '.k.kmmlmmmkmk.k.',
    '..kkmmmmmmkmkk..',
    '.k.kmmmmmkmmk.k.',
    '...kkmmmkmmkk...',
    '....kkkkkkkk....',
    '................',
    '................'
  ];
  const S_BAT_A = [
    '................',
    '................',
    '................',
    'k..............k',
    'kk............kk',
    'kmk..........kmk',
    'kmmk..kkkk..kmmk',
    '.kmmkkmmmmkkmmk.',
    '..kmmmwmmwmmmk..',
    '...kkmmmmmmkk...',
    '....k.kmmk.k....',
    '......k..k......',
    '................',
    '................',
    '................',
    '................'
  ];
  const S_BAT_B = [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '......kkkk......',
    '....kkmmmmkk....',
    '..kkmmwmmwmmkk..',
    '.kmmmmmmmmmmmmk.',
    'kmmkkmmmmmmkkmmk',
    'kmk..kkmmkk..kmk',
    'kk.....kk.....kk',
    'k..............k',
    '................',
    '................'
  ];
  const S_SPIT = [
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkmmmmmmkk...',
    '..kmmlmmmmmmmk..',
    '.kmmlwwwwwwmmmk.',
    '.kmmwwwkkwwwmmk.',
    '.kmmwwwkkwwwmmk.',
    '.kmmmwwwwwwmmmk.',
    '..kmmmmmmmmmmk..',
    '...kkmmmmmmkk...',
    '.....kkddkk.....',
    '......kddk......',
    '..kffkkddkkffk..',
    '...kkkkddkkkk...',
    '................'
  ];
  const S_GOLEM = [
    '................',
    '..kkkkkkkkkkkk..',
    '.kmmmmmmmmmmmmk.',
    '.kmllmmmmmmllmk.',
    '.kmmmmmmmmmmmmk.',
    '.kmkkkmmmmkkkmk.',
    '.kmmwkmmmmkwmmk.',
    '.kmmmmmmmmmmmmk.',
    '.kmmmkkkkkkmmmk.',
    '.kmmmmmmmmmmmmk.',
    '.kmdmmmmmmmmdmk.',
    '.kmmdmmmmmmdmmk.',
    '.kmmmmmmmmmmmmk.',
    '..kkmmkkkkmmkk..',
    '...kkk....kkk...',
    '................'
  ];

  // ---- Oggetti
  const S_PENCIL = [
    '..k..',
    '.kgk.',
    '.kwk.',
    'kwwwk',
    'kyyyk',
    'kyyyk',
    'kyyyk',
    'kyyyk',
    'kyyyk',
    'kmmmk',
    'keeek',
    'kkkkk'
  ];
  const S_HAMMER = [
    'kkkkkkkk..',
    'kllmmmmk..',
    'kmmmmmmk..',
    'kkkkkkkk..',
    '...kwk....',
    '...kwk....',
    '...kwk....',
    '...kwk....',
    '...kwk....',
    '...kkk....'
  ];
  const S_SHIELD = [
    'kkkkkkkkkk',
    'kllllllllk',
    'klmmmmmmmk',
    'klmrmgmbmk',
    'klmmmmmmmk',
    'klmmmmmmmk',
    'klmmmmmmmk',
    '.kmmmmmmk.',
    '.kmmmmmmk.',
    '..kmmmmk..',
    '...kmmk...',
    '....kk....'
  ];
  const S_HEART = [
    '.kk.kk.',
    'krrkrrk',
    'krrrrrk',
    'krrrrrk',
    '.krrrk.',
    '..krk..',
    '...k...'
  ];
  const S_GEM = [
    '.....k.....',
    '....klk....',
    '...kllmk...',
    '..kllmmmk..',
    '.kllmmmmmk.',
    'klmmmmmmmdk',
    '.kmmmmmmdk.',
    '..kmmmmdk..',
    '...kmmdk...',
    '....kdk....',
    '.....k.....'
  ];

  function bowSprite() {
    const c = document.createElement('canvas');
    c.width = 7;
    c.height = 12;
    const g = c.getContext('2d');
    for (let y = 0; y < 12; y++) {
      const x = Math.round(1 + 4 * Math.sin(Math.PI * y / 11));
      g.fillStyle = INK;
      g.fillRect(x - 1, y, 3, 1);
      g.fillStyle = '#c07a3a';
      g.fillRect(x, y, 1, 1);
    }
    g.fillStyle = '#eef5e6';
    g.fillRect(1, 1, 1, 10);
    return c;
  }

  const SPR = {
    pencil: sprite(S_PENCIL, { k: INK, g: '#3a3a3a', w: '#f5d7a1', y: '#ffd23a', m: '#c9c9c9', e: '#ff8fa3' }),
    hammer: sprite(S_HAMMER, { k: INK, l: '#ffffff', m: '#b9c4c9', w: '#c07a3a' }),
    shield: sprite(S_SHIELD, { k: INK, l: '#c9f0ff', m: '#2f7fc4', r: '#ff5a44', g: '#B8F23A', b: '#9EE4FF' }),
    bow: bowSprite(),
    heart: sprite(S_HEART, { k: INK, r: '#ff4a5a' }),
    heartEmpty: sprite(S_HEART, { k: INK, r: '#24372b' }),
    gem: {
      r: sprite(S_GEM, { k: INK, l: '#ffb09e', m: '#ff3b2a', d: '#8f1a10' }),
      g: sprite(S_GEM, { k: INK, l: '#eaffb8', m: '#7CFF4F', d: '#2d7a1a' }),
      b: sprite(S_GEM, { k: INK, l: '#d6f3ff', m: '#2fa8f0', d: '#0d4f8c' }),
      off: sprite(S_GEM, { k: '#3f5a47', l: '#16281d', m: '#16281d', d: '#16281d' })
    }
  };
  SPR.pencilDir = { up: SPR.pencil, right: rot(SPR.pencil, 1), down: rot(SPR.pencil, 2), left: rot(SPR.pencil, 3) };
  SPR.hammerDir = { up: SPR.hammer, right: rot(SPR.hammer, 1), down: rot(SPR.hammer, 2), left: rot(SPR.hammer, 3) };
  SPR.bowDir = { right: SPR.bow, down: rot(SPR.bow, 1), left: rot(SPR.bow, 2), up: rot(SPR.bow, 3) };
  const ITEM_ICON = { bow: SPR.bow, hammer: SPR.hammer, shield: SPR.shield };

  /* ================================================================== */
  /* Temi e mondo                                                        */
  /* ================================================================== */
  const THEMES = {
    ow: { hedge: true, floor: '#173f29', dot: '#21573a', wall: '#0b2417', mid: '#14361f', hi: '#4F9A5F', dark: '#06140C',
      stone: '#9DBF9E', water: '#0e3d5e', waterHi: '#4fb3e8', blob: ['#7CFF4F', '#d9ffb0'] },
    r: { floor: '#2b1411', dot: '#3c1c17', wall: '#6a1f15', mid: '#82291c', hi: '#ff7a5c', dark: '#260806',
      stone: '#c9a49a', water: '#4a1208', waterHi: '#ff6a3a', blob: ['#ff5a44', '#ffc0b0'] },
    g: { floor: '#0f2c18', dot: '#18402a', wall: '#235a31', mid: '#2d6e3d', hi: '#B8F23A', dark: '#071a0e',
      stone: '#9DBF9E', water: '#0d4033', waterHi: '#5fe0b8', blob: ['#B8F23A', '#f0ffd0'] },
    b: { floor: '#0b1a32', dot: '#112650', wall: '#14457a', mid: '#1b5a9c', hi: '#9EE4FF', dark: '#06122a',
      stone: '#b5d8ef', water: '#082c5a', waterHi: '#4FC3F7', blob: ['#2fa8f0', '#c9f0ff'] }
  };

  const ENTRY = [
    '#######NN#######',
    '#..............#',
    '#.t..........t.#',
    '#..............#',
    '#....##..##....#',
    '#..............#',
    '#....##..##....#',
    '#..............#',
    '#.t....U.....t.#',
    '#..............#',
    '################'
  ];
  const BOSS = [
    '################',
    '#..............#',
    '#.t..........t.#',
    '#..............#',
    '#..............#',
    '#..............#',
    '#..............#',
    '#..............#',
    '#.t..........t.#',
    '#..............#',
    '#######NN#######'
  ];

  // Mappe: # muro, . pavimento, b cespuglio, t statua, w acqua, c blocco crepato (martello),
  // S scala verso un dungeon, U scala per uscire, N saracinesca (chiusa finché ci sono nemici),
  // H cuore in più nascosto
  const ROOMS = {
    start: {
      theme: 'ow', name: 'La Radura',
      exits: { n: 'forest', w: 'lake', e: 'ruins' },
      map: [
        '###########..###########',
        '#......................#',
        '#..bb..............bb..#',
        '#..b................b..#',
        '#.........t..t.........#',
        '#......................#',
        '#.....ww..........ww...#',
        '........................',
        '#.....ww..........ww...#',
        '#......................#',
        '#.........t..t.........#',
        '#..b................b..#',
        '#..bb..............bb..#',
        '#......................#',
        '########################'
      ],
      foes: [['blob', 5, 4], ['blob', 18, 11]]
    },
    forest: {
      theme: 'ow', name: 'Il Bosco',
      exits: { s: 'start' }, stairs: 'g1',
      map: [
        '################',
        '#..b...bb...b..#',
        '#..............#',
        '#.b...####...b.#',
        '#.....#S.#.....#',
        '#..............#',
        '#.b..........b.#',
        '#..............#',
        '#..b........b..#',
        '#..............#',
        '#######..#######'
      ],
      foes: [['bat', 4, 2], ['blob', 11, 7]]
    },
    lake: {
      theme: 'ow', name: 'Il Lago',
      exits: { e: 'start' }, stairs: 'r1',
      map: [
        '################',
        '#..............#',
        '#.wwwww........#',
        '#.wwwww..b.....#',
        '#.wwwww.....S..#',
        '#.wwwww.........',
        '#.wwwww........#',
        '#..............#',
        '#....b....b....#',
        '#..............#',
        '################'
      ],
      foes: [['spit', 10, 2], ['bug', 13, 9]]
    },
    ruins: {
      theme: 'ow', name: 'Le Rovine',
      exits: { w: 'start' }, stairs: 'b1',
      map: [
        '################',
        '#..t..t..t..t..#',
        '#..............#',
        '#..####..####..#',
        '#..#H.#..#.S#..#',
        '#..#..#..#..#..#',
        '#..##c#..#.##..#',
        '...............#',
        '#..............#',
        '#..t..t..t..t..#',
        '################'
      ],
      foes: [['bug', 2, 2], ['bat', 13, 8]]
    },

    // ---- Dungeon R: la Fornace → Arco
    r1: { theme: 'r', name: 'Dungeon R · La Fornace', exits: { n: 'r2' }, up: 'lake', map: ENTRY,
      foes: [['blob', 3, 3], ['blob', 12, 3]] },
    r2: { theme: 'r', name: 'Dungeon R · La Fornace', exits: { n: 'r3', s: 'r1' },
      map: [
        '#######NN#######',
        '#..............#',
        '#..cc......cc..#',
        '#..............#',
        '#.####....####.#',
        '#..............#',
        '#......tt......#',
        '#..............#',
        '#.####....####.#',
        '#..............#',
        '#######..#######'
      ],
      foes: [['bug', 2, 5], ['spit', 7, 3], ['blob', 12, 9]] },
    r3: { theme: 'r', name: 'Dungeon R · La Fornace', exits: { s: 'r2' }, map: BOSS,
      foes: [['golem', 7, 2]], reward: { ch: 'r', item: 'bow' } },

    // ---- Dungeon G: la Serra → Martello
    g1: { theme: 'g', name: 'Dungeon G · La Serra', exits: { n: 'g2' }, up: 'forest', map: ENTRY,
      foes: [['bat', 3, 3], ['blob', 12, 3]] },
    g2: { theme: 'g', name: 'Dungeon G · La Serra', exits: { n: 'g3', s: 'g1' },
      map: [
        '#######NN#######',
        '#..............#',
        '#.wwww....wwww.#',
        '#.wwww....wwww.#',
        '#..............#',
        '#...cc....cc...#',
        '#..............#',
        '#.wwww....wwww.#',
        '#.wwww....wwww.#',
        '#..............#',
        '#######..#######'
      ],
      foes: [['bat', 2, 2], ['spit', 7, 4], ['blob', 8, 9]] },
    g3: { theme: 'g', name: 'Dungeon G · La Serra', exits: { s: 'g2' }, map: BOSS,
      foes: [['spore', 7, 2]], reward: { ch: 'g', item: 'hammer' } },

    // ---- Dungeon B: l'Abisso → Scudo
    b1: { theme: 'b', name: 'Dungeon B · L’Abisso', exits: { n: 'b2' }, up: 'ruins', map: ENTRY,
      foes: [['bug', 3, 3], ['bat', 12, 3]] },
    b2: { theme: 'b', name: 'Dungeon B · L’Abisso', exits: { n: 'b3', s: 'b1' },
      map: [
        '#######NN#######',
        '#..............#',
        '#.t..t....t..t.#',
        '#..............#',
        '#..cc..tt..cc..#',
        '#..............#',
        '#.t..t....t..t.#',
        '#..............#',
        '#..............#',
        '#..............#',
        '#######..#######'
      ],
      foes: [['spit', 2, 3], ['bug', 4, 8], ['blob', 11, 7]] },
    b3: { theme: 'b', name: 'Dungeon B · L’Abisso', exits: { s: 'b2' }, map: BOSS,
      foes: [['wisp', 7, 3]], reward: { ch: 'b', item: 'shield' } }
  };

  const REWARD_TEXT = {
    bow: ['Hai trovato l’Arco!', 'Canale R recuperato. Premi K o X per scoccare una freccia.'],
    hammer: ['Hai trovato il Martello!', 'Canale G recuperato. Premi K o X per un colpo forte: spacca anche i blocchi crepati.'],
    shield: ['Hai trovato lo Scudo!', 'Canale B recuperato. Tieni premuto K o X per pararti da colpi e proiettili.']
  };

  /* ================================================================== */
  /* Salvataggio                                                         */
  /* ================================================================== */
  const SAVE_KEY = 'dj-legend-jack';
  const START_HP = 8;  // quattro cuori (un punto = mezzo cuore)
  const fresh = () => ({ items: [], shards: [], maxHp: START_HP, smashed: [], taken: [], bosses: [] });
  let save = fresh();
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && Array.isArray(raw.items)) save = Object.assign(fresh(), raw);
    save.maxHp = Math.max(save.maxHp, START_HP + save.shards.length * 2 + save.taken.length * 2);
  } catch (e) { /* niente salvataggio: si parte da zero */ }
  function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* va bene lo stesso */ }
  }
  const hasProgress = () => save.items.length > 0 || save.taken.length > 0;

  /* ================================================================== */
  /* Stato                                                               */
  /* ================================================================== */
  const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const DIRS = ['up', 'down', 'left', 'right'];
  const SIDE_OF = { up: 'n', down: 's', left: 'w', right: 'e' };
  const OPP = { n: 's', s: 'n', w: 'e', e: 'w' };

  const P = { tx: 0, ty: 0, nx: 0, ny: 0, prog: 0, spd: 0, moving: false, x: 0, y: 0, size: 1,
    dir: 'down', hp: save.maxHp, inv: 0, act: null, buf: null, anim: 0, sel: 0, cool: 0, shield: false };
  let room = null;           // stanza corrente
  let state = 'title';       // title | play | fade | msg | pause | dead
  let fade = null;
  let shake = 0;
  let time = 0;
  let msgAge = 0;
  let msgNext = null;
  let winFlash = 0;
  const cleared = new Set(); // stanze dei dungeon già ripulite (in questa visita)
  const keys = { attack: false, power: false, switch: false };
  const held = [];           // direzioni premute, l'ultima vince
  const press = new Set();

  /* ================================================================== */
  /* Griglia                                                             */
  /* ================================================================== */
  function setPix(e) {
    e.x = (e.tx + (e.nx - e.tx) * e.prog) * T;
    e.y = (e.ty + (e.ny - e.ty) * e.prog) * T;
  }
  function place(e, tx, ty) {
    e.tx = e.nx = tx;
    e.ty = e.ny = ty;
    e.prog = 0;
    e.moving = false;
    setPix(e);
  }
  function startMove(e, nx, ny, spd) {
    e.nx = nx;
    e.ny = ny;
    e.prog = 0;
    e.spd = spd;
    e.moving = true;
  }
  // avanza verso la casella di arrivo; true quando ci arriva
  function advance(e, dt) {
    if (!e.moving) return false;
    e.prog += e.spd * dt;
    if (e.prog >= 1) {
      e.tx = e.nx;
      e.ty = e.ny;
      e.prog = 0;
      e.moving = false;
      setPix(e);
      return true;
    }
    setPix(e);
    return false;
  }

  function tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= room.w || ty >= room.h) return null;
    return room.tiles[ty][tx];
  }
  // who: 'player' | 'walk' | 'fly' | 'shot'
  function solid(ch, who) {
    if (ch === null) return true;
    if (ch === '#' || ch === 't' || ch === 'c' || ch === 'b') return true;
    if (ch === 'N') return room.shut;
    if (ch === 'w') return who === 'player' || who === 'walk';
    return false;
  }
  // caselle occupate da un nemico (dove sta e dove sta andando)
  function covers(e, tx, ty) {
    const s = e.size;
    const inA = tx >= e.tx && tx < e.tx + s && ty >= e.ty && ty < e.ty + s;
    const inB = tx >= e.nx && tx < e.nx + s && ty >= e.ny && ty < e.ny + s;
    return inA || inB;
  }
  function canEnter(e, nx, ny, who) {
    const s = e.size || 1;
    for (let y = ny; y < ny + s; y++) {
      for (let x = nx; x < nx + s; x++) {
        if (solid(tileAt(x, y), who)) return false;
        if (e !== P && room.foes.some((f) => f !== e && !f.dead && covers(f, x, y))) return false;
      }
    }
    return true;
  }
  // per proiettili e frecce, che si muovono liberi
  function blockedPx(x, y, w, h) {
    const x0 = Math.floor(x / T), x1 = Math.floor((x + w - 1) / T);
    const y0 = Math.floor(y / T), y1 = Math.floor((y + h - 1) / T);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const ch = tileAt(tx, ty);
        if (ch !== null && solid(ch, 'shot')) return true;
      }
    }
    return false;
  }

  /* ================================================================== */
  /* Stanze                                                              */
  /* ================================================================== */
  function loadRoom(id) {
    const def = ROOMS[id];
    const tiles = def.map.map((r) => r.split(''));
    const r = {
      id, def, th: THEMES[def.theme], tiles, w: tiles[0].length, h: tiles.length,
      foes: [], shots: [], arrows: [], pickups: [], fx: [], shut: false,
      canvas: document.createElement('canvas')
    };
    room = r;
    save.smashed.forEach((k) => {
      const [rid, x, y] = k.split(':');
      if (rid === id) tiles[+y][+x] = '.';
    });
    for (let y = 0; y < r.h; y++) {
      for (let x = 0; x < r.w; x++) {
        if (tiles[y][x] !== 'H') continue;
        tiles[y][x] = '.';
        const key = `${id}:H`;
        if (!save.taken.includes(key)) r.pickups.push({ kind: 'container', key, x: x * T + 4, y: y * T + 4, t: 0 });
      }
    }
    const bossDone = def.reward && save.bosses.includes(id);
    if (!bossDone && !cleared.has(id)) {
      (def.foes || []).forEach(([type, tx, ty]) => r.foes.push(mkFoe(type, tx, ty)));
    }
    if (bossDone && !save.shards.includes(def.reward.ch)) {
      r.pickups.push({ kind: 'shard', ch: def.reward.ch, item: def.reward.item, x: 7.5 * T - 6, y: 5 * T, t: 0 });
    }
    r.shut = def.theme !== 'ow' && r.foes.length > 0;
    r.canvas.width = r.w * T;
    r.canvas.height = r.h * T;
    renderRoom();
    toast(def.name);
    if (r.foes.some((f) => f.boss)) react('boss');
    else if (def.up && !cleared.has(id)) react('dungeon');
  }

  // ---- disegno delle caselle (una volta per stanza, di nuovo quando cambia qualcosa)
  function renderRoom() {
    const g = room.canvas.getContext('2d');
    for (let y = 0; y < room.h; y++) {
      for (let x = 0; x < room.w; x++) drawTile(g, room.tiles[y][x], x, y, room.th);
    }
  }
  // Stile piatto: un colore per superficie, al massimo un tono in più per dare volume
  function drawTile(g, ch, x, y, th) {
    const px = x * T, py = y * T;
    g.fillStyle = th.floor;
    g.fillRect(px, py, T, T);
    g.fillStyle = th.dot;
    g.fillRect(px, py, 1, 1);
    if (ch === 'N' && room.shut) {
      g.fillStyle = th.dark;
      g.fillRect(px, py, T, T);
      g.fillStyle = th.hi;
      g.fillRect(px + 3, py, 2, T);
      g.fillRect(px + 11, py, 2, T);
      return;
    }
    if (ch === '#' || ch === 'c') {
      if (th.hedge) {
        // siepe: un blocco arrotondato, chiaro sopra e scuro sotto
        g.fillStyle = th.wall;
        g.fillRect(px + 1, py, T - 2, T);
        g.fillRect(px, py + 1, T, T - 2);
        g.fillStyle = th.mid;
        g.fillRect(px + 2, py + 1, T - 4, T - 5);
        g.fillRect(px + 1, py + 2, T - 2, T - 7);
      } else {
        // muro del dungeon: blocco pieno con il bordo superiore chiaro
        g.fillStyle = th.wall;
        g.fillRect(px, py, T, T);
        g.fillStyle = th.mid;
        g.fillRect(px, py, T, 3);
        g.fillStyle = th.dark;
        g.fillRect(px, py + T - 1, T, 1);
        g.fillRect(px + T - 1, py, 1, T);
      }
      if (ch === 'c') {
        g.fillStyle = INK;
        g.fillRect(px + 7, py + 3, 2, 4);
        g.fillRect(px + 5, py + 7, 2, 3);
        g.fillRect(px + 8, py + 10, 2, 3);
      }
      return;
    }
    if (ch === 'w') {
      g.fillStyle = th.water;
      g.fillRect(px, py, T, T);
      g.fillStyle = th.waterHi;
      g.fillRect(px + ((x + y) % 2 ? 3 : 9), py + 7, 4, 1);
      return;
    }
    if (ch === 'b') {
      g.fillStyle = INK;
      g.fillRect(px + 3, py + 2, 10, 12);
      g.fillRect(px + 2, py + 3, 12, 10);
      g.fillStyle = '#3f9a4f';
      g.fillRect(px + 4, py + 3, 8, 10);
      g.fillRect(px + 3, py + 4, 10, 8);
      return;
    }
    if (ch === 't') {
      g.fillStyle = INK;
      g.fillRect(px + 3, py + 2, 10, 13);
      g.fillStyle = th.stone;
      g.fillRect(px + 4, py + 3, 8, 11);
      g.fillStyle = INK;
      g.fillRect(px + 5, py + 7, 2, 2);
      g.fillRect(px + 9, py + 7, 2, 2);
      return;
    }
    if (ch === 'S' || ch === 'U') {
      g.fillStyle = INK;
      g.fillRect(px + 2, py + 2, 12, 12);
      g.fillStyle = ch === 'S' ? '#5c6b61' : th.stone;
      for (let i = 0; i < 3; i++) {
        const w = ch === 'S' ? 10 - i * 4 : 2 + i * 4;
        g.fillRect(px + 8 - w / 2, py + 3 + i * 4, w, 2);
      }
    }
  }

  /* ================================================================== */
  /* Nemici                                                              */
  /* ================================================================== */
  const spriteCache = {};
  function foeSprite(key, rows, pal) {
    if (!spriteCache[key]) spriteCache[key] = sprite(rows, pal);
    return spriteCache[key];
  }

  const BOSS_HP = 6;
  function mkFoe(type, tx, ty) {
    const e = { type, size: 1, hp: 2, t: rnd(0.4, 1.4), dir: pick(DIRS), hurt: 0, st: 0, state: 'rest',
      boss: false, inv: false, th: room.def.theme, tx: 0, ty: 0, nx: 0, ny: 0, prog: 0, spd: 0, moving: false, x: 0, y: 0 };
    if (type === 'bat') e.hp = 1;
    if (type === 'spit') { e.hp = 2; e.t = rnd(1.5, 2.5); }
    if (type === 'golem' || type === 'spore' || type === 'wisp') {
      e.boss = true;
      e.size = 2;
      e.hp = BOSS_HP;
      e.st = 2.5;
      e.state = type === 'golem' ? 'walk' : type === 'wisp' ? 'show' : 'idle';
      e.home = tx;
      e.sp = 6;
    }
    place(e, tx, ty);
    return e;
  }
  const body = (e) => (e.boss ? { x: e.x + 4, y: e.y + 4, w: 24, h: 24 } : { x: e.x + 3, y: e.y + 3, w: 10, h: 10 });
  const pbody = () => ({ x: P.x + 4, y: P.y + 4, w: 8, h: 10 });
  const center = (e) => [e.x + e.size * 8, e.y + e.size * 8];
  const pcenter = () => [P.x + 8, P.y + 9];

  function towardDir(e) {
    const [ex, ey] = center(e), [px, py] = pcenter();
    const dx = px - ex, dy = py - ey;
    return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  }
  function otherAxisDir(e) {
    const [ex, ey] = center(e), [px, py] = pcenter();
    const dx = px - ex, dy = py - ey;
    return Math.abs(dx) > Math.abs(dy) ? (dy < 0 ? 'up' : 'down') : (dx < 0 ? 'left' : 'right');
  }
  // prova a fare un passo; restituisce true se è partito
  function tryStep(e, dir, spd, who) {
    const d = DIRV[dir];
    if (!canEnter(e, e.tx + d[0], e.ty + d[1], who)) return false;
    e.dir = dir;
    startMove(e, e.tx + d[0], e.ty + d[1], spd);
    return true;
  }
  function shootAt(e, speed, color, off) {
    const [ex, ey] = center(e), [px, py] = pcenter();
    const a = Math.atan2(py - ey, px - ex) + (off || 0);
    room.shots.push({ x: ex - 3, y: ey - 3, w: 6, h: 6, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, c: color, life: 5 });
  }

  function updFoe(e, dt) {
    if (e.hurt > 0) e.hurt -= dt;
    const who = e.type === 'bat' || e.type === 'wisp' ? 'fly' : 'walk';
    if (e.moving) {
      advance(e, dt);
      if (e.type === 'golem' && e.state === 'charge' && !e.moving) {
        if (!tryStep(e, e.dir, 7, who)) { e.state = 'stun'; e.st = 1.8; shake = 0.25; beep(70, 0.2, 'square'); }
      }
      if (e.type === 'bug' && !e.moving) {
        // arrivato: di solito prosegue, ogni tanto gira (a volte verso Jack)
        if (Math.random() < 0.3) e.dir = Math.random() < 0.5 ? towardDir(e) : pick(DIRS);
        if (!tryStep(e, e.dir, 2.2, who)) e.t = 0;
      }
      return;
    }
    e.t -= dt;
    switch (e.type) {
      case 'blob':
        if (e.t <= 0) {
          e.t = rnd(0.8, 1.6);
          tryStep(e, Math.random() < 0.5 ? towardDir(e) : pick(DIRS), 4, who);
        }
        break;
      case 'bug':
        if (e.t <= 0) {
          e.t = rnd(0.3, 0.8);
          const dirs = DIRS.slice().sort(() => Math.random() - 0.5);
          for (const d of dirs) if (tryStep(e, d, 2.2, who)) break;
        }
        break;
      case 'bat':
        if (e.t <= 0) {
          if (Math.random() < 0.3) { e.t = rnd(0.5, 1.0); break; }
          e.t = rnd(0.05, 0.25);
          tryStep(e, Math.random() < 0.35 ? towardDir(e) : pick(DIRS), 3, who);
        }
        break;
      case 'spit':
        if (e.t <= 0) { e.t = rnd(2.8, 3.8); shootAt(e, 60, '#ff4fd8'); beep(520, 0.03, 'square'); }
        break;
      case 'golem':
        e.st -= dt;
        if (e.state === 'walk') {
          if (e.st <= 0) { e.state = 'wind'; e.st = 0.9; e.dir = towardDir(e); beep(110, 0.2, 'sawtooth'); break; }
          if (e.t <= 0) {
            e.t = 0.25;
            if (!tryStep(e, towardDir(e), 1.6, who)) tryStep(e, otherAxisDir(e), 1.6, who);
          }
        } else if (e.state === 'wind') {
          if (e.st <= 0) {
            e.state = 'charge';
            if (!tryStep(e, e.dir, 7, who)) { e.state = 'walk'; e.st = 2; }
          }
        } else if (e.state === 'stun' && e.st <= 0) {
          e.state = 'walk';
          e.st = rnd(3, 4.2);
        }
        break;
      case 'spore':
        e.st -= dt;
        if (e.t <= 0) {
          // avanti e indietro lungo la sua fila
          e.t = 0.6;
          if (!e.dirX || e.tx <= e.home - 3) e.dirX = 1;
          else if (e.tx >= e.home + 3) e.dirX = -1;
          if (!tryStep(e, e.dirX > 0 ? 'right' : 'left', 1, who)) e.dirX = -e.dirX;
        }
        if (e.st <= 0) {
          e.st = 3.2;
          e.cross = !e.cross;
          const [ex, ey] = center(e);
          for (let i = 0; i < 4; i++) {
            const a = i * Math.PI / 2 + (e.cross ? Math.PI / 4 : 0);
            room.shots.push({ x: ex - 3, y: ey - 3, w: 6, h: 6, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50, c: '#c8ff5a', life: 5 });
          }
          beep(300, 0.06, 'triangle');
        }
        e.sp -= dt;
        if (e.sp <= 0) {
          e.sp = 9;
          if (room.foes.filter((f) => f.type === 'blob' && !f.dead).length < 2) {
            const b = mkFoe('blob', e.tx, e.ty + 2);
            if (canEnter(b, b.tx, b.ty, 'walk')) room.foes.push(b);
          }
        }
        break;
      case 'wisp':
        e.st -= dt;
        if (e.state === 'show') {
          e.inv = false;
          if (!e.shot && e.st < 1.6) {
            e.shot = true;
            shootAt(e, 70, '#9EE4FF');
            beep(880, 0.05, 'triangle');
          }
          if (e.st <= 0) { e.state = 'fade'; e.st = 0.4; e.inv = true; }
        } else if (e.state === 'fade' && e.st <= 0) {
          e.state = 'gone';
          e.st = 0.6;
          for (let i = 0; i < 40; i++) {
            const nx = Math.floor(rnd(1, room.w - 2)), ny = Math.floor(rnd(1, room.h - 3));
            if (Math.abs(nx - P.tx) + Math.abs(ny - P.ty) >= 5 && canEnter(e, nx, ny, 'fly')) { place(e, nx, ny); break; }
          }
        } else if (e.state === 'gone' && e.st <= 0) {
          e.state = 'appear';
          e.st = 0.4;
        } else if (e.state === 'appear' && e.st <= 0) {
          e.state = 'show';
          e.st = 3.2;
          e.shot = false;
        }
        break;
      default:
        break;
    }
  }

  function hurtFoe(e, dmg) {
    if (e.hurt > 0 || e.inv || e.dead) return;
    e.hp -= dmg;
    e.hurt = 0.35;
    beep(e.boss ? 160 : 260, 0.05, 'square');
    // spinta di una casella all'indietro
    if (!e.boss && e.hp > 0 && !e.moving) {
      const d = DIRV[P.dir];
      if (canEnter(e, e.tx + d[0], e.ty + d[1], e.type === 'bat' ? 'fly' : 'walk')) startMove(e, e.tx + d[0], e.ty + d[1], 9);
    }
    if (e.hp <= 0) killFoe(e);
    else if (e.boss) react('bossHit');
  }
  function killFoe(e) {
    e.dead = true;
    const [ex, ey] = center(e);
    poof(ex, ey, e.boss ? 24 : 10, e.boss ? '#ffffff' : '#B8F23A');
    if (e.boss) {
      shake = 0.4;
      save.bosses.push(room.id);
      writeSave();
      const rw = room.def.reward;
      room.pickups.push({ kind: 'shard', ch: rw.ch, item: rw.item, x: 7.5 * T - 6, y: 5 * T, t: 0 });
      const a = window.audioEngine;
      if (a && a.playWin) a.playWin();
      room.foes.forEach((f) => { if (f !== e && !f.dead) { f.dead = true; poof(...center(f), 6, '#ffffff'); } });
      react('bossDown');
    } else {
      beep(420, 0.06, 'triangle');
      if (Math.random() < (P.hp < save.maxHp ? 0.45 : 0.2)) room.pickups.push({ kind: 'heart', x: ex - 4, y: ey - 4, t: 0 });
      react('kill');
    }
  }

  /* ================================================================== */
  /* Jack                                                                */
  /* ================================================================== */
  function hurtPlayer(d) {
    if (P.inv > 0 || state !== 'play') return;
    P.hp -= d;
    P.inv = 1.5;
    shake = 0.12;
    beep(140, 0.12, 'square');
    if (P.hp <= 0) { gameOver(); return; }
    react(P.hp <= 2 ? 'low' : 'hurt');
  }

  const frontTile = () => { const d = DIRV[P.dir]; return [P.tx + d[0], P.ty + d[1]]; };
  const tileRect = (tx, ty) => ({ x: tx * T + 1, y: ty * T + 1, w: T - 2, h: T - 2 });
  function hitTiles(list, dmg, withCracks) {
    room.foes.forEach((e) => {
      if (e.dead) return;
      if (list.some(([tx, ty]) => overlap(tileRect(tx, ty), body(e)))) hurtFoe(e, dmg);
    });
    let changed = false;
    list.forEach(([tx, ty]) => {
      const ch = tileAt(tx, ty);
      if (ch !== 'b' && !(withCracks && ch === 'c')) return;
      room.tiles[ty][tx] = '.';
      changed = true;
      poof(tx * T + 8, ty * T + 8, 8, ch === 'b' ? '#7CFF4F' : room.th.hi);
      if (ch === 'c') {
        save.smashed.push(`${room.id}:${tx}:${ty}`);
        writeSave();
        if (Math.random() < 0.5) room.pickups.push({ kind: 'heart', x: tx * T + 4, y: ty * T + 4, t: 0 });
      } else if (Math.random() < 0.2) {
        room.pickups.push({ kind: 'heart', x: tx * T + 4, y: ty * T + 4, t: 0 });
      }
    });
    if (changed) renderRoom();
  }
  function hammerTiles() {
    const [fx, fy] = frontTile();
    const d = DIRV[P.dir];
    return [[fx, fy], [fx + d[1], fy + d[0]], [fx - d[1], fy - d[0]]];
  }

  function useAction(kind) {
    const item = save.items[P.sel];
    if (kind === 'attack') {
      P.act = { kind: 'pencil', t: 0, dur: 0.22, done: false };
      beep(330, 0.04, 'sawtooth');
    } else if (kind === 'power' && item && P.cool <= 0) {
      if (item === 'bow' && room.arrows.length < 2) {
        const d = DIRV[P.dir];
        const [cx, cy] = pcenter();
        room.arrows.push({ x: cx - 4 + d[0] * 6, y: cy - 4 + d[1] * 6, w: 8, h: 8, vx: d[0] * 200, vy: d[1] * 200, dir: P.dir });
        P.act = { kind: 'bow', t: 0, dur: 0.16 };
        P.cool = 0.3;
        beep(900, 0.04, 'triangle');
      } else if (item === 'hammer') {
        P.act = { kind: 'hammer', t: 0, dur: 0.34, done: false };
        P.cool = 0.4;
      }
    }
  }

  function updPlayer(dt) {
    if (P.inv > 0) P.inv -= dt;
    if (P.cool > 0) P.cool -= dt;
    if (press.has('switch') && save.items.length > 1) {
      P.sel = (P.sel + 1) % save.items.length;
      beep(700, 0.04, 'square');
    }
    if (press.has('attack')) P.buf = 'attack';
    else if (press.has('power') && save.items[P.sel] !== 'shield') P.buf = 'power';

    // in cammino: si finisce il passo, i tasti restano in memoria
    if (P.moving) {
      P.anim += dt;
      if (!advance(P, dt)) return;
      if (arrived()) return;
    }

    // colpo in corso
    if (P.act) {
      const a = P.act;
      a.t += dt;
      if (a.kind === 'pencil' && !a.done && a.t > 0.05) { a.done = true; hitTiles([frontTile()], 1, false); }
      if (a.kind === 'hammer' && !a.done && a.t >= 0.13) {
        a.done = true;
        hitTiles(hammerTiles(), 2, true);
        shake = 0.18;
        beep(90, 0.12, 'square');
        const [fx, fy] = frontTile();
        poof(fx * T + 8, fy * T + 8, 6, '#ffffff');
      }
      if (a.t >= a.dur) P.act = null;
      return;
    }
    if (P.buf) { const b = P.buf; P.buf = null; useAction(b); if (P.act) return; }

    P.shield = save.items[P.sel] === 'shield' && keys.power;
    const dir = held[held.length - 1];
    if (!dir) return;
    if (!P.shield) P.dir = dir;
    const d = DIRV[dir];
    const nx = P.tx + d[0], ny = P.ty + d[1];
    if (tileAt(nx, ny) === null) { exitRoom(SIDE_OF[dir]); return; }
    if (canEnter(P, nx, ny, 'player')) startMove(P, nx, ny, P.shield ? 3.5 : 6.5);
  }
  // arrivato su una casella: scale
  function arrived() {
    const under = tileAt(P.tx, P.ty);
    if (under === 'S' && room.def.stairs) { takeStairs(room.def.stairs, 'U', -1); return true; }
    if (under === 'U' && room.def.up) { takeStairs(room.def.up, 'S', 1); return true; }
    return false;
  }

  /* ================================================================== */
  /* Passaggi tra stanze                                                 */
  /* ================================================================== */
  function exitRoom(side) {
    const to = room.def.exits && room.def.exits[side];
    if (to) goTo(to, () => placeAtEdge(OPP[side]));
  }
  // entra dal lato indicato: cerca l'apertura su quel bordo della nuova stanza
  function placeAtEdge(side) {
    const open = (ch) => ch !== '#' && ch !== 't' && ch !== 'c' && ch !== 'b' && ch !== 'w';
    const cells = [];
    if (side === 'n' || side === 's') {
      const y = side === 'n' ? 0 : room.h - 1;
      for (let x = 0; x < room.w; x++) if (open(room.tiles[y][x])) cells.push(x);
      const col = cells.length ? cells[Math.floor((cells.length - 1) / 2)] : Math.floor(room.w / 2);
      place(P, col, side === 'n' ? 1 : room.h - 2);
      P.dir = side === 'n' ? 'down' : 'up';
    } else {
      const x = side === 'w' ? 0 : room.w - 1;
      for (let y = 0; y < room.h; y++) if (open(room.tiles[y][x])) cells.push(y);
      const row = cells.length ? cells[Math.floor(cells.length / 2)] : Math.floor(room.h / 2);
      place(P, side === 'w' ? 1 : room.w - 2, row);
      P.dir = side === 'w' ? 'right' : 'left';
    }
  }
  function takeStairs(to, mark, dy) {
    beep(300, 0.08, 'triangle');
    goTo(to, () => {
      for (let y = 0; y < room.h; y++) {
        for (let x = 0; x < room.w; x++) {
          if (room.tiles[y][x] === mark) { place(P, x, y + dy); P.dir = dy < 0 ? 'up' : 'down'; }
        }
      }
    });
  }
  function goTo(id, placeFn) {
    state = 'fade';
    fade = { t: 0, mid: false, fn: () => { loadRoom(id); placeFn(); P.inv = Math.max(P.inv, 0.8); P.act = null; P.buf = null; } };
  }

  /* ================================================================== */
  /* L'avatar di Jack accanto allo schermo                               */
  /* ================================================================== */
  let avatar = null;
  let lastReact = 0;
  const LINES = {
    hello: ['Ciao! Ti faccio da guida: premi Gioca.'],
    start: ['Andiamo! Recuperiamo i tre canali.', 'Tre dungeon: a nord, a ovest e a est.'],
    dungeon: ['Qui sotto fa buio… stai attento.', 'Un dungeon! Il canale è in fondo.'],
    boss: ['Eccolo, il boss! Ce la fai.', 'Attento ai suoi colpi!'],
    bossHit: ['Così!', 'Colpito!', 'Ancora qualche colpo!'],
    hurt: ['Ahia!', 'Ouch, attento!', 'Quello ha fatto male.'],
    low: ['Cerca un cuore, sei quasi a zero!'],
    kill: ['Preso!', 'Uno in meno.', 'Bel colpo!'],
    bossDown: ['Boss sconfitto! Prendi il canale.'],
    bow: ['L’arco! Ora colpisci da lontano.'],
    hammer: ['Il martello! Spacca i blocchi crepati.'],
    shield: ['Lo scudo! Tienilo alzato contro i colpi.'],
    heart: ['Un cuore in più, grande!'],
    dead: ['Niente paura, si riparte.'],
    win: ['Ce l’hai fatta! R + G + B = luce bianca!']
  };
  // le battute frequenti (colpi, nemici battuti) non coprono quelle importanti
  const PRIORITY = { kill: 0, bossHit: 0, hurt: 1, low: 2, dungeon: 2, boss: 3, start: 3, hello: 3,
    bossDown: 4, bow: 4, hammer: 4, shield: 4, heart: 4, dead: 4, win: 5 };
  function react(kind) {
    if (!avatar || !isOpen) return;
    const now = performance.now();
    const p = PRIORITY[kind] || 0;
    if (p === 0 && (now - lastReact < 2500 || Math.random() < 0.5)) return;
    if (p === 1 && now - lastReact < 1500) return;
    lastReact = now;
    try {
      if (kind === 'hurt' || kind === 'low') avatar.surprise(0.6);
      else if (kind === 'dead') avatar.startAntic('grimace');
      else if (kind === 'boss' || kind === 'dungeon') avatar.startAntic('doubt');
      else avatar.hopVel = 0.05;
      avatar.say(pick(LINES[kind]), { autoHide: 3400, quiet: true });
    } catch (e) { /* l'avatar è un di più: il gioco va avanti lo stesso */ }
  }

  /* ================================================================== */
  /* Schermate e messaggi                                                */
  /* ================================================================== */
  let ov = null;   // schermata aperta: testi in italiano, tradotti al volo
  const tr = (t) => (Array.isArray(t) ? t.map(say).join(' ') : say(t));
  function paintOverlay() {
    if (!ov) return;
    ovTitle.textContent = tr(ov.title);
    ovText.textContent = tr(ov.text);
    btnMain.textContent = tr(ov.main);
    btnSec.hidden = !ov.sec;
    if (ov.sec) btnSec.textContent = tr(ov.sec);
  }
  function showOverlay(o) {
    ov = o;
    paintOverlay();
    overlay.hidden = false;
    if (isOpen) requestAnimationFrame(() => btnMain.focus({ preventScroll: true }));
  }
  function hideOverlay() {
    overlay.hidden = true;
    ov = null;
  }
  btnMain.addEventListener('click', () => { if (ov && ov.onMain) ov.onMain(); });
  btnSec.addEventListener('click', () => { if (ov && ov.onSec) ov.onSec(); });
  window.addEventListener('dj-lang', paintOverlay);

  let toastTimer = 0;
  let lastToast = '';
  function toast(text) {
    if (!toastEl || text === lastToast) return;
    lastToast = text;
    toastEl.textContent = say(text);
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 1700);
  }

  function showMsg(title, text, next) {
    state = 'msg';
    msgAge = 0;
    msgNext = next || null;
    clearKeys();
    showOverlay({ title, text, main: '▶ Continua', onMain: closeMsg });
  }
  function closeMsg() {
    hideOverlay();
    state = 'play';
    canvas.focus({ preventScroll: true });
    const n = msgNext;
    msgNext = null;
    if (n) n();
  }
  function titleScreen() {
    state = 'title';
    showOverlay({
      title: 'The Legend of Jack',
      text: 'Recupera i tre canali R, G e B nascosti nei dungeon a nord, a ovest e a est della Radura.',
      main: hasProgress() ? '▶ Continua' : '▶ Gioca', onMain: begin,
      sec: hasProgress() ? 'Nuova partita' : null, onSec: newGame
    });
  }
  function begin() {
    hideOverlay();
    state = 'play';
    P.hp = save.maxHp;
    P.sel = Math.min(P.sel, Math.max(0, save.items.length - 1));
    canvas.focus({ preventScroll: true });
    const a = window.audioEngine;
    if (a && a.ensureContext) a.ensureContext();
    react('start');
  }
  function resume() {
    hideOverlay();
    state = 'play';
    canvas.focus({ preventScroll: true });
  }
  function pause() {
    if (state !== 'play' && state !== 'fade') return;
    if (state === 'fade') { fade.fn(); fade = null; }
    state = 'pause';
    clearKeys();
    showOverlay({ title: 'Pausa', text: 'Il gioco ti aspetta qui.', main: '▶ Continua', onMain: resume, sec: 'Esci dal gioco', onSec: closeWindow });
  }
  function gameOver() {
    state = 'dead';
    clearKeys();
    react('dead');
    showOverlay({ title: 'Game over', text: 'Jack si è perso. Si riparte dalla Radura, con i poteri che hai già.',
      main: '↺ Riprova', onMain: respawn, sec: 'Esci dal gioco', onSec: closeWindow });
  }
  function respawn() {
    hideOverlay();
    cleared.clear();
    lastToast = '';
    loadRoom('start');
    place(P, 11, 9);
    P.dir = 'down';
    P.hp = save.maxHp;
    P.inv = 1;
    P.act = null;
    P.buf = null;
    state = 'play';
    canvas.focus({ preventScroll: true });
  }
  function newGame() {
    save = fresh();
    writeSave();
    P.sel = 0;
    respawn();
    react('start');
  }

  /* ================================================================== */
  /* Oggetti raccolti                                                    */
  /* ================================================================== */
  function collect(pk) {
    pk.done = true;
    if (pk.kind === 'heart') {
      P.hp = Math.min(save.maxHp, P.hp + 2);
      beep(990, 0.05, 'triangle');
      return;
    }
    if (pk.kind === 'container') {
      save.taken.push(pk.key);
      save.maxHp += 2;
      P.hp = save.maxHp;
      writeSave();
      beep(1200, 0.08, 'triangle');
      react('heart');
      showMsg('Un cuore in più!', 'La tua vita massima è aumentata.');
      return;
    }
    if (pk.kind === 'shard') {
      if (!save.shards.includes(pk.ch)) save.shards.push(pk.ch);
      if (!save.items.includes(pk.item)) save.items.push(pk.item);
      save.maxHp += 2;
      P.hp = save.maxHp;
      P.sel = save.items.indexOf(pk.item);
      writeSave();
      const a = window.audioEngine;
      if (a && a.playMelodyFanfare) a.playMelodyFanfare();
      react(pk.item);
      const [title, text] = REWARD_TEXT[pk.item];
      const lines = save.items.length > 1 ? [text, 'Q (o ⇄) cambia potere.'] : [text];
      const done = ['r', 'g', 'b'].every((c) => save.shards.includes(c));
      showMsg(title, lines, done ? () => {
        winFlash = 1.2;
        react('win');
        showMsg('R + G + B = luce bianca', 'Hai recuperato tutti e tre i canali: il segnale è tornato. Grazie per aver giocato!');
      } : null);
    }
  }

  function poof(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(30, 90);
      room.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: rnd(0.25, 0.45), c: color });
    }
  }

  /* ================================================================== */
  /* Aggiornamento                                                       */
  /* ================================================================== */
  function update(dt) {
    time += dt;
    if (shake > 0) shake -= dt;
    if (winFlash > 0) winFlash -= dt;
    if (state === 'msg') msgAge += dt;
    if (state === 'fade') {
      fade.t += dt;
      if (!fade.mid && fade.t >= 0.18) { fade.mid = true; fade.fn(); }
      if (fade.t >= 0.36) { fade = null; state = 'play'; }
      return;
    }
    if (state !== 'play') return;

    updPlayer(dt);
    if (state !== 'play') { press.clear(); return; }

    const pb = pbody();
    const [pcx, pcy] = pcenter();
    const face = DIRV[P.dir];
    room.foes.forEach((e) => {
      if (e.dead) return;
      updFoe(e, dt);
      if (e.inv || e.state === 'gone') return;
      if (!overlap(pb, body(e))) return;
      const [ex, ey] = center(e);
      const front = (ex - pcx) * face[0] + (ey - pcy) * face[1] > 0;
      if (P.shield && front) {
        if (!e.boss && !e.moving && canEnter(e, e.tx + face[0], e.ty + face[1], 'walk')) startMove(e, e.tx + face[0], e.ty + face[1], 9);
        if (P.inv <= 0) { P.inv = 0.4; beep(1400, 0.03, 'square'); }
      } else {
        hurtPlayer(1);
      }
    });
    room.foes = room.foes.filter((e) => !e.dead);
    if (room.shut && room.foes.length === 0) {
      room.shut = false;
      renderRoom();
      beep(660, 0.08, 'triangle');
      setTimeout(() => beep(990, 0.1, 'triangle'), 90);
    }
    if (room.def.theme !== 'ow' && room.foes.length === 0) cleared.add(room.id);

    // proiettili nemici
    room.shots.forEach((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (blockedPx(s.x + 1, s.y + 1, 4, 4)) s.life = 0;
      if (s.life > 0 && overlap(s, pb)) {
        s.life = 0;
        const coming = s.vx * face[0] + s.vy * face[1] < 0;
        if (P.shield && coming) { beep(1500, 0.03, 'square'); poof(s.x + 3, s.y + 3, 4, '#ffffff'); }
        else hurtPlayer(1);
      }
    });
    room.shots = room.shots.filter((s) => s.life > 0);

    // frecce
    room.arrows.forEach((a) => {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (blockedPx(a.x + 2, a.y + 2, 4, 4) || a.x < -16 || a.y < -16 || a.x > room.w * T || a.y > room.h * T) {
        a.dead = true;
        poof(a.x + 4, a.y + 4, 3, '#eef5e6');
        return;
      }
      room.foes.forEach((e) => {
        if (!a.dead && !e.dead && !e.inv && overlap(a, body(e))) { a.dead = true; hurtFoe(e, 1); }
      });
    });
    room.arrows = room.arrows.filter((a) => !a.dead);

    room.pickups.forEach((pk) => {
      pk.t += dt;
      if (pk.kind === 'heart' && pk.t > 10) pk.done = true;
      const box = pk.kind === 'shard' ? { x: pk.x, y: pk.y, w: 12, h: 12 } : { x: pk.x, y: pk.y, w: 8, h: 8 };
      if (!pk.done && state === 'play' && overlap(pb, box)) collect(pk);
    });
    room.pickups = room.pickups.filter((pk) => !pk.done);

    room.fx.forEach((f) => { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.9; f.vy *= 0.9; });
    room.fx = room.fx.filter((f) => f.t < f.life);
    press.clear();
  }

  /* ================================================================== */
  /* Disegno                                                             */
  /* ================================================================== */
  function drawHud() {
    ctx.fillStyle = '#06140C';
    ctx.fillRect(0, 0, W, HUD);
    ctx.fillStyle = '#B8F23A';
    ctx.fillRect(0, HUD - 2, W, 1);
    const n = save.maxHp / 2;
    for (let i = 0; i < n; i++) {
      const x = 8 + (i % 8) * 9, y = 7 + Math.floor(i / 8) * 9;
      const v = P.hp - i * 2;
      if (v >= 2) ctx.drawImage(SPR.heart, x, y);
      else {
        ctx.drawImage(SPR.heartEmpty, x, y);
        if (v === 1) ctx.drawImage(SPR.heart, 0, 0, 4, 7, x, y, 4, 7);
      }
    }
    ['r', 'g', 'b'].forEach((c, i) => {
      ctx.drawImage(save.shards.includes(c) ? SPR.gem[c] : SPR.gem.off, 104 + i * 16, 10);
    });
    const bx = W - 30, by = 5;
    ctx.fillStyle = '#B8F23A';
    ctx.fillRect(bx - 1, by - 1, 22, 22);
    ctx.fillStyle = '#0b2016';
    ctx.fillRect(bx, by, 20, 20);
    const cur = save.items[P.sel];
    if (cur) {
      const ic = ITEM_ICON[cur];
      ctx.drawImage(ic, bx + Math.floor((20 - ic.width) / 2), by + Math.floor((20 - ic.height) / 2));
    }
    let j = 0;
    save.items.forEach((it, i) => {
      if (i === P.sel) return;
      const ic = ITEM_ICON[it];
      ctx.globalAlpha = 0.45;
      ctx.drawImage(ic, bx - 16 - j * 15, by + Math.floor((20 - ic.height) / 2));
      ctx.globalAlpha = 1;
      j++;
    });
  }

  function drawPlayer() {
    if (P.inv > 0 && state === 'play' && Math.floor(P.inv * 20) % 2) return;
    const x = Math.round(P.x), y = Math.round(P.y);
    const fr = P.moving ? Math.floor(P.anim * 9) % 2 : 0;
    const a = P.act;
    if (P.shield && P.dir === 'up') ctx.drawImage(SPR.shield, x + 3, y + 1);
    if (a && a.kind === 'pencil' && P.dir === 'up') ctx.drawImage(SPR.pencilDir.up, x + 6, y - 9);
    ctx.drawImage(JACK[P.dir][fr], x, y);
    if (a && a.kind === 'pencil') {
      const s = SPR.pencilDir[P.dir];
      if (P.dir === 'down') ctx.drawImage(s, x + 5, y + 13);
      if (P.dir === 'left') ctx.drawImage(s, x - 9, y + 8);
      if (P.dir === 'right') ctx.drawImage(s, x + 13, y + 8);
    }
    if (a && a.kind === 'hammer') {
      const s = SPR.hammerDir[P.dir];
      const lift = a.t < 0.13;
      const d = DIRV[P.dir];
      if (lift) ctx.drawImage(SPR.hammer, x + 3, y - 8);
      else ctx.drawImage(s, Math.round(x + 8 + d[0] * 12 - s.width / 2), Math.round(y + 10 + d[1] * 12 - s.height / 2));
    }
    if (a && a.kind === 'bow') {
      const s = SPR.bowDir[P.dir];
      const d = DIRV[P.dir];
      ctx.drawImage(s, Math.round(x + 8 + d[0] * 9 - s.width / 2), Math.round(y + 10 + d[1] * 9 - s.height / 2));
    }
    if (P.shield && P.dir !== 'up') {
      if (P.dir === 'down') ctx.drawImage(SPR.shield, x + 3, y + 6);
      if (P.dir === 'left') ctx.drawImage(SPR.shield, x - 3, y + 4);
      if (P.dir === 'right') ctx.drawImage(SPR.shield, x + 9, y + 4);
    }
  }

  function drawFoe(e) {
    if (e.hurt > 0 && Math.floor(e.hurt * 30) % 2) return;
    const th = THEMES[e.th];
    const x = Math.round(e.x), y = Math.round(e.y);
    const k = INK;
    switch (e.type) {
      case 'blob': {
        const s = foeSprite('blob' + e.th, S_BLOB, { k, m: th.blob[0], l: th.blob[0], w: '#ffffff' });
        if (e.moving) ctx.drawImage(s, x + 1, y - 3, 14, 18);
        else ctx.drawImage(s, x - 1, y + 1, 18, 15);
        break;
      }
      case 'bug': {
        const base = foeSprite('bug', S_BUG, { k, m: '#e0a030', l: '#e0a030', w: '#ffffff' });
        const q = { down: 0, left: 1, up: 2, right: 3 }[e.dir];
        const key = 'bug' + q;
        if (!spriteCache[key]) spriteCache[key] = rot(base, q);
        ctx.drawImage(spriteCache[key], x, y);
        break;
      }
      case 'bat': {
        const pal = { k, m: '#7a5cc4', w: '#ffffff' };
        const s = Math.floor(time * 8 + e.tx) % 2 ? foeSprite('batA', S_BAT_A, pal) : foeSprite('batB', S_BAT_B, pal);
        ctx.drawImage(s, x, y);
        break;
      }
      case 'spit': {
        const s = foeSprite('spit', S_SPIT, { k, m: '#c04a8a', l: '#c04a8a', w: '#ffffff', d: '#2E5E3E', f: '#7CFF4F' });
        ctx.drawImage(s, x, y + (e.t < 0.4 ? -1 : 0));
        break;
      }
      case 'golem': {
        const s = foeSprite('golem', S_GOLEM, { k, m: '#a33a2a', l: '#a33a2a', d: '#a33a2a', w: '#fff7b0' });
        const jx = e.state === 'wind' ? Math.round(Math.sin(time * 60) * 2) : 0;
        ctx.drawImage(s, x + jx, y, 32, 32);
        if (e.state === 'stun') {
          ctx.fillStyle = '#fff7b0';
          for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(x + 16 + Math.cos(time * 6 + i * 2.1) * 12), Math.round(y - 2 + Math.sin(time * 6 + i * 2.1) * 3), 2, 2);
        }
        break;
      }
      case 'spore': {
        const s = foeSprite('spore', S_SPIT, { k, m: '#5fa83a', l: '#5fa83a', w: '#fff7d6', d: '#1b4a2a', f: '#B8F23A' });
        ctx.drawImage(s, x, y, 32, 32);
        break;
      }
      case 'wisp': {
        if (e.state === 'gone') break;
        const pal = { k, m: '#4FC3F7', w: '#ffffff' };
        const s = Math.floor(time * 6) % 2 ? foeSprite('wispA', S_BAT_A, pal) : foeSprite('wispB', S_BAT_B, pal);
        const a = e.state === 'fade' ? e.st / 0.4 : e.state === 'appear' ? 1 - e.st / 0.4 : 1;
        ctx.globalAlpha = clamp(a, 0, 1) * (0.85 + Math.sin(time * 20) * 0.15);
        ctx.drawImage(s, x, y + Math.round(Math.sin(time * 3) * 2), 32, 32);
        ctx.globalAlpha = 1;
        break;
      }
      default:
        break;
    }
    if (e.boss && e.state !== 'gone') {
      const w = 26, f = clamp(e.hp / BOSS_HP, 0, 1);
      ctx.fillStyle = INK;
      ctx.fillRect(x + 3, y - 6, w + 2, 4);
      ctx.fillStyle = '#ff4a5a';
      ctx.fillRect(x + 4, y - 5, Math.round(w * f), 2);
    }
  }

  function drawPickup(pk) {
    const bob = Math.round(Math.sin(pk.t * 4) * 2);
    const x = Math.round(pk.x), y = Math.round(pk.y) + bob;
    if (pk.kind === 'heart') {
      if (pk.t > 7 && Math.floor(pk.t * 10) % 2) return;
      ctx.drawImage(SPR.heart, x, y);
    } else if (pk.kind === 'container') {
      ctx.drawImage(SPR.heart, x - 3, y - 3, 14, 14);
      if (Math.floor(pk.t * 3) % 2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 10, y - 4, 2, 2); }
    } else if (pk.kind === 'shard') {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x - 4, y - 4, 20, 20);
      ctx.drawImage(SPR.gem[pk.ch], x, y);
      const ic = ITEM_ICON[pk.item];
      ctx.drawImage(ic, x + 6 - Math.floor(ic.width / 2), y - 16);
    }
  }

  function draw() {
    ctx.imageSmoothingEnabled = false;
    drawHud();
    if (!room) return;
    const vw = W, vh = VH * T;
    let cx = clamp(Math.round(P.x + 8 - vw / 2), 0, Math.max(0, room.w * T - vw));
    let cy = clamp(Math.round(P.y + 8 - vh / 2), 0, Math.max(0, room.h * T - vh));
    if (shake > 0) { cx += Math.round(rnd(-2, 2)); cy += Math.round(rnd(-2, 2)); }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, HUD, vw, vh);
    ctx.clip();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, HUD, vw, vh);
    ctx.translate(-cx, HUD - cy);
    ctx.drawImage(room.canvas, 0, 0);
    room.pickups.forEach(drawPickup);
    const list = room.foes.slice().sort((a, b) => (a.y + a.size * T) - (b.y + b.size * T));
    let drawn = false;
    list.forEach((e) => {
      if (!drawn && e.y + e.size * T > P.y + T) { drawPlayer(); drawn = true; }
      drawFoe(e);
    });
    if (!drawn) drawPlayer();
    room.arrows.forEach((a) => {
      const d = DIRV[a.dir];
      const ax = a.x + 4, ay = a.y + 4;
      ctx.fillStyle = '#c07a3a';
      if (d[0]) ctx.fillRect(Math.round(ax - 6), Math.round(ay), 12, 1);
      else ctx.fillRect(Math.round(ax), Math.round(ay - 6), 1, 12);
      ctx.fillStyle = '#eef5e6';
      ctx.fillRect(Math.round(ax + d[0] * 6 - 1), Math.round(ay + d[1] * 6 - 1), 3, 3);
    });
    room.shots.forEach((s) => {
      ctx.fillStyle = INK;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 6, 6);
      ctx.fillStyle = s.c;
      ctx.fillRect(Math.round(s.x) + 1, Math.round(s.y) + 1, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(s.x) + 1, Math.round(s.y) + 1, 1, 1);
    });
    if (P.act && P.act.kind === 'hammer' && P.act.done && P.act.t < 0.24) {
      const [fx, fy] = frontTile();
      const r = 6 + (P.act.t - 0.13) * 120;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(fx * T + 8 - r), Math.round(fy * T + 8 - r), Math.round(r * 2), Math.round(r * 2));
    }
    room.fx.forEach((f) => {
      ctx.fillStyle = f.c;
      ctx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2);
    });
    ctx.restore();

    if (fade) {
      const k = fade.t < 0.18 ? fade.t / 0.18 : 1 - (fade.t - 0.18) / 0.18;
      ctx.fillStyle = `rgba(0,0,0,${clamp(k, 0, 1)})`;
      ctx.fillRect(0, HUD, vw, vh);
    }
    if (winFlash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${clamp(winFlash, 0, 1) * 0.85})`;
      ctx.fillRect(0, HUD, vw, vh);
    }
  }

  /* ================================================================== */
  /* Ciclo                                                               */
  /* ================================================================== */
  let raf = 0, last = 0;
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000);
    last = ts;
    let left = dt;
    while (left > 0) {
      const step = Math.min(left, 1 / 120);
      update(step);
      left -= step;
    }
    draw();
  }
  function run(on) {
    if (on && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    if (!on && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  /* ================================================================== */
  /* La finestra di gioco                                                */
  /* ================================================================== */
  let isOpen = false;
  let opener = null;
  const coarse = window.matchMedia('(pointer: coarse)');
  const RATIO = H / W;

  // dimensioni dello schermo di gioco: il più grande possibile senza uscire dalla finestra
  function layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const touch = coarse.matches;
    const mode = !touch && vw >= 900 ? 'desk' : vw > vh ? 'land' : 'port';
    win.dataset.mode = mode;
    let w;
    if (mode === 'desk') {
      const side = clamp(vw * 0.2, 200, 320);
      w = Math.min(vw - side * 2 - 96, (vh - 120) / RATIO);
      win.style.setProperty('--lj-side', `${Math.round(side)}px`);
    } else if (mode === 'land') {
      w = Math.min(vw - 2 * 160 - 32, (vh - 64) / RATIO);
    } else {
      w = Math.min(vw - 20, (vh - 64 - 290) / RATIO);
    }
    win.style.setProperty('--lj-w', `${Math.max(200, Math.floor(w))}px`);
  }

  function openWindow(e) {
    if (isOpen) return;
    isOpen = true;
    opener = e && e.currentTarget;
    win.hidden = false;
    document.documentElement.classList.add('lj-open');
    layout();
    if (coarse.matches) {
      const fs = win.requestFullscreen || win.webkitRequestFullscreen;
      if (fs) {
        try { const p = fs.call(win); if (p && p.catch) p.catch(() => {}); } catch (err) { /* resta la finestra a pagina intera */ }
      }
    }
    if (!avatar && window.HeroAvatar && window.THREE) {
      try {
        avatar = new window.HeroAvatar(avatarBox, {
          bubble: avatarSay,
          autoGreet: false,
          messages: ['Sono io! Quello nel gioco è il mio alter ego.', 'Tifo per te!', 'Il martello spacca i blocchi crepati.', 'Q cambia potere.']
        });
      } catch (err) { avatar = null; }
    }
    if (state === 'title') { titleScreen(); setTimeout(() => { if (state === 'title') react('hello'); }, 600); }
    else if (ov) requestAnimationFrame(() => btnMain.focus({ preventScroll: true }));
    run(true);
  }
  function closeWindow() {
    if (!isOpen) return;
    if (state === 'play' || state === 'fade') pause();
    isOpen = false;
    win.hidden = true;
    document.documentElement.classList.remove('lj-open');
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl === win) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      try { const p = ex.call(document); if (p && p.catch) p.catch(() => {}); } catch (err) { /* già uscito */ }
    }
    run(false);
    clearKeys();
    if (avatar) avatar.hideBubble();
    if (opener) opener.focus({ preventScroll: true });
  }
  document.querySelectorAll('[data-lj-play]').forEach((b) => b.addEventListener('click', openWindow));
  win.querySelectorAll('[data-lj-close]').forEach((b) => b.addEventListener('click', closeWindow));
  window.addEventListener('resize', () => { if (isOpen) layout(); });
  document.addEventListener('fullscreenchange', () => { if (isOpen) layout(); });

  /* ================================================================== */
  /* Comandi                                                             */
  /* ================================================================== */
  const DIRKEY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const KEYMAP = { Space: 'attack', KeyJ: 'attack', KeyZ: 'attack', KeyK: 'power', KeyX: 'power', KeyQ: 'switch', KeyC: 'switch' };
  function clearKeys() {
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    held.length = 0;
    press.clear();
  }
  function hold(dir, on) {
    const i = held.indexOf(dir);
    if (i >= 0) held.splice(i, 1);
    if (on) held.push(dir);
  }

  window.addEventListener('keydown', (e) => {
    if (!isOpen || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (state === 'play' || state === 'fade') pause();
      else closeWindow();
      return;
    }
    if (e.code === 'KeyP') { e.preventDefault(); pause(); return; }
    const dir = DIRKEY[e.code], k = KEYMAP[e.code];
    if (!dir && !k) return;
    if (state === 'msg') {
      e.preventDefault();
      if (k && k !== 'switch' && msgAge > 0.35) closeMsg();
      return;
    }
    if (state !== 'play' && state !== 'fade') return;   // sulle schermate: Invio e Spazio premono il pulsante
    e.preventDefault();
    if (dir) { if (!e.repeat) hold(dir, true); return; }
    if (!keys[k]) press.add(k);
    keys[k] = true;
  });
  window.addEventListener('keyup', (e) => {
    const dir = DIRKEY[e.code], k = KEYMAP[e.code];
    if (dir) hold(dir, false);
    if (k) keys[k] = false;
  });
  window.addEventListener('blur', () => { clearKeys(); if (isOpen) pause(); });
  canvas.addEventListener('pointerdown', () => canvas.focus({ preventScroll: true }));

  // ---- comandi touch: croce direzionale e pulsanti
  const pad = win.querySelector('.lj-dpad');
  if (pad) {
    let id = null;
    const setDir = (e) => {
      const r = pad.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      held.length = 0;
      if (Math.hypot(dx, dy) < r.width * 0.12) return;
      held.push(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (state === 'msg') { if (msgAge > 0.35) closeMsg(); return; }
      id = e.pointerId;
      try { pad.setPointerCapture(id); } catch (err) { /* va bene lo stesso */ }
      setDir(e);
    });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) setDir(e); });
    const end = (e) => { if (e.pointerId === id) { id = null; held.length = 0; } };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
  }
  win.querySelectorAll('.lj-btn[data-k]').forEach((b) => {
    const k = b.getAttribute('data-k');
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (state === 'msg') { if (msgAge > 0.35) closeMsg(); return; }
      if (!keys[k]) press.add(k);
      keys[k] = true;
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* va bene lo stesso */ }
    });
    const up = () => { keys[k] = false; };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  /* ================================================================== */
  /* Avvio                                                               */
  /* ================================================================== */
  loadRoom('start');
  place(P, 11, 9);
  lastToast = '';
  if (toastEl) toastEl.classList.remove('is-on');
  state = 'title';
  draw();
  // anteprima nella sezione del canale G: la Radura col titolo
  document.querySelectorAll('.lj-preview').forEach((c) => {
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(canvas, 0, 0);
  });

  window.legendOfJack = {
    open: openWindow,
    close: closeWindow,
    get state() { return state; },
    // per i test
    _debug: () => ({ room: room.id, tx: P.tx, ty: P.ty, hp: P.hp, foes: room.foes.length, save, time, open: isOpen }),
    _goto: (id) => { loadRoom(id); placeAtEdge('s'); },
    _step: (sec) => { let n = Math.round(sec * 120); while (n-- > 0) update(1 / 120); draw(); }
  };
})();
