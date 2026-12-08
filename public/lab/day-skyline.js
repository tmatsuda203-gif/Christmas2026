// The view behind the tree: Santa Claus Village before an area is chosen, and a night skyline for
// each area that fades in when that area goes on the star. Drawn once as SVG: far, middle and
// near rows of buildings with lit windows (a few slowly blink), and each area's landmarks at the
// sides, where the tree leaves room.
// The view box is 400 x 300 with the ground at the bottom; rows run on past both sides for wide
// screens. Nothing here takes a tap.

const NS = 'http://www.w3.org/2000/svg';
const GROUND = 300;
const FAR = '#262b55';
const MID = '#1b1e3f';
const NEAR = '#12142b';
const WARM = '#ffd98a';
const COOL = '#c9dcff';

// The same buildings on every visit: a small seeded random.
function seeded(seed) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

function windows(rand, x, top, width, height, { lit = .32, size = 1.6 } = {}) {
  let out = '';
  const gap = size * 2.1;
  for (let wy = top + 4; wy < GROUND - 6; wy += gap * 1.25) {
    for (let wx = x + 2.5; wx < x + width - 2.5 - size; wx += gap) {
      if (rand() > lit) continue;
      const color = rand() < .8 ? WARM : COOL;
      const blink = rand() < .12 ? ` class="blink b${1 + Math.floor(rand() * 3)}"` : '';
      out += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="${size}" height="${(size * 1.3).toFixed(1)}" fill="${color}" opacity="${(.45 + rand() * .5).toFixed(2)}"${blink}/>`;
    }
  }
  return out;
}

// A row of plain buildings between from and to.
function row(rand, { from, to, low, high, narrow, wide, fill, lit, opacity = 1, skip = [] }) {
  let out = `<g opacity="${opacity}">`;
  for (let x = from; x < to;) {
    const width = narrow + rand() * (wide - narrow);
    const height = low + rand() * (high - low);
    const clear = skip.some(([a, b]) => x + width > a && x < b);
    if (!clear) {
      const top = GROUND - height;
      out += `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${width.toFixed(1)}" height="${height.toFixed(1)}" fill="${fill}"/>`;
      if (rand() < .25) out += `<rect x="${(x + width / 2 - .4).toFixed(1)}" y="${(top - 6).toFixed(1)}" width=".8" height="6" fill="${fill}"/><circle cx="${(x + width / 2).toFixed(1)}" cy="${(top - 6.5).toFixed(1)}" r=".9" fill="#ff6b6b" class="blink b2"/>`;
      if (lit) out += windows(rand, x, top, width, height, { lit });
    }
    x += width + rand() * 3;
  }
  return `${out}</g>`;
}

// ---- Landmarks -------------------------------------------------------------------------------

function tokyoTower(x, height) {
  const t = GROUND - height;
  const at = f => GROUND - height * f;
  const legs = `M${x - 24} ${GROUND} L${x - 11} ${at(.38)} L${x - 6} ${at(.63)} L${x - 1.6} ${at(.93)} L${x} ${t} L${x + 1.6} ${at(.93)} L${x + 6} ${at(.63)} L${x + 11} ${at(.38)} L${x + 24} ${GROUND} L${x + 15} ${GROUND} L${x + 6} ${at(.3)} L${x - 6} ${at(.3)} L${x - 15} ${GROUND} Z`;
  return `<g class="glow-warm">
    <path d="${legs}" fill="url(#tower)"/>
    <rect x="${x - 13}" y="${at(.4)}" width="26" height="5" rx="1" fill="#ffd2a1"/>
    <rect x="${x - 6.5}" y="${at(.66)}" width="13" height="3.5" rx="1" fill="#ffd2a1"/>
    <path d="M${x - 9} ${at(.3)} L${x + 9} ${at(.3)} M${x - 8} ${at(.2)} L${x + 8} ${at(.2)} M${x - 4} ${at(.5)} L${x + 4} ${at(.5)} M${x - 3} ${at(.78)} L${x + 3} ${at(.78)}" stroke="#ffcf9a" stroke-width=".7" opacity=".7"/>
    <circle cx="${x}" cy="${t}" r="1.2" fill="#fff" class="blink b1"/>
  </g>`;
}

// A tall office tower with a lit crown, like Roppongi Hills Mori Tower.
function crownTower(rand, x, width, height) {
  const t = GROUND - height;
  return `<g>
    <path d="M${x} ${GROUND} L${x} ${t + 14} L${x + 5} ${t + 4} L${x + width - 5} ${t + 4} L${x + width} ${t + 14} L${x + width} ${GROUND} Z" fill="${MID}"/>
    <path d="M${x + 5} ${t + 4} L${x + width - 5} ${t + 4} L${x + width - 9} ${t} L${x + 9} ${t} Z" fill="#30366a"/>
    <rect x="${x + 2}" y="${t + 10}" width="${width - 4}" height="1.4" fill="${COOL}" opacity=".8"/>
    ${windows(rand, x + 1, t + 16, width - 2, height - 16, { lit: .42 })}
  </g>`;
}

