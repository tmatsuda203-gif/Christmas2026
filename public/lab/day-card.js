// The share card's drawn parts ("画像で保存", day-builder.js drawDayImage): the garland of fir
// with holly over its frame, the wreath with the day inside it, the two characters on their cream
// badges, the rules and the thread the stops hang on. The card's words and photos are drawn by
// the canvas over this.
//
// Drawn as the room is (day-room.js): flat shapes gone over with a line a little off them, like a
// print whose plates have slipped (a pale gold line here, to read on the night; the room's brown
// round the cream badges), the garland, wreath and holly warped slightly so no edge is
// ruler-straight, and every sprig and leaf a little different by a fixed seed, so the card is the
// same each time. The characters are drawn by hand already (scripts/build_characters.py).

import { inked, seeded, smooth } from './day-room.js';

const f = n => Math.round(n * 10) / 10;
const LINE = '#ecd6a8';
const BADGE = '#efe6d6';
const GOLD = '#f4d394';
// Fir, lighter than the room's so it reads on the night; holly darker and glossier; berries red.
const GREENS = ['#3d7a50', '#4a8a58', '#5a9862', '#33694a', '#6a9a66', '#7b9870'];
const STEM = '#3b5a3c';
const ROPE = ['#1d3829', '#28482f'];
const HOLLY = ['#2d6445', '#37734f', '#285a3e'];
const VEIN = '#79ab7a';
const BERRIES = ['#c4473d', '#b43d36', '#cf5547'];
const RIBBON = '#b5463e';
const RIBBON_FOLD = '#8e342f';

const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const toRad = deg => deg * Math.PI / 180;
const lens = (x, y, len, w, deg, fill) =>
  `<path d="M0 0Q${f(len / 2)} ${f(-w)} ${f(len)} 0Q${f(len / 2)} ${f(w)} 0 0Z" transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})" fill="${fill}"/>`;
// An uneven circle (a badge, a ring, a dot).
const roundish = (rnd, x, y, r, wobble = .025, n = 12) => smooth(Array.from({ length: n }, (_, i) => {
  const t = i / n * Math.PI * 2;
  const k = 1 + (rnd() - .5) * 2 * wobble;
  return [x + Math.cos(t) * r * k, y + Math.sin(t) * r * k];
}));

// A sprig of fir: a slightly bent stem from (x, y) towards deg, short leaves either side that get
// smaller to its tip.
function sprig(rnd, x, y, deg, len) {
  const a = toRad(deg);
  const ex = x + Math.cos(a) * len;
  const ey = y + Math.sin(a) * len;
  const bend = (rnd() - .5) * len * .3;
  const mx = (x + ex) / 2 - Math.sin(a) * bend;
  const my = (y + ey) / 2 + Math.cos(a) * bend;
  const base = pick(rnd, GREENS);
  const count = 6 + Math.floor(rnd() * 3);
  const leaves = Array.from({ length: count }, (_, i) => {
    const t = .15 + .85 * i / (count - 1);
    const px = (1 - t) ** 2 * x + 2 * (1 - t) * t * mx + t * t * ex;
    const py = (1 - t) ** 2 * y + 2 * (1 - t) * t * my + t * t * ey;
    const side = i % 2 ? 1 : -1;
    return lens(px, py, 16 - 6 * t + rnd() * 3, 3.8 + rnd() * 1.6, deg + side * (36 + rnd() * 24), rnd() < .7 ? base : pick(rnd, GREENS));
  });
  leaves.push(lens(ex, ey, 11 + rnd() * 3, 3.6, deg + (rnd() - .5) * 20, base));
  return `<path d="M${f(x)} ${f(y)}Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}" fill="none" stroke="${STEM}" stroke-width="1.6" stroke-linecap="round"/>`
    + inked(leaves.join(''), { ink: LINE, o: .24, w: .9, dx: 1.1, dy: -.8 });
}

// A holly leaf from (x, y) towards deg: soft points along both edges, scalloped between, its
// middle vein lighter.
function hollyLeaf(rnd, x, y, len, deg) {
  const w = len * (.27 + rnd() * .06);
  const points = 4;
  const shape = t => Math.sin(Math.PI * t) ** .7;
  const edge = side => Array.from({ length: points + 1 }, (_, i) => {
    const t = i / points;
    return [len * t, i === 0 || i === points ? 0 : side * w * shape(t) * (1.05 + (rnd() - .5) * .25)];
  });
  const scallop = (from, to, side) => {
    const t = (from[0] + to[0]) / 2 / len;
    return `Q${f(len * t)} ${f(side * w * shape(t) * .6)} ${f(to[0])} ${f(to[1])}`;
  };
  const upper = edge(-1);
  const lower = edge(1);
  let d = 'M0 0';
  for (let i = 1; i <= points; i++) d += scallop(upper[i - 1], upper[i], -1);
  for (let i = points - 1; i >= 0; i--) d += scallop(lower[i + 1], lower[i], 1);
  const leaf = `<path d="${d}Z" fill="${pick(rnd, HOLLY)}"/>`;
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})">${inked(leaf, { ink: LINE, o: .5, w: 1.1, dx: 1.3, dy: -1 })}`
    + `<path d="M${f(len * .06)} 0Q${f(len * .5)} ${f((rnd() - .5) * w * .3)} ${f(len * .9)} 0" fill="none" stroke="${VEIN}" stroke-width="1" stroke-linecap="round" opacity=".8"/></g>`;
}

