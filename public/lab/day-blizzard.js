// After 確定: a blizzard blows in from the left. A cold veil comes first and the first flakes race
// ahead of it; then a billowing wall of snow sweeps across, whites out the whole screen and swirls
// for a moment, and while nothing can be seen the page behind it changes (onCover). The wall blows
// on to the right, the new page comes out of the snow from the left, and the last flakes slow
// down, drift and fade. Flakes come in depths: far ones small, faint and behind the snow wall, near
// ones large and stretched by their speed, a few as six-armed crystals that turn once the wind
// drops. The screen's right side is a wall: once the snow wall has passed, the air meeting it
// turns up along it and rolls back over, and now and then a flake rides that roll, a sweeping
// curve from below that rises along the wall and curls back to the left as it slows and melts
// away (the rest simply blow on out of sight). Then the snow lingers: the wind falls to a light
// breeze to the right, and the flakes left behind (and a light sprinkle) drift along it at their
// own unhurried pace, swaying, while the new page can already be used. While it lingers the snow
// moves in space, not on the screen (unless asked to stay on the screen, 2D, as the gust is):
// each flake has a depth and is seen in perspective, so the same breeze carries near ones faster
// across the screen, slow eddies carry flakes towards you (they grow) and away (they shrink and
// fade), and the crystals tilt like little plates as they turn (the roll at the wall stays on the
// screen). Everything is drawn on one canvas only while it lasts (the gust about two seconds, the
// lingering snow about seven more), then removed.

// The gust is tuned in its own time below and played at TEMPO times that pace: about two seconds.
const TEMPO = 2;
const TEMPO_EASE = .8;          // from here (gust progress) it eases to the lingering snow's real pace
const DURATION = 3100;          // the gust itself; the last flakes take a little longer
const LINGER = 7500;            // after the gust, in real time: the snow left behind drifts on...
const LINGER_FADE = 2200;       // ...and what is still in the air fades out over the end of it
const LINGER_CALM = 1500;       // how long the gust takes to die down
const BREEZE = .16;             // the breeze left after it, in screen widths per second
// The lingering snow in space. A flake's depth is 1 at the nearest the gust's flakes come and
// grows away from you; it is seen at 1 / depth of its size and speed, from the screen's middle.
const DEPTH_FAR = 1 / .3;       // the farthest of the gust's flakes
const DEPTH_WIND = 1.4;         // the breeze at depth 1, as a share of the gust's wind on the screen
const FOCAL = .9;               // the eye's distance from depth 1, in the screen's longer side
const DEPTH_DRIFT = 45;         // the eddies towards and away from you, px per second in space (as
                                // the sway: real air moves about as much one way as another)
const NEAR = .8;                // flakes come no nearer than this (larger only reads as a blot)...
const FAR = 4;                  // ...and go no farther than this
const TILT_MIN = .35;           // a tilted crystal never narrows past this: no needles
// The roll of air at the wall: a few flakes at a time ride it, each on a widening spiral from
// below the wall, up along it and back over to the left.
const CURL_RATE = 2.2;          // flakes caught by it per second, at most...
const CURL_MAX = 5;             // ...and at once
const CURL_GROW = .1;           // how fast the spiral widens, per radian
const CURL_TURN = 5;            // a flake enters the roll turning at most this fast (radians per
                                // second): a faster one is caught farther out, on a wider spiral...
const CURL_WIDE = .3;           // ...up to this wide (screen widths); one too fast for that blows on
const CURL_EASE = 4;            // how fast a caught flake gives up its own motion to the roll, per second
const WALL_SOFT = 3;            // a flake pressed to the wall slows into it over this many px
const BAND = 1.85;              // the wall of snow, in screen widths
const EDGE = .38;               // its soft, billowing sides, in screen widths
const COVER = .43;              // the page changes here (gust progress), in the middle of the white-out
const HOLD_MAX = 8;             // the white-out waits at most this long (seconds) for the save
const BLOW = .07;               // the tree starts to give way to the wind
const FOG = [238, 243, 255];
const FOG_SCALE = .25;          // the wall is soft: drawn small, then laid over the screen

const sine = u => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, u)))) / 2;
const random = (low, high) => low + Math.random() * (high - low);