// A slender tower with a stepped top, like Tokyo Midtown.
function slimTower(rand, x, width, height) {
  const t = GROUND - height;
  return `<g opacity=".85">
    <rect x="${x}" y="${t + 10}" width="${width}" height="${height - 10}" fill="${FAR}"/>
    <rect x="${x + 2}" y="${t + 4}" width="${width - 4}" height="7" fill="${FAR}"/>
    <rect x="${x + width / 2 - .5}" y="${t - 4}" width="1" height="8" fill="${FAR}"/>
    ${windows(rand, x, t + 12, width, height - 12, { lit: .3 })}
  </g>`;
}

// Tokyo Station's Marunouchi building: a long three-storey front in red brick with white stone bands,
// a tall central pavilion, a big octagonal dome over each of the south and north halls (set in from
// the ends) and a raised pavilion at each end.
function tokyoStation(rand, from, to) {
  const BRICK = '#7a3a30';
  const SLATE = '#262a3b';
  const STONE = '#eadfca';
  const base = GROUND - 30;
  const width = to - from;
  const mid = from + width / 2;
  const domes = [from + width * .17, to - width * .17];
  const block = (x, w, h) => {
    let out = `<rect x="${(x - w / 2).toFixed(1)}" y="${GROUND - h}" width="${w}" height="${h}" fill="${BRICK}"/>`;
    // White stone bands between the storeys.
    for (const f of [.36, .68]) out += `<rect x="${(x - w / 2).toFixed(1)}" y="${(GROUND - h * f).toFixed(1)}" width="${w}" height="1.2" fill="${STONE}" opacity=".75"/>`;
    return out;
  };
  // The long wings, three rows of lit windows.
  let out = block(mid, width, 30);
  for (const wy of [base + 4, base + 13, base + 22]) {
    for (let wx = from + 3; wx < to - 3; wx += 4.6) out += `<rect x="${wx.toFixed(1)}" y="${wy}" width="1.8" height="3.6" rx=".9" fill="${WARM}" opacity="${(.5 + rand() * .45).toFixed(2)}"/>`;
  }
  out += `<rect x="${from}" y="${base - 1.5}" width="${width}" height="1.5" fill="${SLATE}"/>`;
  // End pavilions: a little taller, with a hipped roof.
  for (const x of [from + 7, to - 7]) {
    out += block(x, 16, 38) + `<path d="M${x - 9} ${GROUND - 38} L${x - 5} ${GROUND - 46} L${x + 5} ${GROUND - 46} L${x + 9} ${GROUND - 38} Z" fill="${SLATE}"/>`;
  }
  // The central pavilion with its steep roof.
  out += block(mid, 34, 44) + `<path d="M${mid - 19} ${GROUND - 44} L${mid - 9} ${GROUND - 60} L${mid + 9} ${GROUND - 60} L${mid + 19} ${GROUND - 44} Z" fill="${SLATE}"/>`
    + `<rect x="${mid - 6}" y="${GROUND - 20}" width="12" height="20" rx="6" fill="${WARM}" opacity=".55"/>`;
  // The domes: a tall square hall, an octagonal dome on it, a small lantern on top.
  for (const x of domes) {
    out += block(x, 34, 48)
      + `<rect x="${x - 18}" y="${GROUND - 49.5}" width="36" height="2" fill="${STONE}" opacity=".8"/>`
      + `<path d="M${x - 16} ${GROUND - 48} L${x - 15} ${GROUND - 60} Q${x - 12} ${GROUND - 72} ${x - 4} ${GROUND - 76} L${x + 4} ${GROUND - 76} Q${x + 12} ${GROUND - 72} ${x + 15} ${GROUND - 60} L${x + 16} ${GROUND - 48} Z" fill="${SLATE}"/>`
      + `<path d="M${x - 5.5} ${GROUND - 48} L${x - 4.5} ${GROUND - 75} M${x + 5.5} ${GROUND - 48} L${x + 4.5} ${GROUND - 75} M${x - 15} ${GROUND - 60} L${x + 15} ${GROUND - 60}" stroke="${STONE}" stroke-width=".5" opacity=".45"/>`
      + `<rect x="${x - 3}" y="${GROUND - 82}" width="6" height="6" fill="${SLATE}"/><path d="M${x - 3.5} ${GROUND - 82} L${x} ${GROUND - 87} L${x + 3.5} ${GROUND - 82} Z" fill="${SLATE}"/>`
      + `<rect x="${x - 8}" y="${GROUND - 40}" width="16" height="12" rx="8" fill="${WARM}" opacity=".5"/>`;
  }
  return `<g class="glow-warm">${out}</g>`;
}