function berries(rnd, x, y, count, r) {
  return Array.from({ length: count }, (_, i) => {
    const a = i / count * Math.PI * 2 + rnd();
    const d = count > 1 ? r * (.9 + rnd() * .4) : 0;
    const bx = x + Math.cos(a) * d;
    const by = y + Math.sin(a) * d;
    const br = r * (.85 + rnd() * .3);
    return inked(`<circle cx="${f(bx)}" cy="${f(by)}" r="${f(br)}" fill="${pick(rnd, BERRIES)}"/>`, { ink: LINE, o: .55, w: 1, dx: 1, dy: -.8 })
      + `<circle cx="${f(bx - br * .35)}" cy="${f(by - br * .38)}" r="${f(br * .28)}" fill="#fff4e4" opacity=".7"/>`;
  }).join('');
}

// Holly leaves fanned out from a point, towards the given directions, berries in their middle.
function holly(rnd, x, y, size, directions, count = 3) {
  const leaves = directions.map(deg => hollyLeaf(rnd, x, y, size * (.85 + rnd() * .3), deg + (rnd() - .5) * 14)).join('');
  return leaves + berries(rnd, x, y, count, size * .13);
}

// Points along a rounded rectangle, clockwise from its top left, every step: where, which way it
// runs (degrees) and how far along it is.
function aroundFrame(width, height, m, r, step) {
  const parts = [
    ['line', m + r, m, width - m - r, m], ['arc', width - m - r, m + r, -90],
    ['line', width - m, m + r, width - m, height - m - r], ['arc', width - m - r, height - m - r, 0],
    ['line', width - m - r, height - m, m + r, height - m], ['arc', m + r, height - m - r, 90],
    ['line', m, height - m - r, m, m + r], ['arc', m + r, m + r, 180]
  ];
  const points = [];
  let along = 0;
  for (const [kind, a, b, c, d] of parts) {
    const length = kind === 'line' ? Math.hypot(c - a, d - b) : Math.PI * r / 2;
    for (let s = 0; s < length; s += step) {
      if (kind === 'line') {
        const t = s / length;
        points.push({ x: a + (c - a) * t, y: b + (d - b) * t, deg: Math.atan2(d - b, c - a) * 180 / Math.PI, along: along + s });
      } else {
        const angle = c + s / r * 180 / Math.PI;
        points.push({ x: a + Math.cos(toRad(angle)) * r, y: b + Math.sin(toRad(angle)) * r, deg: angle + 90, along: along + s });
      }
    }
    along += length;
  }
  return { points, length: along };
}

// The garland over the frame: a dark rope of needles, sprigs laid along it the one way round,
// berries here and there, and holly at each corner, no two corners alike.
function garland(width, height) {
  const rnd = seeded(1223);
  const m = 46;
  const corner = 34;
  const phase = [rnd() * 9, rnd() * 9];
  const sway = along => Math.sin(along / 47 + phase[0]) * 2.6 + Math.sin(along / 131 + phase[1]) * 3.4;
  const out = (p, by) => [p.x + Math.cos(toRad(p.deg - 90)) * by, p.y + Math.sin(toRad(p.deg - 90)) * by];
  const rope = aroundFrame(width, height, m, corner, 24).points.map(p => out(p, sway(p.along)));
  const ropes = ROPE.map((color, i) => `<path d="${smooth(rope)}" fill="none" stroke="${color}" stroke-width="${i ? 13 : 22}" stroke-linejoin="round"/>`).join('');
  const step = 13;
  const { points, length } = aroundFrame(width, height, m, corner, step);
  const sprigs = points.map(p => {
    const [x, y] = out(p, sway(p.along) + (rnd() - .5) * 14);
    return sprig(rnd, x, y, p.deg + (rnd() - .5) * 64, 32 + rnd() * 14);
  }).join('');
  const corners = [[m, m], [width - m, m], [width - m, height - m], [m, height - m]];
  const nearCorner = (x, y) => corners.some(([cx, cy]) => Math.hypot(x - cx, y - cy) < 110);
  let clusters = '';
  for (let s = 120 + rnd() * 80; s < length; s += 150 + rnd() * 230) {
    const p = points[Math.min(points.length - 1, Math.floor(s / step))];
    const [x, y] = out(p, sway(p.along) + (rnd() - .5) * 8);
    if (!nearCorner(x, y)) clusters += berries(rnd, x, y, 2 + Math.floor(rnd() * 2), 5.6);
  }
  // Each corner its own: the leaves follow the two edges and one turns in, a different number of
  // berries, one corner with a fourth leaf.
  const sprays = [[[-6, 96, 38], 3], [[184, 88, 140, 112], 4], [[178, 268, 222], 2], [[4, 272, 318], 3]]
    .map(([directions, count], i) => holly(rnd, ...corners[i], 50 + rnd() * 12, directions, count)).join('');
  return ropes + sprigs + clusters + sprays;
}