// The wall's leading edge, in screen widths: in fast, a held white-out, out fast.
const FRONT = [
  { until: .36, from: -.2, to: 1.36 },
  { until: .5, from: 1.36, to: 1.5 },
  { until: 1, from: 1.5, to: 3.05 }
];
function frontAt(u) {
  let start = 0;
  for (const phase of FRONT) {
    if (u <= phase.until) return phase.from + (phase.to - phase.from) * sine((u - start) / (phase.until - start));
    start = phase.until;
  }
  return FRONT[FRONT.length - 1].to;
}

// From the change of page until the wall's trailing edge has left the screen's left side:
// when the new page should start coming out of the snow.
const REVEAL_AT = (() => {
  for (let u = COVER; u <= 1; u += .002) if (frontAt(u) - BAND >= -.05) return Math.round((u - COVER) * DURATION);
  return 900;
})();

// The wind, in screen widths per second: rising with the gust, gusting, then dying away.
function windAt(u, t) {
  const gust = 1 + .16 * Math.sin(t * 5.3) + .09 * Math.sin(t * 11.7 + 1.3);
  const base = u < .1 ? .5 + u / .1 * 1.9 : u < .55 ? 2.4 : 2.4 - Math.min(1, (u - .55) / .45) * 2.15;
  return base * gust;
}

function sprite(size, draw, height = size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = height;
  draw(canvas.getContext('2d'), size, height);
  return canvas;
}

// A soft flake with a faint blue-grey rim, so it still shows against the white wall.
const FLAKE = sprite(64, (ctx, s) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(.42, 'rgba(255, 255, 255, .92)');
  g.addColorStop(.68, 'rgba(206, 220, 248, .3)');
  g.addColorStop(1, 'rgba(180, 198, 238, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
});

// A flake in the full gust: a round head and a tail thinning to nothing behind it (motion blur).
// The head sits at the right; height is the flake's width.
const FLAKE_TAIL = sprite(160, (ctx, w, h) => {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(0, r);
  ctx.quadraticCurveTo(w * .55, r - r * .55, w - r, 1);
  ctx.arc(w - r, r, r - 1, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(w * .55, r + r * .55, 0, r);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(255, 255, 255, 0)');
  g.addColorStop(.6, 'rgba(240, 245, 255, .55)');
  g.addColorStop(1, '#ffffff');
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(176, 194, 236, .55)';
  ctx.shadowBlur = 3;
  ctx.fill();
}, 24);

// A six-armed crystal, like the page's snow (css/sky-weather.css).
const CRYSTAL = sprite(64, (ctx, s) => {
  ctx.translate(s / 2, s / 2);
  ctx.strokeStyle = '#fffaf1';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(170, 190, 235, .9)';
  ctx.shadowBlur = 3;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -26);
    ctx.moveTo(0, -14); ctx.lineTo(-7, -21);
    ctx.moveTo(0, -14); ctx.lineTo(7, -21);
    ctx.stroke();
    ctx.rotate(Math.PI / 3);
  }
});

// A gust line: bright at its head, fading to nothing behind.
const STREAK = sprite(256, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(255, 255, 255, 0)');
  g.addColorStop(.85, 'rgba(255, 255, 255, .9)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  const v = ctx.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, 'rgba(0, 0, 0, 0)');
  v.addColorStop(.5, '#000');
  v.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}, 8);

// Billows of the wall: white, and a few blue-grey shadows that give it depth.
const puffSprite = color => sprite(128, (ctx, s) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, `rgba(${color}, 1)`);
  g.addColorStop(.35, `rgba(${color}, .78)`);
  g.addColorStop(.68, `rgba(${color}, .3)`);
  g.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
});
const PUFF = puffSprite(FOG.join(', '));
const SHADE = puffSprite('196, 208, 238');