// Rainbow Bridge: two towers, the main cables in lights, the deck over the water.
function rainbowBridge(x1, x2, deck) {
  const towerTop = deck - 78;
  const cable = (a, b, sag) => `M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${sag} ${b.x} ${b.y}`;
  const main = cable({ x: x1, y: towerTop + 4 }, { x: x2, y: towerTop + 4 }, deck - 6);
  const lights = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const x = (1 - t) ** 2 * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t ** 2 * x2;
    const y = (1 - t) ** 2 * (towerTop + 4) + 2 * (1 - t) * t * (deck - 6) + t ** 2 * (towerTop + 4);
    lights.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r=".9" fill="#fff6e6"/>`);
  }
  const tower = x => `<rect x="${x - 5}" y="${towerTop}" width="3" height="${GROUND - towerTop}" fill="#dfe6ff"/><rect x="${x + 2}" y="${towerTop}" width="3" height="${GROUND - towerTop}" fill="#dfe6ff"/>
    <rect x="${x - 5}" y="${towerTop + 10}" width="10" height="2" fill="#dfe6ff"/><rect x="${x - 5}" y="${towerTop + 40}" width="10" height="2" fill="#dfe6ff"/>`;
  return `<g class="glow-cool">
    <path d="${main}" fill="none" stroke="#e7edff" stroke-width="1"/>
    <path d="${cable({ x: x1 - 60, y: deck }, { x: x1, y: towerTop + 4 }, deck - 20)}" fill="none" stroke="#e7edff" stroke-width="1"/>
    <path d="${cable({ x: x2, y: towerTop + 4 }, { x: x2 + 60, y: deck }, deck - 20)}" fill="none" stroke="#e7edff" stroke-width="1"/>
    ${lights.join('')}
    ${tower(x1)}${tower(x2)}
    <rect x="${x1 - 80}" y="${deck}" width="${x2 - x1 + 160}" height="4" fill="#2b3160"/>
    <rect x="${x1 - 80}" y="${deck}" width="${x2 - x1 + 160}" height="1" fill="url(#rainbow)"/>
  </g>`;
}

function water(top, seed) {
  const rand = seeded(seed);
  let streaks = '';
  for (let i = 0; i < 26; i++) {
    const x = -300 + rand() * 1000;
    const y = top + 4 + rand() * (GROUND - top - 6);
    streaks += `<rect x="${x.toFixed(0)}" y="${y.toFixed(1)}" width="${(6 + rand() * 18).toFixed(0)}" height=".8" fill="${rand() < .7 ? WARM : COOL}" opacity="${(.2 + rand() * .35).toFixed(2)}" class="shimmer s${1 + Math.floor(rand() * 3)}"/>`;
  }
  return `<rect x="-700" y="${top}" width="1800" height="${GROUND - top}" fill="url(#water)"/>${streaks}`;
}

// A railway bridge low over the river, a lit train crossing now and then.
function riverBridge(y) {
  let piers = '';
  for (let x = -400; x < 800; x += 26) piers += `<rect x="${x}" y="${y + 3}" width="2.5" height="${GROUND - y - 3}" fill="${NEAR}"/>`;
  return `<g><rect x="-700" y="${y}" width="1800" height="4" fill="#2a2f58"/>${piers}
    <g class="train"><rect x="-80" y="${y - 4.5}" width="70" height="4.5" rx="1.5" fill="#cfd8ff"/><rect x="-78" y="${y - 3.6}" width="66" height="1.4" fill="${WARM}"/></g></g>`;
}

// Ginkgo trees lit gold, larger toward the edges as if the avenue ran toward you.
function ginkgoRow(rand, side) {
  let out = '';
  for (let i = 0; i < 9; i++) {
    const scale = .6 + i * .17;
    const x = side < 0 ? 150 - i * 23 : 250 + i * 23;
    const h = 34 * scale;
    out += `<rect x="${x - .8}" y="${GROUND - h * .35}" width="1.6" height="${h * .35}" fill="#1a1530"/>
      <path d="M${x} ${GROUND - h * 1.35} L${x + h * .42} ${GROUND - h * .3} L${x - h * .42} ${GROUND - h * .3} Z" fill="url(#ginkgo)" opacity="${(.7 + rand() * .3).toFixed(2)}"/>`;
  }
  return `<g class="glow-warm">${out}</g>`;
}

// The Meiji Memorial Picture Gallery: a pale hall under a stepped dome.
function pictureGallery(x) {
  return `<g class="glow-warm">
    <rect x="${x - 34}" y="${GROUND - 26}" width="68" height="26" fill="#c9b99a" opacity=".85"/>
    <rect x="${x - 12}" y="${GROUND - 40}" width="24" height="15" fill="#c9b99a" opacity=".9"/>
    <path d="M${x - 12} ${GROUND - 40} Q${x} ${GROUND - 60} ${x + 12} ${GROUND - 40} Z" fill="#b6a688"/>
    ${Array.from({ length: 9 }, (_, i) => `<rect x="${x - 30 + i * 7.2}" y="${GROUND - 20}" width="2.4" height="14" fill="${WARM}" opacity=".75"/>`).join('')}
  </g>`;
}

// ---- Santa Claus Village (Finland), before an area is chosen ---------------------------------

// Northern lights: a soft curtain high in the sky (above the view box, which draws outside
// itself), its bright green hem folding in slow waves and its glow fading up into violet. Thin
// separate rays read on a phone as needles drifting about, so the curtain is drawn as one sheet:
// slices placed edge to edge, then blurred together, with only broad, soft bands of light in it.
// It is a picture of its own (auroraLayer), so it can sway without the town being drawn again.
function aurora() {
  const rand = seeded(81);
  // The hem: about two folds across a phone's width. The curtain rises from it, taller and
  // brighter where a fold faces us.
  const hem = x => -150 + 30 * Math.sin(x / 52 + .5) + 8 * Math.sin(x / 23 + 1.1);
  const height = x => 100 + 30 * Math.sin(x / 52 + 2.2) + 12 * Math.sin(x / 31);
  const glow = x => .58 + .22 * Math.sin(x / 52 + 1.4) + .1 * Math.sin(x / 9 + rand() * .4);
  const slice = 3;
  let sheet = '';
  for (let x = -700; x < 1100; x += slice) {
    const top = hem(x) - height(x);
    sheet += `<rect x="${x}" y="${top.toFixed(1)}" width="${slice}" height="${height(x).toFixed(1)}" opacity="${glow(x).toFixed(2)}"/>`;
  }
  return `<g fill="url(#aurora-sheet)">
    <g filter="url(#aurora-haze)" opacity=".45">${sheet}</g>
    <g filter="url(#aurora-soft)">${sheet}</g>
  </g>`;
}

const AURORA_DEFS = `<defs>
  <linearGradient id="aurora-sheet" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#b9a4ff" stop-opacity="0"/>
    <stop offset=".35" stop-color="#9f8cff" stop-opacity=".22"/>
    <stop offset=".7" stop-color="#5ff0b0" stop-opacity=".55"/>
    <stop offset=".92" stop-color="#9dffd2" stop-opacity=".95"/>
    <stop offset="1" stop-color="#5ff0b0" stop-opacity="0"/>
  </linearGradient>
  <filter id="aurora-soft" filterUnits="userSpaceOnUse" x="-760" y="-360" width="1920" height="320"><feGaussianBlur stdDeviation="3.2"/></filter>
  <filter id="aurora-haze" filterUnits="userSpaceOnUse" x="-760" y="-360" width="1920" height="320"><feGaussianBlur stdDeviation="14"/></filter>
</defs>`;

// The aurora as a layer behind Santa Claus Village: the same view box, so it lines up with it.
function auroraLayer() {
  return `<div class="skyline-scene skyline-aurora" data-scene="default"><svg viewBox="0 0 400 ${GROUND}" preserveAspectRatio="xMidYMax meet" xmlns="${NS}">${AURORA_DEFS}${aurora()}</svg></div>`;
}

// The snowy ground in front, at night. Only the middle shows (the near trees leave room there for
// the tree on the page), and a flat bright white there read as a blot, not as snow: so the snow
// is moonlit blue, darker in the forest's shadow at the back, with a trodden path and sled tracks
// running from the front into the forest, soft drifts with blue shadows, and a snowman.
function snowfield() {
  const ground = `<path d="M-700 272 C-480 256 -260 266 -60 258 S 240 262 420 254 S 760 266 1100 258 L1100 300 L-700 300 Z" fill="url(#snow-ground)"/>`;
  const shade = `<rect x="-700" y="252" width="1800" height="22" fill="url(#snow-shade)"/>`;
  // The path narrows into the distance, bending once on its way to the forest.
  const path = `<path d="M158 300 C176 288 196 282 196 274 S 202 266 205 262 L211 262 C210 267 214 272 214 276 S 228 290 246 300 Z" fill="#7787b6" opacity=".55"/>`
    + `<path d="M176 300 C190 290 202 283 201 275 S 205 266 207 262 M226 300 C216 290 210 283 210 276 S 209 267 209.5 262" fill="none" stroke="#5f6f9f" stroke-width=".8" opacity=".6"/>`;
  // Drifts: a lit top and a blue shadow on the side away from the lanterns.
  const drift = (x, y, w, h) => `<path d="M${x - w} ${y} Q${x - w * .3} ${y - h} ${x + w * .2} ${y - h * .8} T${x + w} ${y} Z" fill="#c3cdea"/>`
    + `<path d="M${x + w * .15} ${y - h * .7} Q${x + w * .7} ${y - h * .4} ${x + w} ${y} L${x + w * .3} ${y} Z" fill="#8291c0" opacity=".55"/>`;
  return ground + shade + path + drift(150, 300, 26, 7) + drift(262, 300, 30, 8) + drift(118, 286, 14, 4) + drift(290, 284, 12, 3.5);
}

// A snowman by the path, with a scarf and a lit side.
function snowman(x, scale) {
  return `<g transform="translate(${x} ${GROUND - 3}) scale(${scale})">
    <ellipse cx="0" cy="0" rx="9" ry="1.8" fill="#6f7fae" opacity=".6"/>
    <circle cx="0" cy="-7" r="7.5" fill="#dfe6f7"/><circle cx="0" cy="-18" r="5.2" fill="#e8eefb"/>
    <path d="M2.5 -12.6 A7.5 7.5 0 0 1 2.5 -1.4 A9 9 0 0 0 2.5 -12.6 Z M1.8 -22.6 A5.2 5.2 0 0 1 1.8 -13.4 A6 6 0 0 0 1.8 -22.6 Z" fill="#a9b6dc" opacity=".7"/>
    <path d="M-4.4 -14.2 Q0 -12 4.4 -14.2 L4.6 -12.6 Q0 -10.6 -4.6 -12.6 Z M2 -12.8 L3.6 -8.6 L5.2 -9 L3.8 -13 Z" fill="#c8463c"/>
    <path d="M-3.8 -22 L3.8 -22 L3.2 -23.2 L2.6 -27.4 L-2.6 -27.4 L-3.2 -23.2 Z" fill="#2a1d24"/>
    <circle cx="-1.8" cy="-19.2" r=".55" fill="#2a1d24"/><circle cx="1.6" cy="-19.2" r=".55" fill="#2a1d24"/>
    <path d="M0 -17.8 L3.6 -17.2 L0 -16.8 Z" fill="#f08a3c"/>
    <path d="M-6.8 -9 L-12 -13.5 M-10.4 -12 L-12.4 -11.6 M6.8 -9 L11.6 -12.8" stroke="#3a2a2a" stroke-width=".8" stroke-linecap="round"/>
  </g>`;
}

// A snow-laden spruce: three tiers, each with a white cap.
function spruce(x, height, shade) {
  const base = GROUND - height * .08;
  let out = `<rect x="${x - height * .03}" y="${base}" width="${height * .06}" height="${height * .08}" fill="#2a2030"/>`;
  [[0, .42, .38], [.28, .34, .3], [.52, .25, .24]].forEach(([lift, half, tall]) => {
    const y = base - height * lift;
    const tip = y - height * (tall + .12);
    out += `<path d="M${x - height * half} ${y} L${x} ${tip} L${x + height * half} ${y} Z" fill="${shade}"/>`
      + `<path d="M${x - height * half * .55} ${(y + tip) / 2 + height * .04} L${x} ${tip} L${x + height * half * .55} ${(y + tip) / 2 + height * .04} Q${x} ${(y + tip) / 2 - height * .02} ${x - height * half * .55} ${(y + tip) / 2 + height * .04} Z" fill="#eef3ff" opacity=".9"/>`
      + `<path d="M${x - height * half} ${y} Q${x} ${y - height * .05} ${x + height * half} ${y}" fill="none" stroke="#eef3ff" stroke-width="${(height * .025).toFixed(2)}" stroke-linecap="round" opacity=".85"/>`;
  });
  return out;
}

function forest(seed) {
  const rand = seeded(seed);
  let far = '';
  let near = '';
  for (let x = -700; x < 1100; x += 7 + rand() * 9) far += spruce(x, 26 + rand() * 22, '#1f2c45');
  // Near trees only at the sides, where the tree on the page leaves room.
  for (let x = -700; x < 1100; x += 16 + rand() * 18) {
    if (x > 120 && x < 280) continue;
    near += spruce(x, 46 + rand() * 30, '#16233a');
  }
  return `<g opacity=".8" transform="translate(0 -26)">${far}</g><g>${near}</g>`;
}

// A log cabin with a snowy roof, warm windows and a little smoke from the chimney.
function cabin(x, width, height, { tower = false } = {}) {
  const wall = GROUND - height;
  const roof = wall - width * .42;
  let out = `<rect x="${x}" y="${wall}" width="${width}" height="${height}" fill="#4a2d22"/>`;
  for (let y = wall + 3; y < GROUND; y += 3.2) out += `<rect x="${x}" y="${y.toFixed(1)}" width="${width}" height=".6" fill="#2e1b15" opacity=".7"/>`;
  out += `<path d="M${x - 4} ${wall + 1} L${x + width / 2} ${roof} L${x + width + 4} ${wall + 1} Z" fill="#33202a"/>`
    + `<path d="M${x - 5} ${wall + 1} L${x + width / 2} ${roof - 2} L${x + width + 5} ${wall + 1} L${x + width + 2} ${wall + 2.5} L${x + width / 2} ${roof + 2} L${x - 2} ${wall + 2.5} Z" fill="#f2f6ff"/>`;
  const count = Math.max(1, Math.floor(width / 14));
  for (let i = 0; i < count; i++) {
    const wx = x + (i + .5) * width / count - 3;
    out += `<rect x="${wx.toFixed(1)}" y="${wall + height * .3}" width="6" height="6.5" fill="${WARM}" class="cabin-window"/><path d="M${wx + 3} ${wall + height * .3} V${wall + height * .3 + 6.5} M${wx} ${wall + height * .3 + 3.2} H${wx + 6}" stroke="#4a2d22" stroke-width=".7"/>`;
  }
  const chimney = x + width * .72;
  out += `<rect x="${chimney}" y="${roof + (wall - roof) * .35 - 8}" width="4" height="10" fill="#3a2a2a"/>`;
  out += [0, 1, 2].map(i => `<circle cx="${chimney + 2}" cy="${roof + (wall - roof) * .35 - 11}" r="${2.4 + i}" fill="#dfe6f6" class="smoke m${i + 1}"/>`).join('');
  if (tower) {
    const tx = x + width * .2;
    out += `<rect x="${tx}" y="${roof + 6}" width="10" height="${wall - roof}" fill="#4a2d22"/>`
      + `<path d="M${tx - 2} ${roof + 7} L${tx + 5} ${roof - 22} L${tx + 12} ${roof + 7} Z" fill="#33202a"/>`
      + `<path d="M${tx - 2.5} ${roof + 7} L${tx + 5} ${roof - 23} L${tx + 12.5} ${roof + 7} L${tx + 10} ${roof + 8} L${tx + 5} ${roof - 17} L${tx} ${roof + 8} Z" fill="#f2f6ff"/>`
      + `<rect x="${tx + 3}" y="${roof + 12}" width="4" height="5" fill="${WARM}" class="cabin-window"/>`
      + `<circle cx="${tx + 5}" cy="${roof - 24}" r="1.4" fill="${WARM}" class="blink b1"/>`;
  }
  return `<g class="glow-warm">${out}</g>`;
}

// A reindeer standing in the snow.
function reindeer(x, scale, facing = 1) {
  const s = scale;
  return `<g transform="translate(${x} ${GROUND - 4}) scale(${facing * s} ${s})" fill="#2a1d24" stroke="#2a1d24" stroke-linecap="round">
    <ellipse cx="0" cy="-14" rx="10" ry="5.5"/>
    <path d="M-7 -10 L-8 0 M-3 -10 L-3.5 0 M4 -10 L4.5 0 M8 -10 L8.5 0" stroke-width="1.6" fill="none"/>
    <path d="M8 -17 L12 -24 L15 -24 L17 -22 L13 -19 Z"/>
    <path d="M12 -24 L10 -31 M10 -28 L7 -30 M11 -30 L9 -34 M14 -24 L15 -31 M15 -28 L18 -30 M15 -31 L17 -34" stroke-width=".9" fill="none"/>
    <path d="M-10 -15 L-12 -17" stroke-width="1.4" fill="none"/>
  </g>`;
}

// Little lanterns between the cabins, each with a warm pool of light on the snow.
function lanterns() {
  let out = '';
  for (let i = 0; i < 9; i++) {
    const x = 24 + i * 44;
    out += `<ellipse cx="${x}" cy="${GROUND - 4}" rx="15" ry="3.6" fill="url(#lantern-pool)"/><rect x="${x - .4}" y="${GROUND - 14}" width=".8" height="10" fill="#3a2a2a"/><circle cx="${x}" cy="${GROUND - 15}" r="1.6" fill="${WARM}" class="blink b${1 + (i % 3)}"/>`;
  }
  return `<g class="glow-warm">${out}</g>`;
}

function santaVillage() {
  return snowfield() + forest(71)
    + cabin(18, 62, 30, { tower: true }) + cabin(318, 34, 20) + cabin(356, 30, 17)
    + reindeer(300, .8, -1) + reindeer(96, .7) + snowman(240, .9) + lanterns();
}

// ---- Scenes ----------------------------------------------------------------------------------

// Every scene: far and middle rows across the whole width, minus room kept for its landmarks.
function town(seed, keep = []) {
  const rand = seeded(seed);
  return row(rand, { from: -700, to: 1100, low: 40, high: 120, narrow: 9, wide: 22, fill: FAR, lit: .18, opacity: .7 })
    + row(rand, { from: -700, to: 1100, low: 22, high: 78, narrow: 10, wide: 26, fill: MID, lit: .3, skip: keep });
}

const SCENES = {
  // Before an area is on the star: Santa Claus Village (under the northern lights, auroraLayer).
  default: santaVillage,
  roppongi: () => {
    const rand = seeded(21);
    return town(21, [[30, 110], [290, 370]]) + slimTower(rand, 110, 14, 175) + crownTower(rand, 36, 44, 190) + tokyoTower(332, 160);
  },
  marunouchi: () => {
    const rand = seeded(31);
    return town(31, [[0, 400]]) + crownTower(rand, 18, 36, 150) + crownTower(rand, 346, 36, 140)
      + slimTower(rand, 60, 22, 120) + slimTower(rand, 318, 22, 115) + tokyoStation(rand, 30, 370);
  },
  'tatsumi-odaiba': () => town(41, [[0, 400]]).replace(/<g opacity="0.7">/, '<g opacity=".45">')
    + water(250, 42) + rainbowBridge(52, 300, 246),
  futakotamagawa: () => {
    const rand = seeded(51);
    return town(51, [[20, 130], [270, 390]]) + crownTower(rand, 22, 30, 150) + slimTower(rand, 56, 20, 128) + crownTower(rand, 84, 26, 110)
      + slimTower(rand, 300, 22, 120) + crownTower(rand, 330, 30, 140) + water(262, 52) + riverBridge(258);
  },
  jingugaien: () => {
    const rand = seeded(61);
    return town(61, [[60, 340]]).replace(/<g opacity="0.7">/, '<g opacity=".5">') + pictureGallery(96) + ginkgoRow(rand, -1) + ginkgoRow(rand, 1);
  }
};

const DEFS = `<defs>
  <linearGradient id="tower" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb56b"/><stop offset=".6" stop-color="#ff7a3a"/><stop offset="1" stop-color="#c94f2a"/></linearGradient>
  <linearGradient id="snow-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a99c6"/><stop offset=".45" stop-color="#a6b3da"/><stop offset="1" stop-color="#b9c4e4"/></linearGradient>
  <linearGradient id="snow-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3560" stop-opacity=".75"/><stop offset="1" stop-color="#2a3560" stop-opacity="0"/></linearGradient>
  <radialGradient id="lantern-pool"><stop offset="0" stop-color="#ffd98a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
  <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2350"/><stop offset="1" stop-color="#0e1028"/></linearGradient>
  <linearGradient id="rainbow" x1="0" x2="1"><stop offset="0" stop-color="#ff9ad5"/><stop offset=".33" stop-color="#ffe08a"/><stop offset=".66" stop-color="#9fe8c9"/><stop offset="1" stop-color="#9fc3ff"/></linearGradient>
  <linearGradient id="ginkgo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7a0"/><stop offset="1" stop-color="#d79a2b"/></linearGradient>
</defs>`;

// ---- Moving parts, each rhythm a layer of its own --------------------------------------------

// What moves in a scene (blinking windows and lights, the cabins' flickering windows, the river's
// streaks, the train, the chimney smoke) is lifted out of the scene's picture into small pictures
// of its own, one for each rhythm, that are only faded and moved as a whole (day-builder.css).
// Moved inside the picture, each blink drew the whole town again, glow filters and all, many times
// a second; as a layer of its own it is drawn once and then only blended. A smoke puff swells about
// its own middle, so each puff is a layer of its own.
// Whatever the picture draws over a moving part (a nearer building in front of a far window) is cut
// out of its layer by a mask, so it stays hidden where it was hidden. A part that travels assumes
// nothing is drawn over its way (the train, the smoke; the river's streaks move 3 units).
// glow: false for parts drawn wholly inside their group's shape (a cabin's windows in its wall),
// whose glow the group's own shape already gives.
const MOVERS = [
  { select: '.blink.b1' }, { select: '.blink.b2' }, { select: '.blink.b3' },
  { select: '.cabin-window', glow: false },
  { select: '.shimmer.s1' }, { select: '.shimmer.s2' }, { select: '.shimmer.s3' },
  { select: '.train' },
  { select: '.smoke', each: true }
];
const MOVING = MOVERS.map(mover => mover.select).join(', ');
const SHAPES = 'rect, circle, ellipse, path, line, polyline, polygon';
// Room around a layer's parts for their glow (drop-shadow, 3 units).
const GLOW_ROOM = 6;
const SNUG_ROOM = 1;
let masks = 0;

// A shape's bounding box in the scene's own units (through the transforms of its groups).
function sceneBox(element, picture) {
  const box = element.getBBox();
  let matrix = new DOMMatrix();
  for (let node = element; node !== picture; node = node.parentNode) {
    const transform = node.transform?.baseVal.consolidate();
    if (transform) matrix = DOMMatrix.fromMatrix(transform.matrix).multiply(matrix);
  }
  const corners = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]]
    .map(([x, y]) => matrix.transformPoint({ x, y }));
  const xs = corners.map(point => point.x);
  const ys = corners.map(point => point.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// Whether a shape hides what is under it: a pool of lantern light (a gradient fading out) or a faint
// shape only tints it, so a moving part under it is not cut out (it shows as it did).
function hides(shape, picture) {
  let alpha = 1;
  for (let node = shape; node !== picture; node = node.parentNode) alpha *= Number(node.getAttribute('opacity') ?? 1);
  const gradient = shape.closest('[fill]')?.getAttribute('fill').match(/^url\(#(.+)\)$/)?.[1];
  for (const stop of gradient ? document.getElementById(gradient)?.querySelectorAll('stop') ?? [] : []) {
    alpha = Math.min(alpha, Number(stop.getAttribute('stop-opacity') ?? 1));
  }
  return alpha >= .5;
}

// A copy that only cuts or keeps in a mask: black hides, white shows; no glow, fade or animation.
function tint(copy, color) {
  for (const element of [copy, ...copy.querySelectorAll('*')]) {
    for (const name of ['class', 'opacity', 'filter', 'mask']) element.removeAttribute(name);
    for (const paint of ['fill', 'stroke']) {
      const value = element.getAttribute(paint);
      if (value && value !== 'none') element.setAttribute(paint, color);
    }
  }
  return copy;
}

// Puts a copy under copies of its groups (made once per layer), so it keeps their place, fade and
// glow, or (in a mask) only their place.
function nester(picture, root, shape) {
  const copies = new Map([[picture, root]]);
  const holder = node => {
    if (!copies.has(node)) {
      const copy = shape(node.cloneNode(false));
      holder(node.parentNode).append(copy);
      copies.set(node, copy);
    }
    return copies.get(node);
  };
  return (original, copy) => holder(original.parentNode).append(copy);
}

function liftLayer(scene, picture, { parts, boxes, glow = true }, shapes, ownerOf, boxOf) {
  const room = glow ? GLOW_ROOM : SNUG_ROOM;
  const x0 = Math.min(...boxes.map(box => box.x0)) - room;
  const y0 = Math.min(...boxes.map(box => box.y0)) - room;
  const width = Math.max(...boxes.map(box => box.x1)) + room - x0;
  const height = Math.max(...boxes.map(box => box.y1)) + room - y0;
  const view = [x0, y0, width, height].map(value => +value.toFixed(2));

  const layer = document.createElementNS(NS, 'svg');
  layer.setAttribute('class', `skyline-layer ${parts[0].getAttribute('class')}`);
  layer.setAttribute('viewBox', view.join(' '));
  layer.setAttribute('preserveAspectRatio', 'none');
  // The scene's picture fits its box (xMidYMax meet): --u is one of its units (day-builder.css).
  layer.style.left = `calc(50% + ${+(view[0] - 200).toFixed(2)} * var(--u))`;
  layer.style.top = `calc(100% - ${+(GROUND - view[1]).toFixed(2)} * var(--u))`;
  layer.style.width = `calc(${view[2]} * var(--u))`;
  layer.style.height = `calc(${view[3]} * var(--u))`;

  const art = document.createElementNS(NS, 'g');
  const place = nester(picture, art, copy => {
    if (!glow) copy.removeAttribute('class');
    return copy;
  });
  for (const part of parts) {
    const copy = part.cloneNode(true);
    // Its own fade is the layer's now (its resting fade stays for when nothing moves: .lit).
    copy.setAttribute('class', 'lit');
    place(part, copy);
  }

  // The mask: from the first part on, in the picture's order, the parts in white and whatever the
  // picture draws over them in black.
  const first = shapes.findIndex(shape => parts.includes(ownerOf.get(shape)));
  const mask = document.createElementNS(NS, 'g');
  mask.setAttribute('fill', '#000');
  const cut = nester(picture, mask, copy => tint(copy, '#000'));
  const kept = new Set();
  let covered = false;
  for (const shape of shapes.slice(first)) {
    const owner = ownerOf.get(shape);
    if (parts.includes(owner)) {
      if (kept.has(owner)) continue;
      kept.add(owner);
      const copy = tint(owner.cloneNode(true), '#fff');
      copy.setAttribute('fill', '#fff');
      cut(owner, copy);
    } else if (boxOf.has(shape) && boxes.some(box => overlaps(box, boxOf.get(shape)))) {
      covered = true;
      cut(shape, tint(shape.cloneNode(true), '#000'));
    }
  }
  if (covered) {
    const id = `skyline-mask-${masks += 1}`;
    layer.innerHTML = `<mask id="${id}" maskUnits="userSpaceOnUse" x="${view[0]}" y="${view[1]}" width="${view[2]}" height="${view[3]}"><rect x="${view[0]}" y="${view[1]}" width="${view[2]}" height="${view[3]}" fill="#fff"/></mask>`;
    layer.querySelector('mask').append(mask);
    art.setAttribute('mask', `url(#${id})`);
  }
  layer.append(art);
  scene.append(layer);
}

