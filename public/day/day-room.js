// The room of "自分の靴下を選んでね" (400 × 760): a lived-in Nordic living room on a winter night, its
// things in dusty colors (the wall and the stockings stay clean and bright). Not everything stands
// quite straight: the picture hangs a little crooked, one Christmas card has fallen against
// another, the garland sags, a nutcracker lies on the rug where it was dropped, a pair of slippers
// and a book left face down are on the floor, and a tea bag hangs out of the cup on the shelf.
// The shelf stands level and the wreath (felt balls and a gingham bow) hangs straight.
//
// Its parts: an oak shelf (a tea tin, a teapot, the cup, a bud vase of eucalyptus, a paper star under it), a framed winter picture with
// a postcard tucked in, the window onto Santa Claus Village's night (the page's own background:
// the northern lights, snowy spruces, a lit cabin) with a linen curtain, the wreath, and a
// whitewashed brick fireplace (worn bricks, a little soot over the firebox) with an oak
// mantelpiece (a fresh green garland with berries, candles, the cards, wooden trees and a tomte),
// birch logs on the grate, a mug on the hearth, a big basket of logs with a blanket over it and a
// full-size set of fire tools standing behind it, and a little fir in a zinc bucket with a
// present. The flames and the fire's glow are layers of the page (day-builder.css), so they can
// flicker without this drawing being repainted.
//
// How it is drawn: every shape is filled flat, then gone over with a brown line a little off the
// fill (inked), like a print whose plates have slipped; the whole picture is warped slightly so no
// edge is ruler-straight (#who-hand), and the shapes vary by a fixed seed, so the room is the same
// each time.

const INK = '#56443a';
const C = {
  oakDark: '#9a7856', oakDeep: '#7a5c42', iron: '#3a332f', brass: '#b8975a',
  wax: '#efe6d6', cream: '#ece4d6', china: '#ece5d9', chinaBlue: '#7f91a2',
  sage: '#76866f', sageDark: '#4f5d4b', sageLight: '#98a58f', moss: '#64735a', eucalyptus: '#9aa79a',
  rose: '#b9786c', red: '#a4564c', berry: '#94463f', mustard: '#c4a061',
  birch: '#e8e1d4', birchMark: '#4d453f', birchEnd: '#d6bf97', felt: '#a9a59d'
};

// The window's glass in the room's art: its middle and size (the way out, in day-builder.js).
export const WINDOW_GLASS = { x: 316, y: 164, w: 110, h: 182 };
// The snow falling past the glass: the page's own crystals (css/sky-weather.css), fewer of them, as
// the window is small and they fall the whole screen's height (most are below it at any moment).
const WINDOW_SNOW = 24;

// The advent star's sixteen points, around its middle.
const ADVENT_STAR = Array.from({ length: 16 }, (_, i) => {
  const r = i % 2 ? 8 : 19;
  const t = (i * 22.5 - 90) * Math.PI / 180;
  return `${(r * Math.cos(t)).toFixed(1)},${(r * Math.sin(t)).toFixed(1)}`;
}).join(' ');

const f = n => Math.round(n * 10) / 10;
// Fresh greens, for the garland and the wreath.
const GREENS = ['#2c6443', '#3a7a4e', '#4b8c5a', '#2f5a3e', '#5c9a63'];

// The same numbers every time, so the room never changes between visits. (Also the share card's
// drawn parts, day-card.js, with smooth and inked.)
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Shapes, then their outline in ink, a little off them. Give only filled shapes: the outline is
// the same shapes with their fill taken away. ink: another line color (the share card's night).
export function inked(shapes, { w = 1.1, o = .62, dx = .9, dy = -.6, ink = INK } = {}) {
  const line = shapes.replace(/\s(fill|opacity)="[^"]*"/g, '');
  return `${shapes}<g fill="none" stroke="${ink}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" stroke-linecap="round" transform="translate(${dx} ${dy})">${line}</g>`;
}

// A smooth closed line through the points (Catmull-Rom).
export function smooth(points, closed = true) {
  const n = points.length;
  const at = i => closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? `${d}Z` : d;
}

// An uneven round shape: a patch of worn paint, a heap of ash, a spot of light.
function blob(rnd, cx, cy, rx, ry = rx, n = 8, wobble = .22) {
  return smooth(Array.from({ length: n }, (_, i) => {
    const t = i / n * Math.PI * 2;
    const k = 1 + (rnd() - .5) * 2 * wobble;
    return [cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k];
  }));
}

const leaf = (x, y, len, w, deg, fill) =>
  `<path d="M${f(-len / 2)} 0Q0 ${f(-w)} ${f(len / 2)} 0Q0 ${f(w)} ${f(-len / 2)} 0Z" transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})" fill="${fill}"/>`;