// The wreath round (x, y): a ring of fir sprigs the one way round, holly low on the left and a
// little on the right, berries, and a red ribbon bow at the top whose loops and tails are not
// quite a pair.
function wreath({ x, y, r }) {
  const rnd = seeded(2312);
  const rope = ROPE.map((color, i) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="none" stroke="${color}" stroke-width="${i ? 26 : 40}"/>`).join('');
  const count = 104;
  const sprigs = Array.from({ length: count }, (_, i) => {
    const angle = i / count * 360 + (rnd() - .5) * 4;
    const at = r + (rnd() - .5) * 24;
    return sprig(rnd, x + Math.cos(toRad(angle)) * at, y + Math.sin(toRad(angle)) * at, angle + 90 + (rnd() - .5) * 50, 28 + rnd() * 12);
  }).join('');
  const on = (angle, at = r) => [x + Math.cos(toRad(angle)) * at, y + Math.sin(toRad(angle)) * at];
  const sprays = holly(rnd, ...on(146), 46, [60, 170, 238], 3) + holly(rnd, ...on(22, r + 4), 34, [-30, 70], 2);
  const dots = [[200, 2], [262, 3], [318, 2], [76, 3], [104, 2]].map(([angle, n]) => berries(rnd, ...on(angle, r + (rnd() - .5) * 14), n, 5.4)).join('');
  const bow = `<g transform="translate(${f(x)} ${f(y - r - 4)}) scale(1.35)">${inked(
    '<path d="M0 0C-9 -14 -34 -17 -35 -2C-35 10 -14 8 0 0Z" fill="' + RIBBON + '"/>'
    + '<path d="M0 0C9 -12 30 -16 31 -3C32 8 13 9 0 0Z" fill="' + RIBBON + '"/>'
    + '<path d="M-3 3C-8 14 -13 27 -21 41L-13 38L-9 47C-4 31 -1 17 3 4Z" fill="' + RIBBON + '"/>'
    + '<path d="M3 3C9 13 14 22 17 33L10 31L6 40C5 28 2 16 -2 4Z" fill="' + RIBBON + '"/>'
    + '<ellipse cx="0" cy="1" rx="6.2" ry="5.6" fill="' + RIBBON_FOLD + '"/>', { ink: LINE, o: .6, w: 1, dx: 1, dy: -.8 })}`
    + `<path d="M-5 -1Q-17 -7 -29 -4M5 -1Q15 -7 26 -5" fill="none" stroke="${RIBBON_FOLD}" stroke-width="1.3" stroke-linecap="round" opacity=".7"/></g>`;
  return rope + sprigs + sprays + dots + bow;
}

// A rule across with the two people's colors meeting in the gold, slightly uneven, a little
// holly where they meet.
function rules(width, ys, left, right) {
  const rnd = seeded(2026);
  const gradient = `<linearGradient id="card-rule" gradientUnits="userSpaceOnUse" x1="170" y1="0" x2="${width - 170}" y2="0">`
    + `<stop offset="0" stop-color="${left}" stop-opacity="0"/><stop offset=".14" stop-color="${left}"/><stop offset=".5" stop-color="${GOLD}"/>`
    + `<stop offset=".86" stop-color="${right}"/><stop offset="1" stop-color="${right}" stop-opacity="0"/></linearGradient>`;
  const half = (y, from, to) => smooth(Array.from({ length: 5 }, (_, i) => [from + (to - from) * i / 4, y + (rnd() - .5) * 2.2]), false);
  const lines = ys.map(y => `<path d="${half(y, 170, width / 2 - 44)}${half(y, width / 2 + 44, width - 170)}" fill="none" stroke="url(#card-rule)" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`).join('');
  const sprays = ys.map(y => holly(rnd, width / 2, y, 24, [195 + rnd() * 10, -12 + rnd() * 10], 2)).join('');
  return { gradient, lines, holly: sprays };
}

// A fine gold line inside the garland, ruled by hand: four strokes, none quite straight, each
// running a little past the corner.
function innerFrame(width, height) {
  const rnd = seeded(84);
  const m = 84;
  const stroke = (x1, y1, x2, y2) => {
    const [dx, dy] = [Math.sign(x2 - x1), Math.sign(y2 - y1)];
    const over = () => 3 + rnd() * 6;
    const [a, b] = [over(), over()];
    return smooth(Array.from({ length: 6 }, (_, i) => {
      const t = i / 5;
      return [x1 - dx * a + (x2 - x1 + dx * (a + b)) * t + (rnd() - .5) * 1.4 * Math.abs(dy),
        y1 - dy * a + (y2 - y1 + dy * (a + b)) * t + (rnd() - .5) * 1.4 * Math.abs(dx)];
    }), false);
  };
  const sides = [[m, m, width - m, m], [width - m, m, width - m, height - m], [width - m, height - m, m, height - m], [m, height - m, m, m]];
  return `<path d="${sides.map(side => stroke(...side)).join('')}" fill="none" stroke="${GOLD}" stroke-width="1.2" stroke-linecap="round" opacity=".3"/>`;
}

// The thread down the stops, and a dot at each.
function thread({ x, top, bottom, dots }) {
  const rnd = seeded(1500);
  const steps = Math.max(2, Math.round((bottom - top) / 60));
  const line = Array.from({ length: steps + 1 }, (_, i) => [x + (rnd() - .5) * 1.4, top + (bottom - top) * i / steps]);
  return `<path d="${smooth(line, false)}" fill="none" stroke="${GOLD}" stroke-width="1.8" stroke-linecap="round" opacity=".42"/>`
    + dots.map(y => `<path d="${roundish(rnd, x, y, 7, .06, 8)}" fill="#1b1a33" stroke="${GOLD}" stroke-width="2.2"/>`
      + `<circle cx="${f(x + (rnd() - .5) * .8)}" cy="${f(y)}" r="2.6" fill="${GOLD}"/>`).join('');
}

// A character on a cream badge in a ring of their color. The picture is already drawn by hand
// (scripts/build_characters.py), so it goes in as it is, outside the layer's warp.
function badge({ x, y, r, color, picture }, i) {
  const rnd = seeded(48 + i);
  const disc = roundish(rnd, x, y, r);
  const inner = picture.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const face = inner ? `<g clip-path="url(#card-badge-${i})"><svg x="${f(x - r)}" y="${f(y - r)}" width="${f(r * 2)}" height="${f(r * 2)}" viewBox="0 0 48 48">`
    + `${inner}</svg></g>` : '';
  return {
    clip: `<clipPath id="card-badge-${i}"><path d="${disc}"/></clipPath>`,
    drawn: inked(`<path d="${disc}" fill="${BADGE}"/>`, { o: .5, w: 1.4, dx: 1.4, dy: -1 }) + face
      + `<path d="${roundish(rnd, x, y, r + 3.5, .02)}" fill="none" stroke="${color}" stroke-width="3.4"/>`
  };
}

async function pictureOf(src) {
  if (!src) return '';
  try {
    const response = await fetch(src);
    return response.ok ? await response.text() : '';
  } catch {
    return '';
  }
}

// The drawn layer for a card width by height, as an image to draw under the words (null if it
// could not be made). wreath: { x, y, r }; faces: [{ x, y, r, color, src }] (src: the character's
// picture, '' for none); ruleAt: the
// rules' heights; stops: { x, top, bottom, dots }; left, right: the two people's colors.
export async function cardArt({ width, height, wreath: ring, faces, ruleAt, stops, left, right }) {
  const pictures = await Promise.all(faces.map(face => pictureOf(face.src)));
  const badges = faces.map((face, i) => badge({ ...face, picture: pictures[i] }, i));
  const rule = rules(width, ruleAt, left, right);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>`
    + `<filter id="card-hand" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">`
    + '<feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="23" result="warp"/>'
    + '<feDisplacementMap in="SourceGraphic" in2="warp" scale="3.6" xChannelSelector="R" yChannelSelector="G"/></filter>'
    + rule.gradient + badges.map(b => b.clip).join('') + '</defs>'
    + innerFrame(width, height) + rule.lines + thread(stops)
    + `<g filter="url(#card-hand)">${garland(width, height)}${wreath(ring)}${rule.holly}</g>${badges.map(b => b.drawn).join('')}</svg>`;
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}