// Done the first time a scene is shown (the six towns' layers are not made until wanted).
function liftMovers(scene) {
  if (scene.dataset.lifted) return;
  scene.dataset.lifted = '1';
  const picture = scene.querySelector('.skyline-picture');
  if (!picture) return;
  const shapes = [...picture.querySelectorAll(SHAPES)];
  const ownerOf = new Map(shapes.map(shape => [shape, shape.closest(MOVING)]));
  // Only still shapes that hide what is under them can cover a moving part.
  const boxOf = new Map(shapes.filter(shape => !ownerOf.get(shape) && hides(shape, picture)).map(shape => [shape, sceneBox(shape, picture)]));
  const layers = MOVERS.flatMap(mover => {
    const found = [...picture.querySelectorAll(mover.select)];
    return (mover.each ? found.map(part => [part]) : found.length ? [found] : [])
      .map(parts => ({ parts, boxes: parts.map(part => sceneBox(part, picture)), glow: mover.glow }));
  });
  stackLayers(layers).forEach(layer => liftLayer(scene, picture, layer, shapes, ownerOf, boxOf));
  layers.forEach(layer => layer.parts.forEach(part => part.remove()));
}

// Where moving parts of two layers overlap (a lantern's light over a cabin window), the one the
// picture draws later goes in the layer above, as it was drawn over the other.
function stackLayers(layers) {
  const above = layers.map(() => new Set());
  const below = layers.map(() => 0);
  layers.forEach((a, i) => layers.forEach((b, j) => {
    if (j <= i) return;
    for (let p = 0; p < a.parts.length; p++) {
      for (let q = 0; q < b.parts.length; q++) {
        if (!overlaps(a.boxes[p], b.boxes[q])) continue;
        const bLater = a.parts[p].compareDocumentPosition(b.parts[q]) & Node.DOCUMENT_POSITION_FOLLOWING;
        const [lower, upper] = bLater ? [i, j] : [j, i];
        if (!above[lower].has(upper)) { above[lower].add(upper); below[upper] += 1; }
      }
    }
  }));
  // In MOVERS order wherever nothing overlaps (and as listed, should two orders ever disagree).
  const order = [];
  const left = new Set(layers.keys());
  while (left.size) {
    const next = [...left].find(i => below[i] === 0) ?? Math.min(...left);
    left.delete(next);
    order.push(layers[next]);
    above[next].forEach(i => { below[i] -= 1; });
  }
  return order;
}