const shadow = (cx, cy, rx, ry, o = .22) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#33251c" opacity="${o}" filter="url(#who-soft)"/>`;
const glow = (x, y, r = 7) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="url(#who-bulb)"/>`;
// A star of five points, folded paper or straw: each point in a light and a shaded half.
function foldedStar(cx, cy, r, turn, light, dark) {
  const p = (a, rr) => `${f(cx + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}`;
  return Array.from({ length: 5 }, (_, i) => {
    const a = (turn - 90 + i * 72) * Math.PI / 180;
    const half = 36 * Math.PI / 180;
    return `<path d="M${cx} ${cy}L${p(a, r)}L${p(a - half, r * .42)}Z" fill="${light}"/><path d="M${cx} ${cy}L${p(a, r)}L${p(a + half, r * .42)}Z" fill="${dark}"/>`;
  }).join('');
}

// A birch log lying along x1..x2 at y, its cut end showing on one side; charred in the fire.
function birchLog(rnd, x1, x2, y, r, { cap = 'right', charred = false } = {}) {
  const e = r * .5;
  const capX = cap === 'right' ? x2 : x1;
  const marks = Array.from({ length: 7 }, () => {
    const x = x1 + 5 + rnd() * (x2 - x1 - 12);
    const yy = y - r * .7 + rnd() * r * 1.3;
    return `M${f(x)} ${f(yy)}h${f(2.5 + rnd() * 6)}`;
  }).join('');
  return `${inked(`<path d="M${x1} ${y - r}H${x2}A${e} ${r} 0 0 1 ${x2} ${y + r}H${x1}A${e} ${r} 0 0 1 ${x1} ${y - r}Z" fill="${charred ? '#9b8f84' : C.birch}"/>`)}
    <path d="M${x1} ${f(y + r * .35)}H${x2}V${y + r}H${x1}Z" fill="#4a382c" opacity=".14"/>
    <path d="${blob(rnd, x1 + (x2 - x1) * (.3 + rnd() * .4), y - r * .2, r * 1.1, r * .45, 7, .3)}" fill="#cdb893" opacity=".7"/>
    <path d="${marks}" stroke="${C.birchMark}" stroke-width="1.6" stroke-linecap="round" opacity="${charred ? .4 : .85}"/>
    ${inked(`<ellipse cx="${capX}" cy="${y}" rx="${e}" ry="${r}" fill="${charred ? '#5a463a' : C.birchEnd}"/>`, { w: .9 })}
    <ellipse cx="${capX}" cy="${y}" rx="${f(e * .55)}" ry="${f(r * .55)}" fill="none" stroke="#a88a5f" stroke-width=".7" opacity=".7"/>`;
}

function shelf() {
  const twigs = [[138.5, 185, 'M138.5 185C137 176 133 169 129 162'], [138.5, 185, 'M138.5 185C140 176 143 170 148 164'], [138.5, 186, 'M138.5 186C138 178 139 172 138 166']];
  const buds = [[130.5, 164.5], [133, 170], [135.5, 177], [146, 166], [143.5, 171], [141, 177.5], [138.2, 168], [138.6, 174]];
  return `<g>
    ${shadow(86, 211, 60, 3.4, .2)}
    <path d="M38 207.5V219Q38 209.5 49 207.5M132 207.5V219Q132 209.5 121 207.5" fill="none" stroke="${C.iron}" stroke-width="2" stroke-linecap="round"/>
    ${inked('<path d="M24 200.5H146V207.5H24Z" fill="url(#who-oak)"/>')}
    <path d="M25 201.7H145" stroke="#e1c8a4" stroke-width="1.1"/>
    <path d="M30 204.5C60 205.5 90 203.6 140 204.8" stroke="${C.oakDark}" stroke-width=".6" fill="none" opacity=".5"/>

    ${inked(`<rect x="27.5" y="186" width="13" height="14.5" rx="1.4" fill="${C.red}"/><rect x="27" y="183.5" width="14" height="3.4" rx="1" fill="#8a4840"/>`)}
    <rect x="27.5" y="190" width="13" height="5.5" fill="#e8dcc6"/>
    <path d="M30 192.7h8" stroke="${C.red}" stroke-width=".8"/>

    <g transform="translate(9 0)">
      <path d="M80 178C93 177 93 195 80 195" fill="none" stroke="${INK}" stroke-opacity=".55" stroke-width="6.4" stroke-linecap="round"/>
      <path d="M80 178C93 177 93 195 80 195" fill="none" stroke="${C.china}" stroke-width="3.8" stroke-linecap="round"/>
      ${inked(`<path d="M47 189C39 187 34 181 30 172L34.5 170.5C38 177 42 181 49 182Z" fill="#e4dccd"/>
      <path d="M45 200C38 190 40 172 62 170C84 172 86 190 79 200Z" fill="${C.china}"/>
      <path d="M50 170Q62 159 74 170Z" fill="#e4dccd"/>`)}
      <path d="M73 172C82 177 84 190 79 200H71C76 190 76 179 73 172Z" fill="#4a382c" opacity=".12"/>
      <path d="M42 186Q62 191 82 186" fill="none" stroke="${C.chinaBlue}" stroke-width="2.6"/>
      ${[[50, 179], [62, 177], [74, 179], [54, 194], [70, 194]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="${C.chinaBlue}"/>`).join('')}
      <path d="M48.5 184Q49.5 177 56 174" fill="none" stroke="#fbf8f1" stroke-width="2" stroke-linecap="round" opacity=".8"/>
      ${inked(`<ellipse cx="62" cy="170" rx="14" ry="3" fill="#e1d8c8"/><circle cx="62" cy="160.5" r="3" fill="${C.chinaBlue}"/>`, { w: .9 })}
    </g>

    ${inked(`<ellipse cx="112" cy="199" rx="15" ry="3.2" fill="#e6ded1"/>`, { w: .9 })}
    <path d="M123 189C129.5 189 129.5 195.5 122 195.5" fill="none" stroke="${INK}" stroke-opacity=".55" stroke-width="4.6" stroke-linecap="round"/>
    <path d="M123 189C129.5 189 129.5 195.5 122 195.5" fill="none" stroke="${C.china}" stroke-width="2.6" stroke-linecap="round"/>
    ${inked(`<path d="M101 186.5H123C123 192 121.5 196 118 197.8H106C102.5 196 101 192 101 186.5Z" fill="${C.china}"/>`)}
    <ellipse cx="112" cy="187" rx="10.6" ry="1.7" fill="#8a5d40"/>
    <path d="M102 191.5H122" stroke="${C.chinaBlue}" stroke-width="2"/>
    <path d="M117 187C120.5 183.5 124.5 184.5 125 189C125.6 195 126 203 127.2 209.5" fill="none" stroke="#e9e1d2" stroke-width=".8"/>
    <g transform="rotate(9 127.5 213)">${inked(`<rect x="124.5" y="209.5" width="6.4" height="7.4" rx=".6" fill="#cfa25c"/>`, { w: .8 })}</g>

    ${twigs.map(([, , d]) => `<path d="${d}" fill="none" stroke="#7b6552" stroke-width="1.1" stroke-linecap="round"/>`).join('')}
    ${buds.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 2.4 : 2.9}" fill="${i % 2 ? C.eucalyptus : C.sageLight}"/>`).join('')}
    ${inked(`<path d="M134.5 200C132.5 194 133 190 136.5 188V185H140.5V188C144 190 144.5 194 142.5 200Z" fill="#8d9aa2"/>`)}
    <path d="M136 192Q136.5 189.5 138 189" fill="none" stroke="#c4ccd0" stroke-width="1" opacity=".8"/>
  </g>
  <path d="M141 206.8L141.6 224" stroke="#bdae98" stroke-width=".6"/>
  <g filter="url(#who-soft-s)" opacity=".2">${foldedStar(143.5, 234.5, 9, 14, '#33251c', '#33251c')}</g>
  ${foldedStar(141.6, 232, 9, 14, '#ece3d1', '#cdbfa8')}`;
}

function picture() {
  return `<g transform="rotate(3.6 70 236)">
    <path d="M45 249.5L70 236.6L95 249.5" fill="none" stroke="#9c8c78" stroke-width=".8"/>
    <rect x="43.5" y="252" width="60" height="48" fill="#33251c" opacity=".2" filter="url(#who-soft)"/>
    ${inked('<rect x="40" y="248" width="60" height="48" rx="1" fill="#b18e68"/>')}
    <rect x="44" y="252" width="52" height="40" fill="${C.cream}"/>
    ${inked(`<rect x="49" y="257" width="42" height="30" fill="#9aa7b1"/>`, { w: .8, o: .5 })}
    <circle cx="82" cy="263.5" r="3" fill="#eee5cf"/>
    <path d="M49 278Q60 270 72 276Q82 281 91 274V287H49Z" fill="#e6e1d8"/>
    <path d="M56.5 280.5H66V274.5L61.2 270.2L56.5 274.5Z" fill="${C.red}"/>
    <path d="M55.6 274.8L61.2 269.6L66.8 274.8" fill="none" stroke="#5a4038" stroke-width="1.1"/>
    <rect x="59.8" y="275.5" width="2.6" height="2.6" fill="#e8c27a"/>
    <path d="M79 281Q83.5 270 88 281ZM84 282Q87 274 90 282Z" fill="#56614f"/>
    <circle cx="70" cy="236" r="1.4" fill="#7c6c5c"/>
  </g>
  <g transform="rotate(17 99 293)">
    ${inked(`<rect x="88" y="285" width="22" height="15" fill="#efe5d2"/>`, { w: .8 })}
    <rect x="104" y="287" width="4" height="5" fill="#b36b5f"/>
    <path d="M90.5 290.5h10M90.5 293.5h12M90.5 296.5h8" stroke="#8c7b6b" stroke-width=".6"/>
  </g>`;
}

function windowFrame() {
  const spruce = (x, base, h) => `<path d="M${x} ${base - h}L${x - h * .3} ${base - h * .45}H${x + h * .3}ZM${x} ${base - h * .7}L${x - h * .4} ${base - h * .1}H${x + h * .4}ZM${x} ${base - h * .4}L${x - h * .48} ${base + 2}H${x + h * .48}Z" fill="#12142b"/>
    <path d="M${x - h * .18} ${base - h * .62}L${x} ${base - h * .72}L${x + h * .18} ${base - h * .62}M${x - h * .26} ${base - h * .3}L${x} ${base - h * .42}L${x + h * .26} ${base - h * .3}" fill="none" stroke="#dfe6f7" stroke-width="1.6" stroke-linecap="round"/>`;
  return `<rect x="255" y="68" width="128" height="200" rx="3" fill="#33251c" opacity=".16" filter="url(#who-soft)"/>
    ${inked('<rect x="252" y="64" width="128" height="200" rx="3" fill="#e7dfd2"/>')}
    <rect x="257" y="69" width="118" height="190" fill="#d3c8b6"/>
    <g clip-path="url(#who-glass)">
      <rect x="261" y="73" width="110" height="182" fill="url(#who-night)"/>
      <path d="M240 168C268 140 296 176 322 150C344 128 364 156 392 136V112C364 132 344 104 322 126C296 152 268 116 240 144Z" fill="url(#who-aurora)" filter="url(#who-blur)"/>
      ${[[272, 92], [300, 84], [356, 96], [344, 186], [280, 196], [362, 202], [296, 210]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#fff" opacity=".8"/>`).join('')}
      <path d="M261 228Q300 216 330 226Q352 232 371 222V255H261Z" fill="#c3cdea"/>
      ${spruce(270, 238, 30)}${spruce(284, 240, 21)}${spruce(358, 236, 28)}${spruce(369, 238, 19)}
      <circle cx="336" cy="229" r="10" fill="url(#who-bulb)"/>
      <rect x="325" y="222" width="22" height="14" fill="#2a2238"/>
      <path d="M321 223L336 211L351 223Z" fill="#dfe6f7"/>
      <rect x="333" y="226" width="6" height="5" fill="#ffd98a"/>
      <path d="M261 240Q292 228 318 236Q344 244 371 232V255H261Z" fill="#dfe6f7"/>
      <rect x="261" y="73" width="110" height="7" fill="#05070f" opacity=".3"/>
    </g>
    ${shadow(316, 276, 70, 3, .2)}
    ${inked('<rect x="244" y="262" width="144" height="9" rx="2" fill="#ebe4d9"/>')}
    <rect x="245" y="270" width="142" height="3" fill="#c9bba6"/>`;
}

// The window's bars, its curtain and what stands on its sill: a layer of its own (who-panes),
// gone before the room reaches the glass, so the way out is clear.
function windowPanes() {
  return `<svg viewBox="240 48 156 232"><g filter="url(#who-hand)">
    <ellipse cx="266" cy="252" rx="16" ry="9" fill="#f4f2ec" opacity=".3" filter="url(#who-soft)"/>
    <ellipse cx="368" cy="250" rx="12" ry="11" fill="#f4f2ec" opacity=".26" filter="url(#who-soft)"/>
    <ellipse cx="319" cy="160" rx="7" ry="5" fill="#f4f2ec" opacity=".18" filter="url(#who-soft)"/>
    ${inked(`<rect x="314" y="73" width="4" height="182" fill="#e7dfd2"/><rect x="261" y="160" width="110" height="4" fill="#e7dfd2"/>`, { w: .8, o: .5 })}
    <rect x="320" y="165" width="5" height="3" rx="1" fill="${C.brass}"/>
    <path d="M246 56.5H392" stroke="${C.iron}" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="245" cy="56.5" r="2.2" fill="${C.iron}"/><circle cx="393" cy="56.5" r="2.2" fill="${C.iron}"/>
    ${inked(`<path d="M352 58C356 112 366 170 372 197C366 222 361 246 358 268H396V58Z" fill="#dacdb9"/>`)}
    <path d="M361 60C365 116 373 170 378 197C374 222 371 246 369.5 268M372 60C375 116 381 170 384 197C382 222 381 246 380.5 268M384 60C386 116 389 170 390 197C390 222 391 246 391 268" fill="none" stroke="#bfae95" stroke-width="2.2" opacity=".75"/>
    <path d="M366 62C369 116 376 170 381 197M378 62C380 116 385 170 387 197" fill="none" stroke="#ece3d4" stroke-width="1.6" opacity=".7"/>
    <path d="M355.5 60C359.5 113 369 170 374.5 197" fill="none" stroke="${C.rose}" stroke-width="1.2" opacity=".7"/>
    ${[356, 366, 376, 387].map(x => `<circle cx="${x}" cy="57" r="2.1" fill="none" stroke="${C.brass}" stroke-width="1"/>`).join('')}
    ${inked(`<path d="M370 194.5Q383 192 396 195V201.5Q383 199 370.5 202Z" fill="${C.rose}"/>`, { w: .9 })}
    <path d="M374 201C373 207 375 212 372.5 216" fill="none" stroke="${C.rose}" stroke-width="2" stroke-linecap="round"/>
    <path d="M282 247C276 236 270 232 266 233C272 238 276 242 279 247ZM283 246C284 234 282 226 279 222C286 228 288 236 286 246ZM285 247C292 238 299 236 303 238C297 241 292 244 288 248Z" fill="${C.sage}"/>
    <path d="M283 246C284 238 283 231 281 226" fill="none" stroke="${C.sageDark}" stroke-width=".7"/>
    ${inked(`<path d="M274 262L271 246.5H293L290 262Z" fill="#b07a63"/>`)}
    <path d="M271.3 249H292.7" stroke="#8f5e4a" stroke-width="1.2"/>
    ${leaf(302, 260.6, 8, 2.2, 8, '#b9a35f')}
  </g></svg>`;
}

// The wreath: a thick ring of fresh green with felt balls in pink, cream, sky blue, butter yellow
// and red, two felt hearts and a straw star, and a round red-and-white gingham bow. Its own seed,
// so it stays as it was chosen.
function wreath() {
  const rnd = seeded(7);
  const at = (deg, r) => [200 + r * Math.cos(deg * Math.PI / 180), 252 + r * Math.sin(deg * Math.PI / 180)];
  const leaves = Array.from({ length: 120 }, (_, i) => {
    const deg = i / 120 * 360 + (rnd() - .5) * 6;
    const [x, y] = at(deg, 28 + rnd() * 16);
    return leaf(x, y, 8 + rnd() * 4, 3.8 + rnd() * 1.6, deg + 90 + (rnd() - .5) * 80, GREENS[Math.floor(rnd() * GREENS.length)]);
  }).join('');
  const balls = [[-80, '#e9a3a0'], [-38, '#f3d58c'], [-2, '#f7f0e4'], [32, '#9fc4da'], [128, '#e9a3a0'], [158, '#f7f0e4'], [192, '#9fc4da'], [226, '#f3d58c'], [262, '#c8443c'], [302, '#f7f0e4'], [62, '#c8443c']]
    .map(([deg, color], i) => {
      const [x, y] = at(deg, 36 + (i % 2) * 3);
      return `${inked(`<circle cx="${f(x)}" cy="${f(y)}" r="5.4" fill="${color}"/>`, { w: .9 })}<circle cx="${f(x - 1.7)}" cy="${f(y - 1.9)}" r="1.6" fill="#fff" opacity=".55"/>`;
    }).join('');
  const heart = ([x, y], s, color) => inked(`<path d="M${f(x)} ${f(y + 4 * s)}C${f(x - 6 * s)} ${f(y)} ${f(x - 3.6 * s)} ${f(y - 4.4 * s)} ${f(x)} ${f(y - 1.6 * s)}C${f(x + 3.6 * s)} ${f(y - 4.4 * s)} ${f(x + 6 * s)} ${f(y)} ${f(x)} ${f(y + 4 * s)}Z" fill="${color}"/>`, { w: .9 });
  const [starX, starY] = at(10, 45).map(f);
  return `<circle cx="203" cy="256" r="37" fill="none" stroke="#33251c" stroke-width="14" opacity=".12" filter="url(#who-soft)"/>
    <path d="M200 160V214" fill="none" stroke="#c8443c" stroke-width="2.4"/>
    ${leaves}
    ${balls}
    ${heart(at(-58, 44), 1.2, '#c8443c')}${heart(at(210, 44), 1.1, '#e9a3a0')}
    ${foldedStar(starX, starY, 6.5, 12, '#f0cf73', '#d7b257')}
    ${inked(`<path d="M200 292C190 280 172 277 170 288C168 299 186 302 200 292Z" fill="url(#who-ging)"/>
    <path d="M200 292C210 280 228 277 230 288C232 299 214 302 200 292Z" fill="url(#who-ging)"/>
    <path d="M197 295L186 318L191.5 315.5L194 321L202 297Z" fill="url(#who-ging)"/>
    <path d="M203 295L214 318L208.5 315.5L206 321L198 297Z" fill="url(#who-ging)"/>
    <rect x="195" y="287" width="10" height="10" rx="4" fill="#c8443c"/>`)}
    <path d="M176 289Q184 285 194 291M224 289Q216 285 206 291" fill="none" stroke="#9c3a33" stroke-width=".9" opacity=".6"/>
    <circle cx="200" cy="159" r="1.8" fill="#8f806e"/>`;
}

function chimneyBreast(rnd) {
  const tones = ['#ece6db', '#f0ebe2', '#e8e1d5', '#f2ede5', '#e5ddd0', '#ebe4d9', '#efe9df'];
  const bricks = [];
  for (let row = 0; row < 22; row++) {
    const y = 392 + row * 14;
    for (let x = row % 2 ? 49 : 64; x < 336; x += 30) {
      const w = 28.2 + (rnd() - .5) * 1.6;
      const h = 12 + (rnd() - .5) * 1;
      const bx = x + .9 + (rnd() - .5) * .8;
      const by = y + 1 + (rnd() - .5) * .6;
      bricks.push(`<rect x="${f(bx)}" y="${f(by)}" width="${f(w)}" height="${f(h)}" rx="1.3" fill="${tones[Math.floor(rnd() * tones.length)]}"/>`);
      if (rnd() < .14) bricks.push(`<path d="${blob(rnd, bx + 5 + rnd() * (w - 10), by + h / 2, 3 + rnd() * 5, 2 + rnd() * 2.4, 7, .35)}" fill="#b9886f" opacity="${f(.22 + rnd() * .2)}"/>`);
    }
  }
  const ash = Array.from({ length: 9 }, () => `<circle cx="${f(160 + rnd() * 80)}" cy="${f(693 + rnd() * 5)}" r="${f(.7 + rnd() * .9)}" fill="#ffb46a" opacity="${f(.5 + rnd() * .4)}"/>`).join('');
  const joints = [[134, 600, 128, 600], [134, 640, 128, 640], [134, 676, 128, 676], [266, 600, 272, 600], [266, 640, 272, 640], [266, 676, 272, 676], [150, 552, 144, 546], [250, 552, 256, 546], [200, 542, 200, 528]];
  return `<rect x="58" y="392" width="284" height="312" fill="#33251c" opacity=".16" filter="url(#who-soft)"/>
    <rect x="64" y="392" width="272" height="308" fill="#c3b6a4"/>
    <g clip-path="url(#who-chimney)">${bricks.join('')}</g>
    <rect x="64" y="392" width="272" height="308" fill="url(#who-light)"/>
    <ellipse cx="200" cy="522" rx="74" ry="50" fill="url(#who-soot)"/>
    <rect x="64" y="392" width="8" height="308" fill="#33251c" opacity=".08"/>
    ${inked('<rect x="64" y="392" width="272" height="308" fill="none"/>', { o: .5 })}
    ${inked('<path d="M128 700V582Q128 528 200 528Q272 528 272 582V700Z" fill="#d6ccbd"/>')}
    <path d="${joints.map(([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`).join('')}" stroke="#a99c8a" stroke-width=".8"/>
    <path d="M131 640Q130 600 140 572" fill="none" stroke="#33251c" stroke-width="5" opacity=".1"/>
    ${inked('<path d="M140 700V586Q140 542 200 542Q260 542 260 586V700Z" fill="url(#who-box)"/>')}
    <g clip-path="url(#who-firebox)" stroke="#000" stroke-width=".8" opacity=".22">
      <path d="M140 560H260M140 574H260M140 588H260M140 602H260M140 616H260M140 630H260M140 644H260M140 658H260"/>
    </g>
    <path d="M156 694H244M162 694V700M238 694V700M170 694L166 678M230 694L234 678" stroke="#241e1b" stroke-width="2.4" stroke-linecap="round" fill="none"/>
    <path d="M142 700C156 689 176 687 200 688C226 687 246 689 258 700Z" fill="#4a403b"/>
    <ellipse cx="200" cy="692" rx="50" ry="6" fill="#ff7a2e" opacity=".55"/>
    ${ash}
    <g transform="rotate(-2 200 676)">${birchLog(rnd, 158, 238, 676, 6, { charred: true })}</g>
    <g transform="rotate(-8 200 684)">${birchLog(rnd, 148, 248, 684, 7)}</g>
    <g transform="rotate(7 200 684)">${birchLog(rnd, 152, 252, 684, 7, { cap: 'left' })}</g>
    ${inked('<path d="M100 696H300V708H103L100 705Z" fill="#c2bab0"/>')}
    <path d="M101 697.3H299" stroke="#d9d3ca" stroke-width="1.2"/>
    <path d="M101 703H299V708H103L101 705.5Z" fill="#33251c" opacity=".1"/>
    <path d="${blob(rnd, 200, 700, 46, 3.4, 9, .3)}" fill="#6f665e" opacity=".15"/>
    ${Array.from({ length: 14 }, () => `<circle cx="${f(104 + rnd() * 192)}" cy="${f(698 + rnd() * 9)}" r=".6" fill="#8a8178"/>`).join('')}`;
}

// A full-size set of fire tools (as tall as the firebox is high): a stand with a ring on top, a
// poker and a brush hanging from its crossbar. It stands behind the basket of logs.
function fireTools() {
  return `${shadow(87, 701, 18, 3, .28)}
    <g transform="translate(85 700)">
      <path d="M0 -2V-138" stroke="${C.iron}" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="0" cy="-144" r="5.6" fill="none" stroke="${C.iron}" stroke-width="2.4"/>
      <path d="M-13 -124Q-13 -128 0 -128Q13 -128 13 -124" fill="none" stroke="${C.iron}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M-11 -125V-12" stroke="#6b5440" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="-11" cy="-121" r="3" fill="none" stroke="${C.brass}" stroke-width="1.6"/>
      ${inked(`<path d="M-18 -40Q-11 -45 -4 -40Q-2 -24 -6 -8Q-11 -4 -16 -8Q-20 -24 -18 -40Z" fill="#6f5b47"/>`, { w: .9 })}
      <path d="M-17.6 -37H-4.4" stroke="${C.brass}" stroke-width="2.4"/>
      <path d="M-14 -30V-10M-11 -32V-8M-8 -30V-10" stroke="#54442f" stroke-width=".8" opacity=".7"/>
      <circle cx="12" cy="-121" r="3" fill="none" stroke="${C.brass}" stroke-width="1.6"/>
      <path d="M12 -118L13.4 -10Q13.6 -3 8 -2M13.2 -22L18 -26" fill="none" stroke="#4a423d" stroke-width="2.4" stroke-linecap="round"/>
      ${inked(`<ellipse cx="0" cy="0" rx="13" ry="3.4" fill="${C.iron}"/>`, { w: .8 })}
    </g>`;
}

function hearthMug() {
  return `${shadow(117, 696.5, 9, 1.6, .3)}
    <path d="M110.5 686C105.5 686 105.5 692.5 110.5 692.5" fill="none" stroke="${INK}" stroke-opacity=".55" stroke-width="3.8" stroke-linecap="round"/>
    <path d="M110.5 686C105.5 686 105.5 692.5 110.5 692.5" fill="none" stroke="#c09d64" stroke-width="2" stroke-linecap="round"/>
    <path d="M118 684L124 672" stroke="#a9a49c" stroke-width="1.4" stroke-linecap="round"/>
    ${inked(`<path d="M110 683.5H123V693C123 695 122 696 120 696H113C111 696 110 695 110 693Z" fill="#c4a266"/>`)}
    <ellipse cx="116.5" cy="684" rx="6" ry="1.2" fill="#6e4a33"/>
    <path d="M110.5 688.5H122.5" stroke="#e7dcc5" stroke-width="1" opacity=".7"/>`;
}

function mantel(rnd) {
  // The garland: fresh fir sprigs, eucalyptus, red berries and the odd cone along the top, its
  // ends hanging down over the corners.
  const along = [];
  for (let x = 42; x <= 358; x += 4.5 + rnd() * 3) along.push([x, 369 + Math.sin(x * .05) * 1.3 + (rnd() - .5) * 2]);
  const drape = (x0, y0, cx, cy, x1, y1, n) => Array.from({ length: n }, (_, i) => {
    const t = (i + 1) / n;
    return [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1];
  });
  const spots = [...drape(42, 370, 32, 384, 33, 414, 8), ...along, ...drape(358, 370, 369, 382, 366, 404, 7)];
  const garland = spots.flatMap(([x, y]) => {
    const parts = [leaf(x + (rnd() - .5) * 4, y + (rnd() - .5) * 3, 12 + rnd() * 6, 2.6 + rnd(), (rnd() - .5) * 90, GREENS[Math.floor(rnd() * GREENS.length)]),
      leaf(x + (rnd() - .5) * 5, y + (rnd() - .5) * 4, 10 + rnd() * 5, 2.4 + rnd(), (rnd() - .5) * 120, GREENS[Math.floor(rnd() * GREENS.length)])];
    if (rnd() < .28) parts.push(`<circle cx="${f(x + (rnd() - .5) * 4)}" cy="${f(y + 1 + rnd() * 3)}" r="${f(3 + rnd() * 1.4)}" fill="#8fb5a1"/>`);
    if (rnd() < .16) parts.push([[0, 0], [2.6, 1.2], [.8, 2.8]].map(([dx, dy]) => `<circle cx="${f(x + dx)}" cy="${f(y + dy)}" r="1.7" fill="#c23f38"/>`).join(''));
    if (rnd() < .06) parts.push(`<ellipse cx="${f(x)}" cy="${f(y + 3)}" rx="2.6" ry="4" fill="#7a5a40"/>`);
    return parts;
  }).join('');
  const grain = Array.from({ length: 6 }, () => {
    const y = 375 + rnd() * 13;
    return `M44 ${f(y)}C140 ${f(y + 1.4)} 220 ${f(y - 1.2)} 356 ${f(y + .6)}`;
  }).join('');
  const candleFlame = (x, y) => `${glow(x, y + 3, 16)}<path d="M${x} ${y - 7}Q${x + 3.6} ${y - 1} ${x} ${y + 3}Q${x - 3.6} ${y - 1} ${x} ${y - 7}Z" fill="#ffc861"/><path d="M${x} ${y - 2.5}Q${x + 1.4} ${y} ${x} ${y + 2}Q${x - 1.4} ${y} ${x} ${y - 2.5}Z" fill="#fff3d0"/>`;
  return `${shadow(200, 393, 150, 4.5, .26)}
    ${inked(`<path d="M46 389H62V396Q62 407 52 412Q50 404 46 400Z" fill="${C.oakDark}"/><path d="M354 389H338V396Q338 407 348 412Q350 404 354 400Z" fill="${C.oakDark}"/>`)}
    ${inked('<path d="M40 373.2Q40 371.5 42 371.5H358Q360 371.5 360 373.5V389.5H40Z" fill="url(#who-oak)"/>')}
    <path d="M41 372.9H359" stroke="#dfc5a0" stroke-width="1.2"/>
    <path d="${grain}" fill="none" stroke="${C.oakDark}" stroke-width=".7" opacity=".35"/>
    <ellipse cx="252" cy="381" rx="3.6" ry="1.6" fill="none" stroke="${C.oakDeep}" stroke-width=".8" opacity=".5"/>
    <path d="M118 389.5l2-2.6 3 2.6" fill="${C.oakDeep}" opacity=".5"/>
    <path d="M170 375h14" stroke="#e6d0ae" stroke-width="1.6" opacity=".6" stroke-linecap="round"/>

    ${garland}

    ${inked(`<ellipse cx="56" cy="370.6" rx="8" ry="2.2" fill="${C.brass}"/><path d="M51.5 370.5V365H60.5V370.5Z" fill="#c4a463"/>`, { w: .9 })}
    <g transform="rotate(-4 56 365)">
      ${inked(`<path d="M52.5 365V327Q56 324.6 59.5 327.4V365Z" fill="url(#who-wax)"/>`)}
      <path d="M52.6 331V341C52.6 343 54.4 343 54.4 341V335Z" fill="#f6efe2"/>
      <path d="M59.3 329V336C59.3 337.6 58 337.6 58 336V331Z" fill="#f6efe2"/>
      <path d="M56 326V323" stroke="#3a2f28" stroke-width=".9"/>
      ${candleFlame(56, 318)}
    </g>
    ${inked(`<ellipse cx="82" cy="371" rx="11" ry="2.2" fill="#bdb4a7"/>`, { w: .8 })}
    ${inked(`<path d="M74 370V351Q74 348 76.5 348.8Q80 350.2 82.5 349.2Q85.5 347.6 88 348.6Q90 349.4 90 351.4V370Z" fill="url(#who-wax)"/>`)}
    <ellipse cx="82" cy="350.6" rx="6" ry="1.4" fill="#d9ccb6"/>
    <path d="M86 350V358C86 360 87.8 360 87.8 358V352Z" fill="#f6efe2"/>
    <path d="M82 350.5V347.5" stroke="#3a2f28" stroke-width=".9"/>
    ${candleFlame(82, 343)}
    ${inked(`<rect x="97" y="366" width="14" height="5.6" rx=".6" fill="${C.red}"/>`, { w: .8 })}
    <rect x="97" y="367.6" width="14" height="2.2" fill="#e8dcc6"/>
    <path d="M114 371.2L126 369.6" stroke="#d8c29c" stroke-width="1.1" stroke-linecap="round"/>
    <circle cx="126.3" cy="369.5" r="1.2" fill="#2e2622"/>

    ${inked(`<path d="M137 371.5L141 351L157 353L154 371.5Z" fill="#8a9a84"/>`)}
    <path d="M147.5 357L143.8 366H151.2Z" fill="none" stroke="#ece4d6" stroke-width="1"/>
    ${inked(`<path d="M121 371.5L123.5 347.5H139.5L141 371.5Z" fill="#ebe2d1"/>`)}
    <path d="M131.5 354.5C129 351.5 125.8 353.8 128 357.2L131.5 361L135 357.2C137.2 353.8 134 351.5 131.5 354.5Z" fill="${C.red}"/>
    <path d="M126 365.5H137" stroke="#b9a891" stroke-width=".7"/>
    ${inked(`<path d="M153 371.5L167 371.5L179 355L166 352.6Z" fill="#d9c4a4"/>`)}
    ${foldedStar(166.2, 362, 4.2, 30, '#c38f84', '#a8766c')}

    ${inked(`<ellipse cx="287" cy="368.5" rx="6" ry="3.4" transform="rotate(-18 287 368.5)" fill="#7a5a40"/>`, { w: .9 })}
    <path d="M283 367q2 2 4 1M286 365.5q2 2 4 1M285 370q2 1 4 0" fill="none" stroke="#a88462" stroke-width=".8"/>
    <g transform="rotate(-3 308 371)">
      ${inked(`<path d="M297 371.5L307.5 333L318 371.5Z" fill="#dcbf97"/>`)}
      <path d="M307.5 336V371M303 360Q307.5 357 312 360M301 366Q307.5 363 314 366" fill="none" stroke="#b99a72" stroke-width=".8"/>
    </g>
    ${inked(`<path d="M316 371.5L324.5 343L333 371.5Z" fill="${C.sage}"/>`)}
    <path d="M324.5 346V371" stroke="#5d6b58" stroke-width=".8"/>
    <g transform="rotate(5 348 371)">
      ${inked(`<path d="M336 371.5C336 357 341 348 348 348S360 357 360 371.5Z" fill="#9aa2a8"/>`)}
      ${inked(`<path d="M335.6 352C337.5 338 342 325 350 318.6C356 314 362.5 318 364.5 328.5C363 324.6 360.2 322.6 357.4 324.4C354.4 330 357 342 360.6 352Z" fill="#a85a50"/>`)}
      <circle cx="364.6" cy="330" r="2.2" fill="${C.cream}"/>
      ${inked(`<path d="M336.6 351.6C338 366 358 366 359.6 351.6C356 354.6 352 353.2 348 355C344 353.2 340 354.6 336.6 351.6Z" fill="#efe8dc"/>`, { w: .9 })}
      <circle cx="348" cy="353.4" r="2.8" fill="#d6a48a"/>
    </g>`;
}

function rug(rnd) {
  const fringe = Array.from({ length: 30 }, (_, i) => {
    const x = 98 + i * 7;
    return `M${x} ${f(715.6 - i * .06)}l${f((rnd() - .5) * 2)} -4`;
  }).join('');
  return `<g transform="rotate(-2.4 200 738)">
    ${shadow(200, 742, 128, 22, .16)}
    <path d="${fringe}" stroke="#d9cdb8" stroke-width="1.2" stroke-linecap="round"/>
    ${inked('<path d="M96 716L306 714L322 742L304 762H72Z" fill="#ece3d3"/>')}
    <g clip-path="url(#who-rug)">
      <rect x="60" y="721" width="280" height="4" fill="${C.rose}" opacity=".8"/>
      <rect x="60" y="729" width="280" height="2" fill="${C.chinaBlue}" opacity=".8"/>
      <rect x="60" y="737" width="280" height="6" fill="${C.mustard}" opacity=".6"/>
      <rect x="60" y="747" width="280" height="2" fill="${C.chinaBlue}" opacity=".8"/>
      <rect x="60" y="752" width="280" height="4" fill="${C.rose}" opacity=".8"/>
      <path d="${Array.from({ length: 40 }, () => `M${f(70 + rnd() * 250)} ${f(716 + rnd() * 44)}h${f(2 + rnd() * 5)}`).join('')}" stroke="#bfb19a" stroke-width=".7" opacity=".6"/>
    </g>
    ${shadow(312, 748, 10, 6, .25)}
    ${inked('<path d="M322 742L304 762L300 744Z" fill="#d6cbb8"/>', { w: 1 })}
    <path d="M318 746L307 758" stroke="#c4b6a0" stroke-width="1" opacity=".8"/>
  </g>`;
}

// A nutcracker soldier, dropped on the rug: drawn standing (feet at 0, 76 tall), then laid down.
function nutcracker() {
  const body = `<path d="M-8 0V-8.5H-1V0ZM1 0V-8.5H8V0Z" fill="#2f2a28"/>
    <path d="M-8 -8V-25H8V-8H1.2V-13H-1.2V-8Z" fill="${C.chinaBlue}"/>
    <path d="M-9.5 -24V-44Q-9.5 -47 -6 -47H6Q9.5 -47 9.5 -44V-24Z" fill="${C.red}"/>
    <path d="M-9.5 -45Q-13.5 -40 -12.8 -30H-9.5ZM9.5 -45Q13.5 -40 12.8 -30H9.5Z" fill="#91493f"/>
    <path d="M-6.5 -47V-58Q-6.5 -60 -4.5 -60H4.5Q6.5 -60 6.5 -58V-47Z" fill="#e6caad"/>
    <path d="M-7 -60V-74Q-7 -76 -5 -76H5Q7 -76 7 -74V-60Z" fill="#2f2a28"/>`;
  return `${shadow(266, 751, 40, 4.5, .32)}
    <g transform="translate(232 745) rotate(81) scale(.92)">
      ${inked(body, { w: 1.2, dx: .8, dy: .9 })}
      <rect x="-9.5" y="-29" width="19" height="3" fill="#2f2a28"/>
      <rect x="-1.7" y="-29.3" width="3.4" height="3.6" fill="#c9a35d"/>
      <path d="M-3 -47V-30M3 -47V-30" stroke="#e9dfcf" stroke-width="1.2"/>
      ${[-34, -38, -42].map(y => `<circle cx="0" cy="${y}" r=".9" fill="#d8b56a"/>`).join('')}
      <ellipse cx="-8.4" cy="-46" rx="2.6" ry="1.2" fill="#c9a35d"/><ellipse cx="8.4" cy="-46" rx="2.6" ry="1.2" fill="#c9a35d"/>
      <circle cx="-11.2" cy="-29" r="2" fill="#e6caad"/><circle cx="11.2" cy="-29" r="2" fill="#e6caad"/>
      <path d="M-7 -52Q-7 -44 0 -42Q7 -44 7 -52Q4 -49 0 -49Q-4 -49 -7 -52Z" fill="#efe9df"/>
      <path d="M-7 -58.5Q-8.6 -54 -7 -50M7 -58.5Q8.6 -54 7 -50" fill="none" stroke="#efe9df" stroke-width="2"/>
      <path d="M-2.6 -48.2H2.6" stroke="#5b3d33" stroke-width="1"/>
      <path d="M-3.6 -51.4Q0 -49.4 3.6 -51.4" fill="none" stroke="#f6f1e8" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="-2.4" cy="-55.6" r=".8" fill="#2f2a28"/><circle cx="2.4" cy="-55.6" r=".8" fill="#2f2a28"/>
      <circle cx="-3.9" cy="-52.8" r="1.3" fill="#c97c6e" opacity=".55"/><circle cx="3.9" cy="-52.8" r="1.3" fill="#c97c6e" opacity=".55"/>
      <circle cx="0" cy="-53.4" r="1.1" fill="#d6a48a"/>
      <rect x="-7" y="-63.4" width="14" height="2.4" fill="#c9a35d"/>
      <path d="M-4.6 -72V-66" stroke="#4a4442" stroke-width="1.2" opacity=".7"/>
    </g>`;
}

function slippersAndBook() {
  return `${shadow(92, 735, 18, 2.4, .3)}
    ${inked(`<path d="M75.6 734C74 728 78.4 722 86.6 721C92.6 720.4 96.4 724 101.4 725.8C105.4 727.4 108.4 728.4 108.2 732.4L108 734Z" fill="${C.felt}"/>`)}
    <path d="M93.6 724.6C97 722.4 104.2 723.4 107.4 727.4C103 728 98 727.2 93.6 724.6Z" fill="#6f6a63"/>
    <path d="M75.4 734H108.4V736.2H76.4Z" fill="#7d6a55"/>
    <path d="M82.6 726.4C81 724.4 78.4 725.6 79.6 727.8L82.6 730.4L85.4 727.8C86.6 725.6 84 724.4 82.6 726.4Z" fill="${C.rose}"/>
    ${shadow(116, 743, 16, 2.4, .28)}
    <g transform="rotate(-16 115 738)">
      ${inked(`<path d="M100 740C100 733 108 729 118 730C128 731 132 736 130 741C128 745 120 745 112 744C106 744 100 744 100 740Z" fill="${C.felt}"/>`)}
      <path d="M102.6 739.6C102.6 734.6 109 731.8 117.6 732.6C125.6 733.4 128.6 736.6 127.6 740.4C126 743 119.6 742.8 112.6 742.2C107 742 102.6 742.4 102.6 739.6Z" fill="#b29f84"/>
      <path d="M104.6 739.4C105 735.6 110 734 117 734.6C123.4 735.2 126 737.4 125.6 739.8" fill="none" stroke="#8a7760" stroke-width=".7" stroke-dasharray="1.6 1.4"/>
    </g>
    ${shadow(151, 756, 22, 2.4, .3)}
    <path d="M134 756.6L151 746.6L169 754.4Z" fill="#efe6d4"/>
    ${inked(`<path d="M128.6 757.4L150.6 743.6L152.2 745.6L132.6 758.6Z" fill="#6f8070"/><path d="M150.6 743.6L173 752.6L171 755.2L152.2 745.6Z" fill="#62725f"/>`)}
    <path d="M140 751.2L143.6 749" stroke="${C.mustard}" stroke-width="1.6"/>`;
}

function logBasket(rnd) {
  const weave = [];
  for (let y = 671, row = 0; y < 703; y += 5, row++) {
    for (let x = 12 + (row % 2) * 3; x < 60; x += 6) weave.push(`M${f(x)} ${y}q3 -2.2 6 0`);
  }
  return `${shadow(42, 708, 42, 4.4, .3)}
    <g transform="translate(42 708) scale(1.45) translate(-36 -706)">
    <g transform="rotate(-14 28 662)">${inked(`<rect x="21" y="632" width="13" height="40" rx="6" fill="${C.birch}"/>`)}<path d="M24 642v4M29 652v5M25 660v3" stroke="${C.birchMark}" stroke-width="1.8" stroke-linecap="round"/>${inked(`<ellipse cx="27.5" cy="633" rx="6.5" ry="3" fill="${C.birchEnd}"/>`, { w: .8 })}</g>
    <g transform="rotate(9 44 662)">${inked(`<rect x="37" y="626" width="14" height="46" rx="6.5" fill="#efe9de"/>`)}<path d="M41 636v5M46 648v4M41 656v3" stroke="${C.birchMark}" stroke-width="1.8" stroke-linecap="round"/>${inked(`<ellipse cx="44" cy="627" rx="7" ry="3" fill="${C.birchEnd}"/>`, { w: .8 })}</g>
    <g transform="rotate(-4 55 664)">${inked(`<rect x="49.5" y="642" width="11" height="30" rx="5.5" fill="#9b8f84"/>`)}${inked(`<ellipse cx="55" cy="643" rx="5.5" ry="2.6" fill="#c9b08a"/>`, { w: .8 })}</g>
    ${inked(`<path d="M10 666H62L58 704Q36 709 14 704Z" fill="#b48f63"/>`)}
    <path d="${weave.join('')}" fill="none" stroke="#8c6b47" stroke-width="1.1"/>
    ${inked(`<path d="M8 662Q36 666 64 662V668Q36 671 8 668Z" fill="#c39d70"/>`)}
    ${inked(`<path d="M38 661C46 659 58 659 65 663C67 676 65 690 61 700C57 705 51 705 48.5 699C47.5 686 44 674 38 661Z" fill="#a85a50"/>`)}
    <g clip-path="url(#who-throw)">
      <path d="M38 668H70M38 676H70M38 684H70M38 692H70" stroke="#e5d6c0" stroke-width="1.6" opacity=".75"/>
      <path d="M45 660V706M53 660V706M61 660V706" stroke="#e5d6c0" stroke-width="1.6" opacity=".55"/>
    </g>
    <path d="M49 700l-.6 4M52 702l0 4M55.5 702l.4 4M59 700l.8 3.6" stroke="#a85a50" stroke-width="1" stroke-linecap="round"/>
    </g>
    ${shadow(34, 736, 28, 3, .3)}
    <g transform="rotate(5 34 729)">${birchLog(rnd, 8, 62, 729, 6.4)}</g>`;
}

function firInBucket(rnd) {
  const tiers = [];
  for (let k = 0; k < 6; k++) {
    const top = 592 + k * 13.5;
    const bottom = top + 22;
    const half = 9 + k * 6.2;
    const cx = 366 + (rnd() - .5) * 1.6;
    const n = 3 + Math.floor(k / 2);
    let edge = '';
    for (let s = 0; s < n; s++) {
      const x0 = cx - half + (s / n) * half * 2;
      const x1 = cx - half + ((s + 1) / n) * half * 2;
      edge += `Q${f((x0 + x1) / 2)} ${f(bottom + 3 + rnd() * 2)} ${f(x1)} ${f(bottom - (s === n - 1 ? 0 : 1.5 + rnd() * 1.5))}`;
    }
    tiers.push(inked(`<path d="M${f(cx)} ${top}C${f(cx - half * .3)} ${top + 6} ${f(cx - half * .8)} ${bottom - 6} ${f(cx - half)} ${bottom}${edge}C${f(cx + half * .8)} ${bottom - 6} ${f(cx + half * .3)} ${top + 6} ${f(cx)} ${top}Z" fill="${k % 2 ? C.moss : C.sageDark}"/>`, { o: .5 }));
    tiers.push(`<path d="M${f(cx - half * .5)} ${f(bottom - 7)}q${f(half * .25)} -3 ${f(half * .5)} -1M${f(cx + half * .1)} ${f(bottom - 5)}q${f(half * .25)} -3 ${f(half * .5)} -1" fill="none" stroke="${C.sageLight}" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>`);
  }
  const beads = (x0, y0, cx, cy, x1, y1, n) => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return `<circle cx="${f((1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1)}" cy="${f((1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1)}" r="1.6" fill="#c9a77d"/>`;
  }).join('');
  const heart = (x, y) => inked(`<path d="M${x} ${y + 3.4}C${x - 5} ${y}  ${x - 3} ${y - 3.6} ${x} ${y - 1.4}C${x + 3} ${y - 3.6} ${x + 5} ${y} ${x} ${y + 3.4}Z" fill="${C.rose}"/>`, { w: .7 });
  return `${shadow(360, 708, 34, 3.6, .3)}
    ${inked(`<path d="M314 692H340V712H314Z" fill="#c2a27a"/><path d="M314 692L319 687H345L340 692Z" fill="#d3b68f"/><path d="M340 692L345 687V707L340 712Z" fill="#a98a62"/>`)}
    <path d="M327 692V712M314 702H340M321.5 689.5H342.5" stroke="#eadfcb" stroke-width="1"/>
    <path d="M327 689C322 684 320 688 324 690M327 689C333 684 334 688 330 690" fill="none" stroke="#eadfcb" stroke-width="1.1"/>
    <path d="M315 711C305 714 300 720 306 724C312 727 315 720 307 718" fill="none" stroke="${C.rose}" stroke-width="1.4" stroke-linecap="round"/>
    ${inked(`<path d="M344 676H390L386 706H348Z" fill="url(#who-zinc)"/><path d="M342 673.5H392V678H342Z" fill="#b3b7b4"/>`)}
    <path d="M345.5 685H388.6M347 698H387" stroke="#7b7f7d" stroke-width="1.4"/>
    <path d="M345.5 686.4H388.4M347 699.4H386.8" stroke="#c9cdca" stroke-width=".8"/>
    <path d="M378 688q3.4 4 0 8" fill="none" stroke="#d0d4d1" stroke-width="1.2"/>
    <path d="M344 680C337 690 339 700 346 702.5" fill="none" stroke="#6e7270" stroke-width="1.3"/>
    <g transform="rotate(2.6 366 706)">
      <rect x="363.5" y="662" width="5" height="13" fill="#6f5641"/>
      ${tiers.reverse().join('')}
      ${beads(347, 627, 366, 641, 385, 622, 9)}${beads(340, 654, 368, 672, 393, 647, 12)}
      ${heart(355, 650)}${heart(380, 668)}${heart(371, 618)}
      ${foldedStar(381, 637, 4.6, 8, '#dcc08a', '#bfa06a')}${foldedStar(350, 674, 4.6, -12, '#dcc08a', '#bfa06a')}
      ${foldedStar(366, 589, 8, 14, '#d6b265', '#b8954f')}
    </g>`;
}

export function fireplaceArt() {
  const rnd = seeded(20261224);
  return `<svg class="who-art" viewBox="0 0 400 760" aria-hidden="true">
    <defs>
      <radialGradient id="who-light" cx=".5" cy=".82" r=".62">
        <stop offset="0" stop-color="#ffb25c" stop-opacity=".38"/><stop offset=".5" stop-color="#ff9a4c" stop-opacity=".1"/><stop offset="1" stop-color="#ff9a4c" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="who-box" cx=".5" cy="1" r=".95">
        <stop offset="0" stop-color="#f4a95e"/><stop offset=".2" stop-color="#b8532e"/><stop offset=".48" stop-color="#36201a"/><stop offset="1" stop-color="#1b1513"/>
      </radialGradient>
      <radialGradient id="who-soot" cx=".5" cy=".62" r=".5">
        <stop offset="0" stop-color="#2c231e" stop-opacity=".3"/><stop offset=".55" stop-color="#2c231e" stop-opacity=".1"/><stop offset="1" stop-color="#2c231e" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="who-oak" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#d1b38d"/><stop offset=".55" stop-color="#c2a079"/><stop offset="1" stop-color="#a7845f"/>
      </linearGradient>
      <linearGradient id="who-wax" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#e2d5bf"/><stop offset=".5" stop-color="#f4ecdf"/><stop offset="1" stop-color="#d3c3a8"/>
      </linearGradient>
      <linearGradient id="who-zinc" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#9da1a0"/><stop offset=".35" stop-color="#bcc0bd"/><stop offset="1" stop-color="#868a88"/>
      </linearGradient>
      <linearGradient id="who-night" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0c1529"/><stop offset=".6" stop-color="#1b1a33"/><stop offset="1" stop-color="#2c2140"/>
      </linearGradient>
      <linearGradient id="who-aurora" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9f8cff" stop-opacity="0"/><stop offset=".45" stop-color="#9f8cff" stop-opacity=".25"/>
        <stop offset=".8" stop-color="#5ff0b0" stop-opacity=".7"/><stop offset="1" stop-color="#9dffd2" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="who-bulb"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
      <filter id="who-blur"><feGaussianBlur stdDeviation="3"/></filter>
      <filter id="who-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>
      <filter id="who-soft-s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.2"/></filter>
      <!-- Drawn by hand: no edge quite ruler-straight. -->
      <filter id="who-hand" x="-3%" y="-3%" width="106%" height="106%">
        <feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="7" result="warp"/>
        <feDisplacementMap in="SourceGraphic" in2="warp" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <pattern id="who-ging" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#f6eee2"/><rect width="2.5" height="5" fill="#d0574f" opacity=".55"/><rect width="5" height="2.5" fill="#d0574f" opacity=".55"/></pattern>
      <clipPath id="who-glass"><rect x="261" y="73" width="110" height="182"/></clipPath>
      <clipPath id="who-chimney"><rect x="64" y="392" width="272" height="308"/></clipPath>
      <clipPath id="who-firebox"><path d="M140 700V586Q140 542 200 542Q260 542 260 586V700Z"/></clipPath>
      <clipPath id="who-rug"><path d="M96 716L306 714L322 742L304 762H72Z"/></clipPath>
      <clipPath id="who-throw"><path d="M38 661C46 659 58 659 65 663C67 676 65 690 61 700C57 705 51 705 48.5 699C47.5 686 44 674 38 661Z"/></clipPath>
    </defs>
    <g filter="url(#who-hand)">
      ${shelf()}
      ${picture()}
      ${windowFrame()}
      ${wreath()}
      ${chimneyBreast(rnd)}
      ${hearthMug()}
      ${rug(rnd)}
      <ellipse cx="200" cy="728" rx="112" ry="18" fill="#ffb25c" opacity=".1" filter="url(#who-soft)"/>
      ${slippersAndBook()}
      ${nutcracker()}
      ${fireTools()}
      ${logBasket(rnd)}
      ${firInBucket(rnd)}
      ${mantel(rnd)}
    </g>
  </svg>
  <div class="who-flames" aria-hidden="true">
    <span class="who-flame is-outer"></span><span class="who-flame is-left"></span>
    <span class="who-flame is-right"></span><span class="who-flame is-inner"></span>
  </div>
  <div class="who-glow" aria-hidden="true"></div>
  <div class="who-snow sky-snow" aria-hidden="true">${'<span></span>'.repeat(WINDOW_SNOW)}</div>
  <div class="who-panes" aria-hidden="true">${windowPanes()}</div>
  <div class="who-star" aria-hidden="true" data-who-star><svg viewBox="-52 -52 104 104"><polygon points="${ADVENT_STAR}" fill="#fff0c8"/></svg></div>`;
}