// ready: the page may change once this settles (the plan is saved); the white-out waits for it.
// depth: false keeps the lingering snow on the screen (2D), as the gust is, instead of in space.
export function blowBlizzard({ ready = Promise.resolve(), onCover = () => {}, depth = true } = {}) {
  return new Promise(resolve => {
    const W = document.documentElement.clientWidth;
    const H = document.documentElement.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const canvas = document.createElement('canvas');
    canvas.className = 'blizzard';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    document.body.append(canvas);
    const ctx = canvas.getContext('2d');
    const fog = document.createElement('canvas');
    fog.width = Math.ceil(W * FOG_SCALE);
    fog.height = Math.ceil(H * FOG_SCALE);
    const fogCtx = fog.getContext('2d');
    const reach = Math.max(W, H);
    const focal = FOCAL * reach;
    // More flakes on a bigger screen, the same density on every phone.
    const density = Math.min(1.8, Math.max(.7, (W * H) / (390 * 844)));

    // The wall's billows: along the leading edge (some pushed out ahead), along the trailing edge,
    // and a few shadows drifting inside it.
    const puffs = [];
    for (let i = 0; i < 32; i++) puffs.push({ side: 'lead', a: random(-.5, 1), y: random(-.08, 1.08), r: random(.12, .42), phase: random(0, 6.3), speed: random(.6, 1.7), alpha: random(.5, .95) });
    for (let i = 0; i < 26; i++) puffs.push({ side: 'trail', a: random(-.45, 1), y: random(-.08, 1.08), r: random(.12, .4), phase: random(0, 6.3), speed: random(.6, 1.7), alpha: random(.5, .95) });
    for (let i = 0; i < 18; i++) puffs.push({ side: 'core', a: i / 18, y: random(0, 1), r: random(.12, .3), phase: random(0, 6.3), speed: random(.5, 1.2), alpha: random(.28, .5), shade: true });

    const flakes = [];
    const streaks = [];
    let curlTokens = 1; // flakes the roll can still catch now (refilled at CURL_RATE)
    let isReady = false;
    let waited = 0;
    ready.then(() => { isReady = true; }, () => { isReady = true; });

    let last = performance.now();
    let clock = 0;      // the gust's own time: it holds in the white-out until the page may change
    let seconds = 0;    // running time, for the swirling, which never holds
    let covered = false;
    let blown = false;
    let flakeDebt = 0;
    let blur = 1;       // motion blur: full in the gust, slight once the snow is only drifting
    let streakDebt = 0;

    function addFlake(x, wind) {
      const z = Math.random() ** 1.5;
      flakes.push({
        x, y: random(-.12, 1.04) * H, z, age: 0,
        vx: wind * W * (.5 + .9 * z), vy: random(10, 40),
        r: .7 + z * 4.3,
        alpha: .3 + .65 * z,
        fall: 18 + 95 * z,
        wobble: random(1.4, 4), phase: random(0, 6.3), sway: 10 + 55 * z,
        fadeIn: .18, life: 1, hit: -1,
        crystal: z > .82 && Math.random() < .6,
        spin: random(-2.4, 2.4), turn: random(0, 6.3)
      });
    }

    // Once the gust is over, a flake goes from the screen into space: its depth follows from how
    // near it looked, and it is placed and set moving so that it shows just where and as it was.
    // Its fall and sway keep their own pace, in space.
    function intoDepth(f) {
      const depth = 1 / (1 / DEPTH_FAR + (1 - 1 / DEPTH_FAR) * f.z);
      f.depth = depth;
      f.near = 1 / depth;
      f.size = f.r * depth;
      f.scale = depth;
      f.wx = (f.x - W / 2) * depth;
      f.wy = (f.y - H / 2) * depth;
      f.wvx = f.vx * depth;
      f.wvy = f.vy * depth;
      f.vd = 0;
      if (f.crystal) {
        // It starts face on, as it was, and tilts as the wind drops.
        f.tilt = 0;
        f.tiltSpin = random(.5, 1.2) * (Math.random() < .5 ? -1 : 1);
        f.axis = random(0, 6.3);
        f.axisSpin = random(-.4, .4);
      }
    }

    // A flake in space: the same breeze for all, its own sway and fall, and slow eddies that carry
    // it towards you and away (nearby flakes much alike, each with a little of its own). It is then
    // seen in perspective: nearer is larger, brighter and faster across the screen.
    function driftInDepth(f, dt, wind, calm) {
      const sway = Math.cos(seconds * f.wobble * .7 + f.phase) * f.sway * .8 * calm;
      f.wvx += (wind * W * DEPTH_WIND + sway * f.scale - f.wvx) * Math.min(1, dt * (1.6 + 2 * f.z));
      const toss = Math.sin(seconds * f.wobble + f.phase) * f.sway;
      const fall = f.fall * (1 - .5 * calm);
      f.wvy += ((fall + toss * (1 + .3 * calm)) * f.scale - f.wvy) * Math.min(1, dt * 3);
      // The eddies are a field in space, slow and wide, so flakes near one another go much alike;
      // they move a flake in depth as much as the sway does across, which on the screen is little
      // for a far flake and more for a near one, as it is in real air.
      const wz = f.depth * focal;
      const k = 4 / reach;
      let away = DEPTH_DRIFT * calm * (.65 * Math.sin(f.wx * k + wz * k * .8 + seconds * .45)
        + .35 * Math.sin(f.wy * k * 1.3 - wz * k + seconds * .35 + f.phase * .5)) / focal;
      if (f.depth < NEAR) away += (NEAR - f.depth) * 2;
      else if (f.depth > FAR) away -= (f.depth - FAR) * .5;
      f.vd += (away - f.vd) * Math.min(1, dt * 1.2);
      f.depth += f.vd * dt;
      f.wx += f.wvx * dt;
      f.wy += f.wvy * dt;
      const x = W / 2 + f.wx / f.depth;
      const y = H / 2 + f.wy / f.depth;
      // Its motion on the screen, for its blur and for the roll at the wall.
      f.vx = (x - f.x) / Math.max(dt, .001);
      f.vy = (y - f.y) / Math.max(dt, .001);
      f.x = x;
      f.y = y;
      f.near = 1 / f.depth;
      f.r = f.size * f.near;
      f.z = Math.min(1, Math.max(0, (f.near - 1 / DEPTH_FAR) / (1 - 1 / DEPTH_FAR)));
      f.alpha = .3 + .65 * f.z;
    }

    // How thick the wall is at x: 0 outside, rising across each soft side, full inside.
    function thickness(x, lead, trail) {
      const side = EDGE * W;
      return Math.max(0, Math.min(1, (x - trail) / side, (lead - x) / side));
    }

    function drawFog(lead, trail) {
      fogCtx.setTransform(FOG_SCALE, 0, 0, FOG_SCALE, 0, 0);
      fogCtx.clearRect(0, 0, W, H);
      const left = Math.max(0, trail);
      const right = Math.min(W, lead);
      if (right > left) {
        const g = fogCtx.createLinearGradient(trail, 0, lead, 0);
        const edge = EDGE / BAND;
        g.addColorStop(0, `rgba(${FOG}, 0)`);
        g.addColorStop(edge * .5, `rgba(${FOG}, .3)`);
        g.addColorStop(edge, `rgba(${FOG}, .97)`);
        g.addColorStop(1 - edge, `rgba(${FOG}, .97)`);
        g.addColorStop(1 - edge * .5, `rgba(${FOG}, .3)`);
        g.addColorStop(1, `rgba(${FOG}, 0)`);
        fogCtx.fillStyle = g;
        fogCtx.fillRect(left, 0, right - left, H);
      }
      for (const puff of puffs) {
        const r = puff.r * reach;
        const drift = Math.sin(seconds * puff.speed + puff.phase) * .06 * W;
        let x;
        if (puff.side === 'lead') x = lead - puff.a * EDGE * W + drift;
        else if (puff.side === 'trail') x = trail + puff.a * EDGE * W + drift;
        // The shadows rush through the white-out faster than the wall, so it never looks still.
        else x = trail + (EDGE + ((puff.a + seconds * .32) % 1) * (BAND - 2 * EDGE)) * W + drift;
        const y = puff.y * H + Math.cos(seconds * puff.speed * .7 + puff.phase) * .06 * H;
        // The wind draws the billows out sideways.
        const rx = r * (puff.shade ? 1.8 : 1.35);
        if (x + rx < 0 || x - rx > W || y + r < 0 || y - r > H) continue;
        // A shadow shows only deep in the wall: on its thin sides it would read as a grey smear.
        fogCtx.globalAlpha = puff.shade ? puff.alpha * thickness(x, lead, trail) ** 3 : puff.alpha;
        fogCtx.drawImage(puff.shade ? SHADE : PUFF, x - rx, y - r, rx * 2, r * 2);
      }
      fogCtx.globalAlpha = 1;
    }

    function drawFlake(f, fade) {
      const speed = Math.hypot(f.vx, f.vy);
      // Motion blur: the faster and nearer, the longer the tail behind the flake.
      // A flake riding the roll stays soft: a long streak turning about reads as a shard.
      const stretch = 1 + Math.min(6, speed * f.z / (W * .45)) * blur * (f.hit >= 0 ? f.soften : 1);
      // A flake born in mid-air fades in instead of popping up.
      ctx.globalAlpha = f.alpha * fade * f.life * Math.min(1, f.age / f.fadeIn);
      if (f.crystal && stretch < 1.7) {
        const c = Math.cos(f.turn) * dpr;
        const s = Math.sin(f.turn) * dpr;
        if (f.tiltSpin) {
          // Tilted about an axis across it, the crystal narrows the other way, like a plate.
          const q = TILT_MIN + (1 - TILT_MIN) * Math.abs(Math.cos(f.tilt));
          const ca = Math.cos(f.axis);
          const sa = Math.sin(f.axis);
          const a11 = ca * ca + q * sa * sa;
          const a12 = (1 - q) * ca * sa;
          const a22 = sa * sa + q * ca * ca;
          ctx.setTransform(a11 * c + a12 * s, a12 * c + a22 * s, a12 * c - a11 * s, a22 * c - a12 * s, f.x * dpr, f.y * dpr);
        } else {
          ctx.setTransform(c, s, -s, c, f.x * dpr, f.y * dpr);
        }
        const r = f.r * 1.9;
        ctx.drawImage(CRYSTAL, -r, -r, r * 2, r * 2);
        return;
      }
      const angle = Math.atan2(f.vy, f.vx);
      const c = Math.cos(angle) * dpr;
      const s = Math.sin(angle) * dpr;
      ctx.setTransform(c, s, -s, c, f.x * dpr, f.y * dpr);
      if (stretch < 1.5) {
        ctx.drawImage(FLAKE, -f.r, -f.r, f.r * 2, f.r * 2);
      } else {
        const length = f.r * 2 * stretch * 1.5;
        ctx.drawImage(FLAKE_TAIL, -length + f.r * .8, -f.r * .8, length, f.r * 1.6);
      }
    }

    function frame(now) {
      const real = Math.min(.05, (now - last) / 1000);
      // The gust plays fast; the snow it leaves behind keeps its own, real pace.
      // (Easing into it at the end, so the flakes do not all drop to half speed in one frame.)
      const tempo = clock >= DURATION ? 1 : TEMPO - (TEMPO - 1) * sine((clock / DURATION - TEMPO_EASE) / (1 - TEMPO_EASE));
      const dt = real * tempo;
      last = now;
      seconds += dt;
      // The gust stops at the change of page until the plan is saved (or the wait runs out). It
      // is held where it would cross that point, so it can never step past it in one frame.
      const mayCover = isReady || waited >= HOLD_MAX;
      if (!covered && !mayCover && clock + dt * 1000 >= COVER * DURATION) {
        clock = COVER * DURATION;
        waited += real;
      } else {
        clock += dt * 1000;
      }
      const u = Math.min(1, clock / DURATION);
      if (!blown && u >= BLOW) {
        blown = true;
        document.body.classList.add('is-gust');
      }
      if (!covered && mayCover && clock >= COVER * DURATION) {
        covered = true;
        document.body.classList.remove('is-gust');
        onCover({ revealIn: Math.round(REVEAL_AT / TEMPO) });
      }
      const lead = frontAt(u) * W;
      const trail = lead - BAND * W;
      const after = Math.max(0, clock - DURATION);
      // After the gust: the wind dies down to a breeze that comes in breaths.
      const calm = sine(after / LINGER_CALM);
      const breath = 1 + .3 * Math.sin(seconds * 1.3) + .15 * Math.sin(seconds * 3.1 + .5);
      const wind = windAt(u, seconds) * (1 - calm) + BREEZE * breath * calm;
      // The right side becomes a wall once the snow wall has mostly gone past it (before that,
      // the white-out hides it and the flakes simply blow on).
      const walled = after > 0 || trail > .4 * W;
      curlTokens = Math.min(1.5, curlTokens + CURL_RATE * real);
      let curling = 0;
      for (const f of flakes) if (f.hit >= 0) curling++;
      blur = 1 - .75 * calm;
      // The lingering snow fades away at the very end.
      const fade = 1 - sine((after - (LINGER - LINGER_FADE)) / LINGER_FADE);
      if (after > 0 && canvas.style.pointerEvents !== 'none') canvas.style.pointerEvents = 'none';

      // New flakes enter at the left: thickly while the wall covers it, then a thinning tail.
      if (u < 1) {
        const rate = trail < 0
          ? (lead > -.05 * W ? 1050 * Math.min(1, (lead + .05 * W) / (.35 * W)) : 0)
          : 170 * Math.max(0, 1 - trail / W);
        flakeDebt += rate * density * dt;
        while (flakeDebt >= 1) {
          flakeDebt -= 1;
          // While the wall is coming in, a quarter of them fly as spray ahead of it, over the
          // page still in view; the rest enter at the left edge.
          const spray = trail < 0 && lead < 1.1 * W && Math.random() < .25;
          addFlake(spray ? random(Math.max(0, lead - .2 * W), lead + .6 * W) : random(-40, -4), wind);
        }
        if (trail < 0 && lead > 0) {
          streakDebt += 30 * density * Math.min(1, wind / 2) * dt;
          while (streakDebt >= 1) {
            streakDebt -= 1;
            // Gust lines run at the wall's front and race ahead of it, over the page still in view.
            streaks.push({ x: lead + random(-.3, .7) * W, y: random(0, 1) * H, len: random(80, 260), width: random(1, 2.4), alpha: random(.16, .4), speed: random(1.15, 1.45), tilt: random(.04, .14), age: 0 });
          }
        }
      }

      // A light sprinkle while it lingers, thinning out: flakes appear softly where they are.
      if (after > 0) {
        flakeDebt += 20 * density * Math.max(0, 1 - after / (LINGER * .6)) * dt;
        while (flakeDebt >= 1) {
          flakeDebt -= 1;
          addFlake(random(-.05, .8) * W, wind);
          const f = flakes[flakes.length - 1];
          f.y = random(-.05, .75) * H;
          f.fadeIn = random(.6, 1.1);
        }
      }

      // Each flake leans into the wind (lighter, nearer ones answer faster), falls, and is tossed
      // up and down; in the white-out the air swirls.
      const swirl = u < .25 ? u / .25 : u < .55 ? 1 : Math.max(0, 1 - (u - .55) / .25);
      // Once the gust is over, the snow left behind (and each new flake) goes into space.
      if (depth && after > 0) for (const f of flakes) if (!f.depth && f.hit < 0) intoDepth(f);
      for (const f of flakes) {
        f.turn += f.spin * dt;
        f.age += dt;
        if (f.tiltSpin) {
          f.tilt += f.tiltSpin * calm * dt;
          f.axis += f.axisSpin * dt;
        }
        if (f.hit >= 0) {
          // Riding the roll: round a spiral that starts at the flake's own path, below and short
          // of the wall, sweeps up along the wall and curls back over to the left, widening and
          // slowing as it goes; the flake melts away over the last of it.
          // Caught, it does not swerve at once: what of its own motion the spiral does not take
          // up carries it a little way off it and dies away, and its turning and its blur ease
          // into the roll's.
          const t = f.age - f.hit;
          f.spinAngle += (f.omegaEnd + (f.omega - f.omegaEnd) * Math.exp(-1.5 * t)) * dt;
          const a = f.spinAngle;
          const grow = 1 + CURL_GROW * a;
          const carry = t * Math.exp(-CURL_EASE * t);
          const x = f.cx + f.rx * grow * Math.sin(a) + f.carryX * carry;
          const y = f.cy + f.ry * grow * Math.cos(a) + f.carryY * carry;
          f.spin += (f.spinTo - f.spin) * Math.min(1, dt * CURL_EASE);
          f.soften = .3 + .7 * Math.exp(-CURL_EASE * t);
          // Against the wall it slows into it rather than stopping dead at it.
          const wall = W - f.r;
          const gap = (wall - x) / WALL_SOFT;
          const wallX = gap > 20 ? x : wall - WALL_SOFT * Math.log(1 + Math.exp(gap));
          f.vx = (wallX - f.x) / Math.max(dt, .001);
          f.vy = (y - f.y) / Math.max(dt, .001);
          f.x = wallX;
          f.y = y;
          f.life = 1 - sine((a - .9 * Math.PI) / (f.angleEnd - .9 * Math.PI));
          if (a >= f.angleEnd) f.life = 0;
          continue;
        }
        if (f.depth) {
          driftInDepth(f, dt, wind, calm);
        } else {
          // Lingering, a flake also sways from side to side as it settles.
          const sway = Math.cos(seconds * f.wobble * .7 + f.phase) * f.sway * .8 * calm;
          const target = wind * W * (.5 + .9 * f.z) + sway;
          f.vx += (target - f.vx) * Math.min(1, dt * (1.6 + 2 * f.z));
          const toss = Math.sin(seconds * f.wobble + f.phase) * f.sway;
          const eddy = Math.sin(f.x / W * 7 + seconds * 3.1 + f.y / H * 5) * 150 * swirl * (.4 + f.z);
          // Lingering, they fall more slowly and sway wider, like flakes in still air.
          const fall = f.fall * (1 - .5 * calm);
          const drift = toss * (1 + .3 * calm);
          f.vy += (fall + drift + eddy - f.vy) * Math.min(1, dt * 3);
          f.x += f.vx * dt;
          f.y += f.vy * dt;
        }
        // Nearing the wall: now and then a nearer flake is caught by the roll. Its spiral is sized
        // so that, carrying on from where the flake is and the way it goes, it just meets the
        // wall a quarter turn later, a good way up; a little taller than wide, as air goes up a
        // wall. A faster flake is caught farther out, so that it can turn without crashing into
        // the wall. (One already too close to the wall for a roll, or too fast, blows on.)
        const reach = 1 + CURL_GROW * Math.PI / 2;
        const room = Math.min(W * CURL_WIDE, Math.max(W * (.1 + .08 * f.z), f.vx / CURL_TURN));
        if (walled && f.vx > 0 && f.z > .3 && curlTokens >= 1 && curling < CURL_MAX
          && f.x >= W - f.r - room * reach) {
          const rx = (W - f.r - f.x) / reach;
          if (rx > W * .06 && f.vx / rx < CURL_TURN * 1.3) {
            curlTokens -= 1;
            curling++;
            // The roll is drawn on the screen: a flake in space leaves it, as it now looks.
            f.depth = 0;
            f.hit = f.age;
            f.rx = rx;
            f.ry = rx * random(1.1, 1.4);
            f.cx = f.x;
            f.cy = f.y - f.ry;
            f.spinAngle = 0;
            // It keeps its speed into the turn, then slows down round the top.
            f.omega = Math.min(6, Math.max(2.4, f.vx / rx));
            f.omegaEnd = random(1.3, 1.8);
            f.angleEnd = Math.PI * random(1.3, 1.55);
            // Where the spiral would set off at once, and how far the flake's own motion is from it.
            f.carryX = f.vx - rx * f.omega;
            f.carryY = f.vy - f.ry * CURL_GROW * f.omega;
            f.soften = 1;
            f.spinTo = f.spin * 2;
          }
        }
      }
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        if (f.x > W + 60 || f.x < -60 || f.y > H + 40 || f.y < -H * .3 || f.life <= 0) flakes.splice(i, 1);
      }
      for (const s of streaks) { s.x += wind * W * s.speed * dt; s.age += dt; }
      for (let i = streaks.length - 1; i >= 0; i--) if (streaks[i].x - streaks[i].len > W || calm >= 1) streaks.splice(i, 1);

      // Lingering, the flakes drift nearer and farther: draw them from the farthest in.
      if (depth && after > 0) flakes.sort((a, b) => (a.near ?? 0) - (b.near ?? 0));

      // Draw: the cold veil, far flakes, the wall, gust lines, near flakes.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const veil = trail < 0 ? Math.min(1, (lead + .2 * W) / (.5 * W)) : Math.max(0, 1 - trail / (.9 * W));
      if (veil > 0) {
        ctx.fillStyle = `rgba(205, 218, 248, ${(.16 * veil * fade).toFixed(3)})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      for (const f of flakes) if (f.z < .45) drawFlake(f, fade);
      if (trail < W && lead > 0) {
        drawFog(lead, trail);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = fade;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(fog, 0, 0, canvas.width, canvas.height);
      }
      for (const s of streaks) {
        const c = Math.cos(s.tilt) * dpr;
        const n = Math.sin(s.tilt) * dpr;
        ctx.setTransform(c, n, -n, c, s.x * dpr, s.y * dpr);
        // Gust lines belong to the wind: they fade out as it drops.
        ctx.globalAlpha = s.alpha * fade * (1 - calm) * Math.min(1, s.age / .15);
        ctx.drawImage(STREAK, -s.len, -s.width, s.len, s.width * 2);
      }
      for (const f of flakes) if (f.z >= .45) drawFlake(f, fade);

      if (after >= LINGER || (after > LINGER * .6 && !flakes.length)) {
        canvas.remove();
        resolve();
        return;
      }
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  });
}