export function buildSkylines(container) {
  const ids = Object.keys(SCENES);
  container.innerHTML = auroraLayer() + ids.map(id => `<div class="skyline-scene" data-scene="${id}"><svg class="skyline-picture" viewBox="0 0 400 ${GROUND}" preserveAspectRatio="xMidYMax meet" xmlns="${NS}">${id === 'default' ? DEFS : ''}${SCENES[id]()}</svg></div>`).join('');
  showSkyline(container, null);
}

// How long a scene takes to fade out (day-builder.css); after it, its animations are removed.
const FADE_MS = 1500;
const offTimers = new WeakMap();

// The chosen area's town, or Tokyo when no area is on the star (or the area has no scene).
// A scene that has faded out keeps no animations at all (is-off): the six towns hold over a
// thousand blinking windows, and even paused they would be carried along on every frame.
export function showSkyline(container, areaId) {
  const id = SCENES[areaId] ? areaId : 'default';
  container.querySelectorAll('.skyline-scene').forEach(svg => {
    if (svg.dataset.scene === id) {
      clearTimeout(offTimers.get(svg));
      offTimers.delete(svg);
      svg.classList.remove('is-off');
      svg.classList.add('is-shown');
      // Once it shows: a layer whose animation starts out of sight may be left to the page to
      // draw on every frame, instead of only being blended.
      liftMovers(svg);
    } else if (svg.classList.contains('is-shown')) {
      svg.classList.remove('is-shown');
      offTimers.set(svg, setTimeout(() => { offTimers.delete(svg); svg.classList.add('is-off'); }, FADE_MS));
    } else if (!offTimers.has(svg)) {
      svg.classList.add('is-off');
    }
  });
}
