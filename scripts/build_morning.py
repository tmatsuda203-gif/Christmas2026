"""Draw the morning after (public/morning.html), shown in place of the login page from 6:00 on
24 December, Japan time (server/auth/access.js). No words on it.

What it is: the view on stepping out of the room with the fireplace (public/day/day-room.js, whose
window looked out on snowy spruces by night) the next morning. From the porch, under the eaves:
Lapland's fells straight ahead, low and rounded, bare snow on top and spruces scattered up their
lower slopes, the sunny sides warm in the low sun coming up on the left, the others in blue shade;
the forest along their foot, a little mist over it; spruces standing about the snow in front,
alone or a few together, some loaded with crown snow; and a trail from the porch's steps across
the snow into the forest, marker poles along it, two people's footprints on it.

The porch is drawn thing by thing, as the room is, with the signs of the two having been there:
boards each a shade of their own, with grain, knots, joints and rows of nails; snow blown up along
the edge, cleared from the steps and heaped either side; bits of snow from their boots on the
boards between the steps and the rag rug at the door behind us (they came back in from their walk);
a pine bench, and on it two enamel mugs, still steaming, a cinnamon bun with a bite out of it, a
folded wool blanket with a mitten on it (the other mitten has fallen on the boards); an ice lantern
by the steps, its candle burnt down overnight; along the rail (on a wide screen) the garland, its
bulbs off, and a snow shovel leaning on the post. Over the top the eave, its boards and fascia, the
snow overhanging it in a blue-shaded curl, icicles of every length in clusters, some dripping.

The scene is 1600 x 1000, cut to the screen round the middle (on a phone: the highest fell, the
trail and the bench). It is five layers, one over another: what stays still and takes long to draw
apart from what moves, so that what moves never makes the phone draw the forests again (page()).

How it is drawn: as the room and the characters (build_characters.py): each shape a little uneven
(a fixed seed, so it comes out the same each time), filled flat in muted colors, then gone over
with an ink line a little off the fill; soft shadows under things; and the layers that stay
still slightly warped (#m-hand, as the room's #who-hand), so no edge is ruler-straight. No grain or
grime.

What moves (public/css/morning.css, no script): drops swell at the icicles' tips and fall now and
then; once, a little after the page opens, a lump of snow slides off the eave and drops onto the
porch's edge with a soft puff; steam from the mugs rises and drifts; the mist along the forest
drifts slowly; two birds cross the sky now and then; the sunlight breathes a little; a few glints
on the snow.

    py -3 scripts/build_morning.py               # writes public/morning.html
"""

import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'morning.html'

INK = '#5d4c42'
SNOW_INK = '#8d9aa8'
GREEN_INK = '#2c3d33'
MOUNTAIN_INK = '#6f7d96'
SUN = (300, 518)
EDGE = 905  # the porch's front edge
rnd = random.Random(1224)


def f(n):
    s = f'{n:.1f}'
    return s[:-2] if s.endswith('.0') else ('0' if s == '-0' else s)


def pt(p):
    return f'{f(p[0])} {f(p[1])}'


def smooth(pts, closed=True, k=1 / 6):
    """A smooth line through the points (Catmull-Rom as cubic curves)."""
    n = len(pts)
    if closed:
        d = f'M{pt(pts[0])}'
        for i in range(n):
            p0, p1, p2, p3 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
            c1 = (p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k)
            c2 = (p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k)
            d += f'C{pt(c1)} {pt(c2)} {pt(p2)}'
        return d + 'Z'
    ext = [pts[0]] + list(pts) + [pts[-1]]
    d = f'M{pt(pts[0])}'
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        c1 = (p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k)
        c2 = (p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k)
        d += f'C{pt(c1)} {pt(c2)} {pt(p2)}'
    return d


def poly(pts):
    return 'M' + 'L'.join(pt(p) for p in pts) + 'Z'


def blob(cx, cy, rx, ry, wob=.035, n=12, deg=0):
    a0 = rnd.uniform(0, math.tau)
    pts = []
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    for i in range(n):
        a = a0 + math.tau * (i + rnd.uniform(-.15, .15)) / n
        r = 1 + rnd.uniform(-wob, wob)
        x, y = rx * r * math.cos(a), ry * r * math.sin(a)
        pts.append((cx + x * c - y * s, cy + x * s + y * c))
    return smooth(pts)


def inked(d, fill, ink=INK, w=2.0, off=(1.3, -.9), op=1, attrs=''):
    """A flat shape and its outline a little off it, like a print whose plates have slipped."""
    return (f'<path d="{d}" fill="{fill}"{attrs}/>'
            f'<path d="{d}" fill="none" stroke="{ink}" stroke-width="{f(w)}" stroke-linecap="round" '
            f'stroke-linejoin="round" opacity="{op}" transform="translate({f(off[0])} {f(off[1])})"/>')


def stroke(pts, color, w, op=1):
    return (f'<path d="{smooth(pts, closed=False)}" fill="none" stroke="{color}" stroke-width="{f(w)}" '
            f'stroke-linecap="round" stroke-linejoin="round" opacity="{op}"/>')


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def quad(p0, c, p1, t):
    return lerp(lerp(p0, c, t), lerp(c, p1, t), t)


def line_y(pts, x):
    """The height of a line (points left to right) at x."""
    for p, q in zip(pts, pts[1:]):
        if p[0] <= x <= q[0]:
            return p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])
    return pts[-1][1] if x > pts[-1][0] else pts[0][1]


def snow_layer(top_line, depth, sunny=True, hang=.35):
    """Snow lying along a line (points left to right): a lumpy top, a soft drooping underside."""
    top, bottom = [], []
    n = len(top_line)
    phase = rnd.uniform(0, 6)
    for i, (x, y) in enumerate(top_line):
        e = math.sin(math.pi * i / (n - 1)) ** .6
        hump = (2 + 5 * abs(math.sin(phase + i * 1.3))) * e
        top.append((x + rnd.uniform(-1, 1), y - hump - 1))
        sag = depth * (.35 + .65 * e) + (rnd.uniform(3, 7) if rnd.random() < hang else rnd.uniform(-1, 1.5))
        bottom.append((x + rnd.uniform(-1.5, 1.5), y + sag))
    return inked(smooth(top + bottom[::-1], k=.14), 'url(#m-cap)' if sunny else 'url(#m-cap-cool)', SNOW_INK, 1.3, (1, -.7), .75)


def icicle(x, y, ln, w, lean, rng):
    """An icicle: thick where it hangs, tapering unevenly with a ripple or two down it, its tip a
    little off true; a highlight down its sunny side. Returns it and where its tip is."""
    n = max(3, int(ln / 7))
    left, right = [], []
    for i in range(n):
        t = i / n
        half = max(1.4, w / 2 * (1 - t) ** .85) * (1 + (rng.uniform(-.14, .14) if i else 0))
        c = x + lean * ln * t * t
        right.append((c + half, y + ln * t))
        left.append((c - half, y + ln * t))
    tip = (x + lean * ln, y + ln)
    # A blunt, rounded tip, not a point.
    tips = [(tip[0] + 1.2, tip[1] - 1.2), (tip[0], tip[1]), (tip[0] - 1.2, tip[1] - 1.2)]
    out = f'<path d="{smooth(right + tips + left[::-1], k=.14)}" fill="url(#m-ice)" stroke="#9fb3c2" stroke-width=".9"/>'
    if ln > 14:
        out += stroke([(x - w * .2, y + 2), (x - w * .08 + lean * ln * .3, y + ln * .55)], '#ffffff', max(1, w * .14), .7)
    return out, tip


def icicles(rng):
    """Where icicles hang along the eave, as they form: in clusters where the meltwater runs off,
    one long one among shorter ones; here and there a stub alone; stretches with none.
    Each: x, length, thickness."""
    out = []
    x = -20 + rng.uniform(0, 40)
    while x < 1620:
        r = rng.random()
        if r < .2:
            x += rng.uniform(50, 150)
            continue
        if r < .42:
            out.append((x, rng.uniform(5, 12), rng.uniform(6, 8.5)))
            x += rng.uniform(30, 90)
            continue
        longest = min(84, max(16, rng.lognormvariate(math.log(32), .45)))
        k = rng.randint(1, 5)
        at = rng.randrange(k)
        for i in range(k):
            ln = longest if i == at else longest * rng.uniform(.2, .7)
            w = 5 + ln * rng.uniform(.17, .25)
            out.append((x, ln, w))
            x += w * .55 + rng.uniform(3, 13)
        x += rng.uniform(40, 140)
    return out


def drip(x, y, cls):
    """A drop of meltwater at a tip, swelling and falling (morning.css .drip)."""
    return (f'<g transform="translate({f(x)} {f(y)})"><path class="drip {cls}" '
            'd="M0 0C1.8 2.6 3.4 5 3.4 7.2A3.4 3.4 0 0 1-3.4 7.2C-3.4 5-1.8 2.6 0 0Z" '
            'fill="#eef5f8" stroke="#93a9b9" stroke-width=".8"/></g>')


def rising(cls, x, y, n, r, fill):
    """Soft round puffs that rise from a point, one after another (morning.css .steam, .vapor, .smoke)."""
    return ''.join(f'<g transform="translate({f(x)} {f(y)})"><circle class="{cls} {cls}-{k}" r="{f(r)}" fill="{fill}"/></g>'
                   for k in range(n))


# ---------------------------------------------------------------- defs

DEFS = f'''<defs>
    <linearGradient id="m-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8ea9c3"/><stop offset=".26" stop-color="#b9c9d8"/>
      <stop offset=".42" stop-color="#e2d9d6"/><stop offset=".52" stop-color="#f2d6c4"/><stop offset=".6" stop-color="#f6dcbc"/>
    </linearGradient>
    <radialGradient id="m-sun" cx="{SUN[0]}" cy="{SUN[1]}" r="760" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff7e4"/><stop offset=".07" stop-color="#fff0cf" stop-opacity=".95"/>
      <stop offset=".3" stop-color="#fbdcae" stop-opacity=".4"/><stop offset="1" stop-color="#f6d3a5" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="m-snow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ece9e4"/><stop offset=".3" stop-color="#f6f0e6"/><stop offset="1" stop-color="#e6ebf0"/>
    </linearGradient>
    <linearGradient id="m-deck" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#a08a75"/><stop offset="1" stop-color="#7c6a5c"/>
    </linearGradient>
    <linearGradient id="m-soffit" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#4c3e37"/><stop offset="1" stop-color="#65534a"/>
    </linearGradient>
    <radialGradient id="m-shade">
      <stop offset="0" stop-color="#9fb2c6" stop-opacity=".62"/><stop offset=".6" stop-color="#a9bbcd" stop-opacity=".34"/>
      <stop offset="1" stop-color="#b4c4d4" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="m-warm">
      <stop offset="0" stop-color="#fff2d8" stop-opacity=".85"/><stop offset="1" stop-color="#fff2d8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="m-cloud">
      <stop offset="0" stop-color="#fbf0e2" stop-opacity=".75"/><stop offset=".55" stop-color="#f8e6d2" stop-opacity=".4"/>
      <stop offset="1" stop-color="#f6e2cc" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="m-cloud-warm">
      <stop offset="0" stop-color="#f7d9c8" stop-opacity=".8"/><stop offset=".55" stop-color="#f3cfc0" stop-opacity=".42"/>
      <stop offset="1" stop-color="#f0cbbd" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="m-face" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fbe5d1"/><stop offset=".6" stop-color="#efd9cb"/><stop offset="1" stop-color="#e3d6d2"/>
    </linearGradient>
    <linearGradient id="m-haze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#eef0f2" stop-opacity="0"/><stop offset=".6" stop-color="#eceef1" stop-opacity=".45"/>
      <stop offset="1" stop-color="#eaedf0" stop-opacity=".85"/>
    </linearGradient>
    <radialGradient id="m-mist">
      <stop offset="0" stop-color="#fbf8f2" stop-opacity=".85"/><stop offset=".5" stop-color="#f6f1ea" stop-opacity=".5"/>
      <stop offset="1" stop-color="#f3eee8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="m-cap" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fffaf1"/><stop offset=".55" stop-color="#f3f1ec"/><stop offset="1" stop-color="#d4dce4"/>
    </linearGradient>
    <linearGradient id="m-cap-cool" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6f5f1"/><stop offset=".55" stop-color="#e6eaee"/><stop offset="1" stop-color="#c7d1db"/>
    </linearGradient>
    <linearGradient id="m-ice" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#cfe0ea" stop-opacity=".8"/>
    </linearGradient>
    <radialGradient id="m-glint">
      <stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#fffbef" stop-opacity=".8"/>
      <stop offset="1" stop-color="#fff6dc" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="m-puff">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".6" stop-color="#f6f6f2" stop-opacity=".7"/>
      <stop offset="1" stop-color="#eef1f3" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="m-steam">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".75"/><stop offset=".55" stop-color="#dfe5eb" stop-opacity=".5"/>
      <stop offset="1" stop-color="#d6dde4" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="m-smoke">
      <stop offset="0" stop-color="#e6e9ec" stop-opacity=".9"/><stop offset=".6" stop-color="#c9d0d8" stop-opacity=".5"/>
      <stop offset="1" stop-color="#c3cad3" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="m-deck-shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3b2c22" stop-opacity="0"/><stop offset="1" stop-color="#3b2c22" stop-opacity=".3"/>
    </linearGradient>
    <radialGradient id="m-ice-lantern" cx=".42" cy=".45" r=".6">
      <stop offset="0" stop-color="#f7fbfc" stop-opacity=".9"/><stop offset=".7" stop-color="#d6e4ec" stop-opacity=".8"/>
      <stop offset="1" stop-color="#b9cdd9" stop-opacity=".85"/>
    </radialGradient>
    <filter id="m-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
    <!-- Drawn by hand, as the room is (day-room.js #who-hand): no edge quite ruler-straight. -->
    <filter id="m-hand" x="-2%" y="-2%" width="104%" height="104%">
      <feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="1" seed="7" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="2.4" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>'''


# ---------------------------------------------------------------- sky

def sky():
    out = ['<rect width="1600" height="1000" fill="url(#m-sky)"/>']
    for cx, cy, w in ((1230, 140, 380), (560, 96, 260), (1420, 250, 220)):
        for _ in range(6):
            x = cx + rnd.uniform(-.5, .5) * w
            y = cy + rnd.uniform(-12, 12)
            rx, ry = w * rnd.uniform(.22, .4), rnd.uniform(10, 20)
            out.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(rx)}" ry="{f(ry)}" fill="url(#m-cloud)" '
                       f'transform="rotate({f(rnd.uniform(-3, 2))} {f(x)} {f(y)})"/>')
    # Lower down, long clouds lit pink from underneath by the low sun.
    for cx, cy, w in ((820, 318, 520), (330, 372, 340), (1330, 396, 380), (1060, 262, 300)):
        for _ in range(5):
            x = cx + rnd.uniform(-.5, .5) * w
            y = cy + rnd.uniform(-8, 8)
            rx, ry = w * rnd.uniform(.2, .36), rnd.uniform(6, 13)
            out.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(rx)}" ry="{f(ry)}" fill="url(#m-cloud-warm)" '
                       f'transform="rotate({f(rnd.uniform(-2, 1.5))} {f(x)} {f(y)})"/>')
    # The sun, low, half behind the fells on the left.
    out.append(f'<circle cx="{SUN[0]}" cy="{SUN[1]}" r="70" fill="#fff3d9" opacity=".55"/>')
    out.append(f'<circle cx="{SUN[0]}" cy="{SUN[1]}" r="32" fill="#fffaf0"/>')
    return '\n    '.join(out)


def birds():
    """Two birds, far off, crossing the sky now and then (morning.css .birds)."""
    wing = 'M-8 0Q-4 -5 0 0Q4 -5 8 0'

    def one(x, y, k):
        return (f'<g transform="translate({x} {y})"><path class="wing wing-{k}" d="{wing}" fill="none" '
                'stroke="#5e6170" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>')
    return f'<g transform="translate(0 182)"><g class="birds">{one(0, 0, 0)}{one(-26, 12, 1)}</g></g>'


# ---------------------------------------------------------------- the fells

# Lapland's fells (tunturi): low, broad and rounded, bare snow on top, spruces up their lower
# slopes thinning out toward the tree line. Each: the x of its top, how high its top is, and how
# far it runs out to the left and to the right.
BACK_FELLS = [(230, 510, 300, 270), (575, 480, 300, 330), (1090, 472, 340, 300), (1430, 500, 270, 330)]
FELLS = [(820, 440, 430, 390), (380, 514, 320, 280), (1265, 502, 300, 340), (30, 554, 260, 240), (1590, 540, 260, 260)]
BACK_FOOT, FOOT = 614, 642


def fell_line(cx, top, wl, wr, foot, rng, step=8):
    """A fell's skyline, left to right: a broad rounded top easing out into long low slopes, a
    gentle shoulder somewhere along it, and a little unevenness."""
    h = foot - top
    ph1, ph2 = rng.uniform(0, 6), rng.uniform(0, 6)
    sh = rng.uniform(-.55, .55)
    xs = [cx - wl + i * step for i in range(int((wl + wr) / step))] + [cx + wr]
    pts = []
    for x in xs:
        u = (x - cx) / (wl if x < cx else wr)
        g = math.cos(math.pi * max(-1, min(1, u)) / 2) ** 1.5
        g += .07 * math.exp(-((u - sh) / .2) ** 2) * (1 - abs(u))
        wob = (2.2 * math.sin(ph1 + x / 37) + 1.2 * math.sin(ph2 + x / 13)) * (1 - abs(u)) ** .5
        pts.append((x, min(foot + 2, foot - h * g + wob)))
    return pts


# Far-off spruces are thousands of the same few shapes: each drawn once, a pixel high, in each
# place's colors (body, snow, the shaded side of a loaded one), and set down where it stands.
TREE_COLORS = {
    'back': ('#8e9cac', '#eef0f2', '#c3ccd8'),
    'fell': ('#5a6f7f', '#f3eee8', '#b9c4d2'),
    'wood': ('#566c7b', '#f3eee8', '#b4bfcd'),
    'near': ('#4a606f', '#f3eee8', '#b4bfcd'),
}
TREE_WIDTHS = (.26, .3, .34)


def tree_defs():
    """The far-off spruce in each place's colors, a pixel high, standing on (0, 0): a narrow spire
    with snow on its sunny side, and loaded with crown snow (tykky), a white lumpy column."""
    out = []
    for name, (body, snow, shade) in TREE_COLORS.items():
        for i, w in enumerate(TREE_WIDTHS):
            spire = [(0, -1), (w * .32, -.6), (w * .18, -.58), (w * .5, -.22), (w * .28, -.2), (w * .55, 0), (-w * .55, 0),
                     (-w * .28, -.2), (-w * .5, -.22), (-w * .18, -.58), (-w * .32, -.6)]
            left = [(0, -1), (0, -.1), (-w * .5, -.22), (-w * .18, -.58), (-w * .32, -.6)]
            out.append(f'<g id="t-{name}-{i}"><path d="{tiny(spire)}" fill="{body}"/><path d="{tiny(left)}" fill="{snow}" opacity=".42"/></g>')
            column = [(0, -1), (w * .36, -.72), (w * .52, -.38), (w * .5, 0), (-w * .5, 0), (-w * .52, -.4), (-w * .34, -.7)]
            right = [(0, -1), (w * .36, -.72), (w * .52, -.38), (w * .5, 0), (w * .05, 0)]
            out.append(f'<g id="t-{name}-{i}-loaded"><path d="{tiny(column, True)}" fill="{snow}"/>'
                       f'<path d="{tiny(right)}" fill="{shade}" opacity=".55"/></g>')
    return '<defs>' + ''.join(out) + '</defs>'


def tiny(pts, round_=False):
    """A unit-sized shape, to three places."""
    if not round_:
        return 'M' + 'L'.join(f'{x:.3f} {y:.3f}' for x, y in pts) + 'Z'
    n = len(pts)
    d = f'M{pts[0][0]:.3f} {pts[0][1]:.3f}'
    for i in range(n):
        p0, p1, p2, p3 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) * .14, p1[1] + (p2[1] - p0[1]) * .14)
        c2 = (p2[0] - (p3[0] - p1[0]) * .14, p2[1] - (p3[1] - p1[1]) * .14)
        d += f'C{c1[0]:.3f} {c1[1]:.3f} {c2[0]:.3f} {c2[1]:.3f} {p2[0]:.3f} {p2[1]:.3f}'
    return d + 'Z'


def tiny_spruce(x, y, h, colors, loaded, rng):
    """A far-off spruce, a few pixels high, in the place's colors (TREE_COLORS)."""
    shape = f'#t-{colors}-{rng.randrange(len(TREE_WIDTHS))}' + ('-loaded' if loaded else '')
    return f'<use href="{shape}" transform="matrix({h:.2f} 0 0 {h:.2f} {x:.1f} {y:.1f})"/>'


def fell_trees(line, foot, h, count, size, colors, rng, treeline=.5):
    """Spruces up a fell's lower slopes: thick at the foot, in clumps and glades, thinning and
    shrinking toward the tree line, more of them loaded with snow up there."""
    phx, phy = rng.uniform(0, 6), rng.uniform(0, 6)
    trees, tries = [], 0
    while len(trees) < count and tries < count * 40:
        tries += 1
        x = rng.uniform(line[0][0] + 8, line[-1][0] - 8)
        v = .06 + (treeline - .06) * rng.random() ** 1.5
        y = foot - v * h + rng.uniform(0, 3)
        th = rng.uniform(*size) * (1 - .5 * v / treeline)
        if y - th < line_y(line, x) + 2:
            continue
        if rng.random() > .5 + .5 * math.sin(x / 47 + phx) * math.sin(y / 17 + phy):
            continue
        trees.append((y, x, th, rng.random() < .2 + .45 * v / treeline))
    return ''.join(tiny_spruce(x, y, th, colors, loaded, rng) for y, x, th, loaded in sorted(trees))


def fell(k, top, foot, look, rng):
    """A fell: shade all over, a softer half-light, and the sunny (left) side warm, rounding off
    toward the right; the outline in a soft ink; spruces on its lower slopes."""
    cx, ty, wl, wr = top
    h = foot - ty
    line = fell_line(cx, ty, wl, wr, foot, rng)
    outline = poly(line + [(cx + wr, foot + 30), (cx - wl, foot + 30)])
    out = [f'<clipPath id="m-fell-{k}"><path d="{outline}"/></clipPath>', f'<g clip-path="url(#m-fell-{k})">',
           f'<rect x="{f(cx - wl)}" y="{f(ty - 10)}" width="{f(wl + wr)}" height="{f(h + 40)}" fill="{look["shade"]}"/>']

    def lit_side(a, b):
        edge = [(cx + wr * (a * math.sin(math.pi * t) + b * t - .04), ty - 10 + (h + 40) * t) for t in (i / 8 for i in range(9))]
        return smooth([(cx - wl - 10, ty - 10)] + edge + [(cx - wl - 10, foot + 30)], k=.1)
    out.append(f'<path d="{lit_side(.3, .3)}" fill="{look["mid"]}"/>')
    out.append(f'<path d="{lit_side(.17, .12)}" fill="{look["lit"]}"/>')
    # A few stones showing where the wind has blown the top bare.
    for _ in range(look['stones']):
        x = cx + rng.uniform(-.45, .45) * (wl if rng.random() < .5 else wr)
        y = line_y(line, x) + rng.uniform(4, h * .25)
        out.append(f'<path d="{blob(x, y, rng.uniform(2, 4), rng.uniform(.8, 1.4), .2, 7)}" fill="{look["stone"]}" opacity=".3"/>')
    out.append('</g>')
    out.append(f'<path d="{smooth(line, closed=False, k=.1)}" fill="none" stroke="{MOUNTAIN_INK}" stroke-width="1.2" '
               f'stroke-linejoin="round" opacity="{look["ink"]}" transform="translate(1 -.6)"/>')
    out.append(fell_trees(line, foot, h, look['trees'], look['size'], look['colors'], rng))
    return ''.join(out)


def fells():
    rng = random.Random(4100)
    back = dict(shade='#d3dae6', mid='#e3e1e6', lit='#f4e8de', stone='#a9b2c2', stones=0, ink=.25, trees=300, size=(5, 9),
                colors='back')
    main = dict(shade='#c6cfde', mid='#ddd9e0', lit='url(#m-face)', stone='#8f97a8', stones=4, ink=.5, trees=900, size=(8, 15),
                colors='fell')
    out = [fell(k, top, BACK_FOOT, back, rng) for k, top in enumerate(BACK_FELLS)]
    # The highest at the back, lower ones in front of it.
    out += [fell(len(BACK_FELLS) + k, top, FOOT, dict(main, trees=900 if k == 0 else 480), rng)
            for k, top in enumerate(sorted(FELLS, key=lambda q: q[1]))]
    out.append(f'<rect x="-20" y="500" width="1640" height="{FOOT - 500}" fill="url(#m-haze)" opacity=".5"/>')
    return '\n    '.join(out)


def forest():
    """The forest along the foot of the fells: spruces close together, in clumps with gaps, some
    loaded with snow. Their feet go behind the edge of the snow in front."""
    rng = random.Random(4200)
    ph1, ph2 = rng.uniform(0, 6), rng.uniform(0, 6)
    trees = []
    while len(trees) < 900:
        x = rng.uniform(-20, 1620)
        y = rng.uniform(620, line_y(FIELD, x) + 4)
        if rng.random() > .3 + .7 * (.5 + .5 * math.sin(x / 61 + ph1)) * (.6 + .4 * math.sin(x / 23 + ph2)):
            continue
        trees.append((y, x, rng.uniform(11, 19) + (y - 620) * .4, rng.random() < .12))
    return ''.join(tiny_spruce(x, y, h, 'wood' if y < 642 else 'near', loaded, rng) for y, x, h, loaded in sorted(trees))


def mist():
    out = []
    for k, y in enumerate((622, 642)):
        group = []
        for _ in range(6):
            x = rnd.uniform(-100, 1700)
            group.append(f'<ellipse cx="{f(x)}" cy="{f(y + rnd.uniform(-6, 6))}" rx="{f(rnd.uniform(180, 320))}" '
                         f'ry="{f(rnd.uniform(12, 20))}" fill="url(#m-mist)" opacity=".6"/>')
        out.append(f'<g class="mist mist-{k}">{"".join(group)}</g>')
    return '\n    '.join(out)


# ---------------------------------------------------------------- the snow ahead

FIELD = [(-20, 664), (250, 656), (520, 668), (800, 660), (1080, 666), (1350, 657), (1620, 663)]

# The ground in front, in metres: X across (0 straight ahead), d away from the porch's edge.
HORIZON = 640


def ground_y(d):
    return HORIZON + 1325 / (d + 5)


def per_metre(y):
    return .2 * (y - HORIZON)


def to_screen(X, d):
    y = ground_y(d)
    return (800 + X * per_metre(y), y)


def field():
    out = [f'<path d="{smooth(FIELD, closed=False)}L1620 1000L-20 1000Z" fill="url(#m-snow)"/>']
    for cx, cy, rx, ry in ((1300, 860, 420, 70), (260, 880, 320, 60)):
        out.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#m-shade)" opacity=".6"/>')
    for cx, cy, rx, ry in ((560, 760, 300, 60), (700, 840, 260, 40)):
        out.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#m-warm)"/>')
    for y, x0, x1 in ((742, 360, 620), (790, 960, 1280), (850, 160, 480), (830, 1220, 1540)):
        mid = ((x0 + x1) / 2, y - 6)
        out.append(stroke([(x0, y), mid, (x1, y + 2)], '#cbd5df', 2, .8))
        out.append(stroke([(x0 + 6, y - 2.5), (mid[0], mid[1] - 2.5), (x1 - 6, y - 1)], '#fffaf2', 1.8, .9))
    return '\n    '.join(out)


# The trail: from the porch's steps across the snow and into the forest at the foot of the fells,
# (X, d) in metres. Trodden before last night's snow, its marker poles along it.
TRAIL = [(.2, 0), (-.8, 1.5), (-2.5, 4), (-1.5, 7), (1.5, 11), (4.5, 17), (6, 25), (6, 35), (5.5, 50), (5, 70)]


def trail_points(per=24):
    """The trail's middle as close points (X, d), a smooth line through TRAIL."""
    ext = [TRAIL[0]] + TRAIL + [TRAIL[-1]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1:i + 3]
        for j in range(per):
            t = j / per
            out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t ** 3)
                             for a, b, c, e in zip(p0, p1, p2, p3)))
    return out + [TRAIL[-1]]


def trail_x(d):
    pts = trail_points()
    for p, q in zip(pts, pts[1:]):
        if p[1] <= d <= q[1]:
            return p[0] + (q[0] - p[0]) * (d - p[1]) / (q[1] - p[1])
    return pts[-1][0]


def along(pts):
    """Each point of the trail with the way it runs (a unit step in metres) and its normal (to the right)."""
    out = []
    for i, p in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        tx, td = b[0] - a[0], b[1] - a[1]
        n = math.hypot(tx, td) or 1
        out.append((p, (tx / n, td / n), (td / n, -tx / n)))
    return out


def trail():
    """The trail as a soft trough in the snow, its shaded wall on the left, the lit one on the right."""
    pts = along(trail_points())

    def band(a, b):
        left = [to_screen(p[0] + nx * a, p[1] + nd * a) for p, _, (nx, nd) in pts]
        right = [to_screen(p[0] + nx * b, p[1] + nd * b) for p, _, (nx, nd) in pts]
        return smooth(left + right[::-1], k=.05)
    return '\n    '.join([f'<path d="{band(-.6, .6)}" fill="#dde3ea" opacity=".85"/>',
                         f'<path d="{band(-.66, -.46)}" fill="#c3cfda" opacity=".8"/>',
                         f'<path d="{band(.44, .64)}" fill="#fffaf3" opacity=".9"/>'])


def print_in_snow(cx, cd, along_, across, length, width, shift, color, op):
    """One print, an oval on the ground (half its length along the way, half its width across)
    as it is seen from here: a circle stretched onto the two projected half-axes."""
    cx, cd = cx + across[0] * shift, cd + across[1] * shift
    x, y = to_screen(cx, cd)
    ax, ay = to_screen(cx + along_[0] * length, cd + along_[1] * length)
    bx, by = to_screen(cx + across[0] * width, cd + across[1] * width)
    m = ' '.join(f'{v:.2f}' for v in (ax - x, ay - y, bx - x, by - y)) + f' {x:.1f} {y:.1f}'
    return f'<circle r="1" fill="{color}"' + (f' opacity="{op}"' if op != 1 else '') + f' transform="matrix({m})"/>'


def footprints():
    """Two people's prints, side by side along the trail from the porch's steps, each print drawn
    in the snow and seen from here (so the far ones lie flatter and smaller)."""
    pts = trail_points()
    out = []
    for off, start in ((-.25, .3), (.24, .55)):
        acc, nxt, k = 0, start, 0
        for a, b in zip(pts, pts[1:]):
            seg = math.hypot(b[0] - a[0], b[1] - a[1])
            while acc + seg >= nxt and nxt < 40:
                t = (nxt - acc) / seg
                cx, cd = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                tx, td = (b[0] - a[0]) / seg, (b[1] - a[1]) / seg
                nx, nd = td, -tx
                side = off + (.09 if k % 2 else -.09) + rnd.uniform(-.02, .02)
                cx, cd = cx + nx * side, cd + nd * side
                # Each foot a little turned out, its boot's sole and heel pressed in deeper.
                turn = (.18 if k % 2 else -.18) + rnd.uniform(-.06, .06)
                c, sn = math.cos(turn), math.sin(turn)
                ux, ud = tx * c - nx * sn, td * c - nd * sn
                vx, vd = ud, -ux
                out.append(print_in_snow(cx, cd, (ux, ud), (vx, vd), .17, .07, 0, '#cdd7e0', 1)
                           + print_in_snow(cx + ux * .05, cd + ud * .05, (ux, ud), (vx, vd), .075, .05, .01, '#aebecd', .8)
                           + print_in_snow(cx - ux * .1, cd - ud * .1, (ux, ud), (vx, vd), .045, .04, .01, '#aebecd', .8))
                nxt += .38
                k += 1
            acc += seg
    return '\n    '.join(out)


def markers():
    """Wooden poles along the trail's right side, their tops painted orange, as the trails there
    are marked. Returned with their depth on screen, to go in among the trees."""
    out = []
    for d in (4.5, 11, 19, 28, 39, 52):
        x, y = to_screen(trail_x(d) + 1.2, d)
        s = per_metre(y)
        hgt, w = 1.5 * s, max(1.6, .12 * s)
        svg = [f'<ellipse cx="{f(x + .25 * s)}" cy="{f(y + .5)}" rx="{f(.35 * s + 1)}" ry="{f(.06 * s + .6)}" fill="url(#m-shade)"/>']
        svg.append(f'<rect x="{f(x - w / 2)}" y="{f(y - hgt)}" width="{f(w)}" height="{f(hgt)}" fill="#7d6553"/>')
        svg.append(f'<rect x="{f(x - w / 2)}" y="{f(y - hgt)}" width="{f(w)}" height="{f(max(2.5, .3 * s))}" fill="#d4743f"/>')
        svg.append(f'<rect x="{f(x + w * .15)}" y="{f(y - hgt)}" width="{f(w * .35)}" height="{f(hgt)}" fill="#4b3a30" opacity=".25"/>')
        svg.append(f'<ellipse cx="{f(x)}" cy="{f(y - hgt)}" rx="{f(w * .75)}" ry="{f(w * .4)}" fill="#fbf8f2"/>')
        svg.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(w * 1.6)}" ry="{f(w * .5)}" fill="#f6f2ec"/>')
        out.append((y, ''.join(svg)))
    return out


def spruce(x, base, h, loaded=False):
    """A narrow Lapland spruce: short drooping boughs all the way up, snow on their tops; loaded
    with crown snow, its boughs are mostly under the white and a lump of it sits on the top."""
    out = []
    out.append(f'<ellipse cx="{f(x + h * .55)}" cy="{f(base + 4)}" rx="{f(h * .6)}" ry="{f(h * .06 + 3)}" fill="url(#m-shade)" '
               f'transform="rotate(8 {f(x + h * .55)} {f(base + 4)})"/>')
    out.append(stroke([(x, base), (x, base - h)], '#5b4638', max(1.2, h * .02)))
    n = max(5, int(h / 13))
    ink_w = .45 + .45 * min(1, h / 90)
    for i in range(n):
        t = i / (n - 1)
        y = base - h + h * t * .92
        w = h * (.04 + .17 * t ** .85) * rnd.uniform(.8, 1.2)
        drop = w * .45 + max(1.5, min(3, h / 40))
        pts = [(x, y - 2), (x + w * rnd.uniform(.9, 1.1), y + drop), (x + w * .5, y + drop + 2.5), (x, y + drop * .7 + 2),
               (x - w * .5, y + drop + 2.5), (x - w * rnd.uniform(.9, 1.1), y + drop)]
        out.append(inked(smooth(pts, k=.12), '#3e5a4b' if i % 2 else '#456352', GREEN_INK, ink_w, (.7, -.5), .6))
        if loaded:
            cap = [(x - w * 1.02, y + drop - .5), (x - w * .5, y + drop * .15), (x, y - 3), (x + w * .5, y + drop * .15),
                   (x + w * 1.02, y + drop - .5), (x + w * .45, y + drop * .8), (x, y + drop * .55), (x - w * .45, y + drop * .8)]
            out.append(f'<path d="{smooth(cap, k=.14)}" fill="url(#m-cap)"/>')
        elif rnd.random() < .85:
            cap = [(x - w * .95, y + drop - 1), (x - w * .4, y + drop * .35), (x, y - 1), (x + w * .35, y + drop * .3),
                   (x, y + drop * .3), (x - w * .5, y + drop * .7)]
            out.append(f'<path d="{smooth(cap, k=.12)}" fill="url(#m-cap)"/>')
    out.append(f'<ellipse cx="{f(x)}" cy="{f(base)}" rx="{f(h * .12 + 4)}" ry="{f(h * .02 + 2)}" fill="#f4f1ea"/>')
    return ''.join(out)


def field_trees():
    """Spruces standing about the snow, alone or two or three together, as they do there: more and
    smaller toward the forest, a few big ones near the porch at the sides; some young ones half
    under the snow. None on the trail. Returned with their depth on screen."""
    rng = random.Random(4300)
    items = []

    def place(d, x, metres, loaded):
        y = ground_y(d)
        X = (x - 800) / per_metre(y)
        if abs(X - trail_x(d)) < 1.9 + metres * .15 or abs(X - trail_x(d) - 1.2) < 1.2:
            return
        items.append((y, spruce(x, y, metres * per_metre(y), loaded)))

    # (nearest, farthest, how many groups, trees in a group, height in metres, screen x kept clear)
    bands = ((38, 70, 11, (1, 4), (6, 10), None), (16, 38, 8, (1, 3), (5, 9.5), None),
             (7, 16, 5, (1, 2), (6, 9), (540, 1060)), (2.6, 6, 3, (1, 1), (6.5, 8), (480, 1120)))
    for near, far, groups, per, metres, clear in bands:
        for _ in range(groups):
            d0 = rng.uniform(near, far)
            while True:
                x0 = rng.uniform(-40, 1640)
                if not clear or not clear[0] < x0 < clear[1]:
                    break
            X0 = (x0 - 800) / per_metre(ground_y(d0))
            for _ in range(rng.randint(*per)):
                d = max(near, d0 + rng.uniform(-1.5, 1.5))
                X = X0 + rng.uniform(-2.5, 2.5) if per[1] > 1 else X0
                place(d, 800 + X * per_metre(ground_y(d)), rng.uniform(*metres), rng.random() < .3)
    for _ in range(8):
        d = rng.uniform(5, 30)
        place(d, rng.uniform(-40, 1640), rng.uniform(1.2, 2.6), True)
    return items


# ---------------------------------------------------------------- the porch

POSTS = (470, 1130)
BULBS = ['#b45c50', '#c4a050', '#5f9375', '#6884a4', '#a97a98']
VP = (800, HORIZON)  # where the boards run to: the horizon, straight ahead
STEPS = (760, 900)  # the gap in the snow along the edge, where the steps go down

# The porch in metres, as seen from the doorway: eyes 1.6 m over the boards, the porch's edge 2.5 m
# out. X across (0 straight ahead), D away from us, H up from the boards. Everything on the porch is
# placed and sized by this, so the boards, the rail and the things on it agree: a board 14 cm wide,
# the rail 95 cm high, a bench seat at 46 cm.
EYE, FOCAL, EDGE_D = 1.6, 414, 2.5


def at_porch(X, D, H=0):
    return (800 + FOCAL * X / D, HORIZON + FOCAL * (EYE - H) / D)


def porch_scale(D):
    """Pixels to a metre at D."""
    return FOCAL / D


def toward(x, y_from, y_to):
    """Along the line from the vanishing point through (x, y_from): its x at y_to."""
    return VP[0] + (x - VP[0]) * (y_to - VP[1]) / (y_from - VP[1])


def shadow(cx, cy, rx, ry, o=.25):
    """A soft shadow under a thing, as in the room (day-room.js)."""
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" fill="#33251c" opacity="{o}" filter="url(#m-soft)"/>'


# ---------------------------------------------------------------- the boards

def boards():
    """The porch's boards, 14 cm wide, each its own plank: a shade of its own, a grain line or two,
    the gaps dark and the edge beside each lit, nails in rows over the joists, here and there a
    joint where two boards meet end to end, a few knots. Nearer us, under the eave, they are in
    shade."""
    rng = random.Random(6100)
    tones = ['#a58c75', '#9d856f', '#a9917a', '#987f6a', '#a28a72', '#a68e78']
    near_d = 1.7
    Xs = [-5.32 + .14 * i + rng.uniform(-.004, .004) for i in range(77)]
    planks = list(zip(Xs, Xs[1:]))
    out = [f'<path d="M-20 {EDGE}H1620V1010H-20Z" fill="#9a826d"/>']
    for a, b in planks:
        out.append(f'<path d="{poly([at_porch(a, EDGE_D), at_porch(b, EDGE_D), at_porch(b, near_d), at_porch(a, near_d)])}" '
                   f'fill="{rng.choice(tones)}"/>')
        for _ in range(rng.randint(1, 2)):
            u = a + (b - a) * rng.uniform(.2, .8)
            out.append(stroke([at_porch(u + rng.uniform(-.004, .004), D) for D in (EDGE_D - .01, 2.25, 2.0, near_d)], '#7d6655', .8, .28))
    out.append(f'<path d="M-20 {EDGE}H1620V1010H-20Z" fill="url(#m-deck-shade)"/>')
    for X in Xs:
        out.append(stroke([at_porch(X, EDGE_D), at_porch(X, near_d)], '#55453a', 1.5, .85))
        out.append(stroke([at_porch(X + .007, EDGE_D), at_porch(X + .007, near_d)], '#cdb69c', .8, .45))
    # Nails over the joists, and the joints.
    joints = set(rng.sample(range(len(planks)), 16))
    for row, D in enumerate((2.42, 2.1, 1.88)):
        y = at_porch(0, D)[1]
        r = porch_scale(D) * .0055
        for i, (a, b) in enumerate(planks):
            xa, xb = at_porch(a, D)[0], at_porch(b, D)[0]
            if xb < -20 or xa > 1620:
                continue
            if i in joints and (i + row) % 3 == 0:
                out.append(stroke([(xa + 1, y), (xb - 1, y + rng.uniform(-.5, .5))], '#55453a', 1.3, .8))
                nails = [(u, y + dy) for u in (.28, .72) for dy in (-3, 3)]
            else:
                nails = [(.27 + rng.uniform(-.02, .02), y), (.73 + rng.uniform(-.02, .02), y)]
            for u, yy in nails:
                x = xa + (xb - xa) * u
                out.append(f'<circle cx="{f(x)}" cy="{f(yy)}" r="{f(r)}" fill="#4a3c33"/>'
                           f'<circle cx="{f(x - r * .35)}" cy="{f(yy - r * .35)}" r="{f(r * .35)}" fill="#bfa98f" opacity=".6"/>')
    for _ in range(10):
        a, b = rng.choice(planks)
        D = rng.uniform(1.85, 2.45)
        x, y = at_porch(a + (b - a) * rng.uniform(.3, .7), D)
        rx = porch_scale(D) * rng.uniform(.012, .02)
        out.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(rx * .7)}" ry="{f(rx * .45)}" fill="#7a6250"/>'
                   f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(rx * 1.3)}" ry="{f(rx * .75)}" fill="none" stroke="#7a6250" stroke-width=".7" opacity=".45"/>')
    # The low sun comes in under the eave across the boards.
    out.append('<ellipse cx="420" cy="960" rx="520" ry="50" fill="url(#m-warm)" opacity=".7"/>')
    return out, [at_porch(X, EDGE_D)[0] for X in Xs]


def edge_drift(xs):
    """Snow blown up along the edge, deeper against the posts and in drifts here and there; cleared
    from the steps, the shovelled snow heaped at either side of them; snow caught in the gaps."""
    rng = random.Random(6200)
    out = []

    def depth(x):
        d = 3.5 + sum(a * math.exp(-((x - c) / w) ** 2) for c, a, w in
                      ((POSTS[0], 9, 46), (POSTS[1], 9, 46), (STEPS[0] - 6, 13, 16), (STEPS[1] + 6, 13, 16), (210, 5, 90), (1380, 6, 80)))
        return d

    for x0, x1 in ((-20, STEPS[0]), (STEPS[1], 1640)):
        xs_ = [x0 + (x1 - x0) * i / int((x1 - x0) / 12) for i in range(int((x1 - x0) / 12) + 1)]
        top = [(x, EDGE + 1 - depth(x) * .55 - rng.uniform(0, 1.5)) for x in xs_]
        bottom = [(x + rng.uniform(-1, 1), EDGE + depth(x) * .55 + rng.uniform(0, 1.5)) for x in xs_]
        if x0 > 0:
            top[0] = (x0 - 4, EDGE + 2)
        if x1 < 1600:
            top[-1] = (x1 + 4, EDGE + 2)
        out.append(inked(smooth(top + bottom[::-1], k=.14), 'url(#m-cap)', SNOW_INK, 1.2, (.8, -.5), .7))
        shade = [(x, y - (y - t) * .35) for (x, y), (_, t) in zip(bottom, top)]
        out.append(f'<path d="{smooth(shade + bottom[::-1], k=.14)}" fill="#c4d0db" opacity=".55"/>')
    for x in xs:
        if STEPS[0] - 10 < x < STEPS[1] + 10 or not -20 < x < 1620:
            continue
        ln = rng.uniform(5, 16)
        out.append(stroke([(x + .4, EDGE + 3), (toward(x, EDGE, EDGE + 3 + ln) + .4, EDGE + 3 + ln)], '#f2f1ee', 1.5, .85))
    # Bits of snow knocked off boots on the steps.
    for _ in range(9):
        x, y = rng.uniform(STEPS[0] + 10, STEPS[1] - 10), rng.uniform(EDGE + 2, EDGE + 18)
        out.append(f'<path d="{blob(x, y, rng.uniform(1.5, 3.5), rng.uniform(1, 2), .3, 7)}" fill="#eef1f3"/>')
    return out


def boot_prints():
    """Snow from boots, from the steps toward the door behind us: the two came back in from their
    walk along the trail. Each print is what the treads let go of: bits of packed snow in the shape
    of the sole's lugs and the heel, fewer of them the nearer the door. Sized on the boards (a
    boot about 29 cm long, 11 cm wide), so the nearer prints are long."""
    rng = random.Random(6300)
    out = []
    sole = [(-.035, -.11), (0, -.12), (.035, -.11), (-.04, -.07), (0, -.075), (.04, -.07), (-.035, -.03), (.03, -.03)]
    heel = [(-.03, .07), (.02, .075), (-.005, .1), (.03, .1)]
    for lane, steps in ((.02, (2.38, 2.1, 1.92)), (.3, (2.46, 2.24, 2.0))):
        for k, D in enumerate(steps):
            X = lane + (.07 if k % 2 else -.07)
            keep = .92 - k * .18
            bits = []
            for u, v in sole + heel:
                if rng.random() < keep:
                    x, y = at_porch(X + u, D + v)
                    sc = porch_scale(D + v)
                    bits.append(blob(x, y, sc * rng.uniform(.012, .018), sc * rng.uniform(.006, .009) * 1.4, .3, 7))
            out.append(f'<path d="{"".join(bits)}" fill="#eaeff3" opacity="{f(.95 - k * .12)}"/>')
            for _ in range(2):
                if rng.random() < .5:
                    x, y = at_porch(X + rng.uniform(-.15, .15), D + rng.uniform(-.1, .1))
                    out.append(f'<path d="{blob(x, y, 2, 1.2, .3, 6)}" fill="#eaeff3" opacity=".8"/>')
    return out


def rag_rug():
    """The rag rug (räsymatto) by the door behind us: its far end, fringed, striped in old cloth;
    one corner turned up."""
    rng = random.Random(6400)
    y0 = 979
    xa, xb = 772, 1004
    shape = [(xa, y0), (xb, y0), (toward(xb, y0, 1012), 1012), (toward(xa, y0, 1012), 1012)]
    out = [shadow((xa + xb) / 2, y0 + 3, 130, 4, .2)]
    fringe = ''.join(f'M{f(x)} {f(y0 + .5)}l{f(rng.uniform(-1, 1))} {f(-rng.uniform(3, 5))}' for x in range(xa + 4, xb - 2, 5))
    out.append(f'<path d="{fringe}" stroke="#ddd2c0" stroke-width="1.4" stroke-linecap="round"/>')
    out.append(inked(poly(shape), '#e3d9c8', INK, 1.2, (.7, -.5)))
    out.append(f'<clipPath id="m-rug"><path d="{poly(shape)}"/></clipPath><g clip-path="url(#m-rug)">')
    y = y0 + 3
    colors = ['#7f91a2', '#e3d9c8', '#b9786c', '#a9a59d', '#e3d9c8', '#6f8070', '#c4a061', '#e3d9c8']
    i = 0
    while y < 1012:
        h = rng.uniform(2.5, 6)
        out.append(f'<rect x="760" y="{f(y)}" width="270" height="{f(h)}" fill="{colors[i % len(colors)]}" opacity=".85"/>')
        y += h
        i += 1
    knots = ''.join(f'M{f(rng.uniform(xa, xb + 20))} {f(rng.uniform(y0 + 2, 1010))}h{f(rng.uniform(2, 5))}' for _ in range(60))
    out.append(f'<path d="{knots}" stroke="#f3ece0" stroke-width=".9" opacity=".5"/>')
    knots = ''.join(f'M{f(rng.uniform(xa, xb + 20))} {f(rng.uniform(y0 + 2, 1010))}h{f(rng.uniform(2, 4))}' for _ in range(40))
    out.append(f'<path d="{knots}" stroke="#5c4b40" stroke-width=".8" opacity=".25"/>')
    out.append('</g>')
    # Its far corner turned up a little, showing the plainer back of the weave.
    out.append(inked(smooth([(xb - 16, y0 + .5), (xb, y0), (xb - 3, y0 - 6), (xb - 10, y0 - 4.5)], k=.12), '#d3c8b6', INK, 1, (.6, -.4)))
    out.append(stroke([(xb - 13, y0 - 1.5), (xb - 3.5, y0 - 3.5)], '#b9786c', 1.2, .5))
    return out


def ice_lantern(x, y):
    """An ice lantern (jäälyhty) by the steps, as they set them out there in winter: a bowl of ice,
    its tea light burnt down overnight."""
    out = [shadow(x + 4, y + 1, 22, 4, .22)]
    bowl = [(x - 15, y), (x + 15, y + 1), (x + 18, y - 12), (x + 15, y - 24), (x + 13, y - 29), (x - 12, y - 30), (x - 16, y - 23),
            (x - 18, y - 11)]
    out.append(f'<path d="{smooth(bowl, k=.14)}" fill="url(#m-ice-lantern)" stroke="#9fb3c2" stroke-width="1"/>')
    out.append(f'<ellipse cx="{f(x)}" cy="{f(y - 29.5)}" rx="12.5" ry="3.2" fill="#d3e0e8" stroke="#9fb3c2" stroke-width=".8"/>')
    out.append(f'<ellipse cx="{f(x)}" cy="{f(y - 29.5)}" rx="9" ry="2" fill="#b7c8d4"/>')
    # The tea light inside, seen through the ice, and its burnt wick.
    out.append(f'<path d="M{f(x - 6)} {f(y - 15)}V{f(y - 9)}Q{f(x)} {f(y - 7)} {f(x + 6)} {f(y - 9)}V{f(y - 15)}Z" fill="#c9c9c4" opacity=".75"/>')
    out.append(f'<ellipse cx="{f(x)}" cy="{f(y - 15)}" rx="6" ry="1.6" fill="#ece6d8" opacity=".85"/>')
    out.append(stroke([(x, y - 15.5), (x + .6, y - 18)], '#2f2a28', 1.1, .8))
    out.append(stroke([(x - 12, y - 25), (x - 14, y - 12), (x - 11, y - 3)], '#ffffff', 2, .7))
    for bx, by, r in ((x + 7, y - 20, 1.3), (x + 10, y - 9, 1), (x - 4, y - 5, .9), (x + 3, y - 25, .8)):
        out.append(f'<circle cx="{f(bx)}" cy="{f(by)}" r="{r}" fill="none" stroke="#ffffff" stroke-width=".6" opacity=".8"/>')
    out.append(inked(blob(x + 2, y + 1, 21, 3, .12, 10), 'url(#m-cap)', SNOW_INK, .9, (.6, -.4), .6))
    return out


def deck():
    out, xs = boards()
    out += edge_drift(xs)
    out += boot_prints()
    out += rag_rug()
    x, y = at_porch(.75, 2.44)
    out.append(f'<g transform="translate({f(x)} {f(y)}) scale(1.15) translate({f(-x)} {f(-y)})">' + ''.join(ice_lantern(x, y)) + '</g>')
    return '\n    '.join(out)


# ---------------------------------------------------------------- what is on the porch

def enamel_mug(x, y, body, rim, drink, size, spoon=False):
    """An enamel mug, the Finnish kind, standing at (x, y): a dark rolled rim, the enamel chipped in
    a spot or two; drawn size times its usual 21 high."""
    o = [shadow(3, 1, 15, 3.4, .3)]
    o.append('<path d="M10 -17C18.5 -17 18.5 -5.5 10 -5.5" fill="none" stroke="#56443a" stroke-opacity=".6" stroke-width="4.6" stroke-linecap="round"/>')
    o.append(f'<path d="M10 -17C18.5 -17 18.5 -5.5 10 -5.5" fill="none" stroke="{body}" stroke-width="2.8" stroke-linecap="round"/>')
    o.append(inked('M-10 -20V-2Q-10 0 -8 0H8Q10 0 10 -2V-20Z', body, INK, 1.2, (.7, -.5)))
    o.append('<path d="M4.5 -20H10V-2Q10 0 8 0H4.5Z" fill="#2c2420" opacity=".1"/>')
    o.append('<rect x="-7.4" y="-17.5" width="2" height="13" rx="1" fill="#ffffff" opacity=".38"/>')
    o.append(f'<path d="M-10 -1.6Q0 1.2 10 -1.6" fill="none" stroke="{rim}" stroke-width="1.3"/>')
    o.append(f'<ellipse cx="0" cy="-20" rx="10" ry="2.7" fill="{rim}"/><ellipse cx="0" cy="-19.8" rx="8.6" ry="2" fill="{drink}"/>')
    o.append('<ellipse cx="-2.5" cy="-20.2" rx="3" ry=".6" fill="#ffffff" opacity=".25"/>')
    o.append('<circle cx="-4.6" cy="-16.6" r="1" fill="#2c2a2e"/><circle cx="6.2" cy="-5.4" r=".8" fill="#2c2a2e"/>')
    if spoon:
        o.append('<path d="M2 -19.5L8.5 -33" stroke="#a9a49c" stroke-width="1.5" stroke-linecap="round"/>'
                 '<ellipse cx="9" cy="-34" rx="1.6" ry="2.4" transform="rotate(26 9 -34)" fill="#bdb8b0"/>')
    return f'<g transform="translate({f(x)} {f(y)}) scale({size})">' + ''.join(o) + '</g>'


def bun_plate(x, y, size=1.0):
    """A small plate, and on it a cinnamon bun (korvapuusti) with pearl sugar, a bite out of it."""
    o = [shadow(x + 3, y + 1, 21, 3.5, .25)]
    o.append(inked(smooth([(x - 20, y - 2), (x, y - 7.6), (x + 20, y - 2), (x, y + 3.6)], k=.18), '#ece5d9', INK, 1.1, (.7, -.5)))
    o.append(f'<ellipse cx="{f(x)}" cy="{f(y - 2.4)}" rx="13.5" ry="3.4" fill="none" stroke="#cfc5b5" stroke-width=".9"/>')
    o.append(f'<ellipse cx="{f(x)}" cy="{f(y - 2)}" rx="18.6" ry="4.8" fill="none" stroke="#7f91a2" stroke-width=".8" opacity=".8"/>')
    bun = [(x - 13, y - 3), (x - 12, y - 10), (x - 5, y - 15), (x + 3, y - 15.5), (x + 6, y - 12), (x + 9.5, y - 13.5), (x + 12.5, y - 10),
           (x + 13, y - 3)]
    o.append(inked(smooth(bun, k=.15), '#b9824f', INK, 1.1, (.7, -.5)))
    o.append(stroke([(x - 9, y - 6), (x - 6, y - 11), (x + 1, y - 12), (x + 4, y - 8)], '#8e5a35', 1.2, .8))
    o.append(stroke([(x - 3, y - 4), (x + 2, y - 7), (x + 8, y - 6)], '#8e5a35', 1.1, .7))
    o.append(stroke([(x - 10, y - 9), (x - 4, y - 13.5), (x + 2, y - 14)], '#e0b37c', 1.2, .6))
    # The bite: a pale crumb where it was bitten, crumbs on the plate.
    o.append(f'<path d="M{f(x + 6)} {f(y - 12)}Q{f(x + 7.5)} {f(y - 9.5)} {f(x + 9.5)} {f(y - 13.5)}" fill="#efdcc0"/>')
    for sx, sy in ((-7, -12.5), (-3, -14), (1, -13.4), (-9.5, -9), (4, -10.5), (-5, -9.5)):
        o.append(f'<circle cx="{f(x + sx)}" cy="{f(y + sy)}" r=".9" fill="#fbf8f1"/>')
    for cx, cy in ((x + 15, y - 1.5), (x + 11, y), (x - 15.5, y - 2)):
        o.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r=".9" fill="#b9824f"/>')
    return f'<g transform="translate({f(x)} {f(y)}) scale({size}) translate({f(-x)} {f(-y)})">' + ''.join(o) + '</g>'


def mitten(x, y, deg, size=1.0):
    """A knitted mitten, red with a white band of stars and a ribbed cuff, lying at (x, y)."""
    shape = smooth([(-14, -4), (-2, -6.5), (8, -6), (13, -2.5), (13, 2.5), (8, 6), (1, 6.5), (-2, 9.5), (-6, 9), (-6, 5.5), (-14, 4.5)], k=.15)
    o = [inked(shape, '#b5544a', INK, 1.1, (.6, -.4))]
    o.append('<path d="M-14 -4.2H-19V4.6H-14Z" fill="#e8dfcf"/>')
    o.append('<path d="M-18 -4V4.4M-16.5 -4.1V4.5M-15 -4.2V4.6" stroke="#cfc4b2" stroke-width=".7"/>')
    o.append('<path d="M-11 -5.2V5" stroke="#e8dfcf" stroke-width="3"/>')
    o.append('<path d="M-11 -4l-1.5 2 1.5 2 1.5-2zM-11 1l-1.5 2 1.5 2 1.5-2z" fill="#b5544a"/>')
    o.append('<path d="M-1 -5.8V6" stroke="#e8dfcf" stroke-width="1" stroke-dasharray="1.2 1.4"/>')
    return (shadow(x + 2, y + 2, 15 * size, 4 * size, .22)
            + f'<g transform="translate({f(x)} {f(y)}) rotate({deg}) scale({size})">' + ''.join(o) + '</g>')


def bench():
    """A pine bench by the steps, without a back, near us (its feet just below the picture's edge):
    three planks for a seat, splayed legs with stretchers, its end grain showing on the end toward
    us, a ring where a mug stood another day. On it the two enamel mugs, still steaming, a cinnamon
    bun with a bite out of it, a folded wool blanket with a mitten on it; the other mitten has fallen
    on the rag rug. Sized on the porch: 1.5 m long, the seat 46 cm up and 35 cm deep."""
    rng = random.Random(6500)
    X0, X1, Df, Db, H = -1.62, -.12, 1.8, 2.15, .46
    thick = .045

    def top(X, t):  # on the seat's top, t from the front (0) to the back (1)
        return at_porch(X, Df + (Db - Df) * t, H)
    out = [shadow(at_porch(-.8, 2.0)[0] + 30, at_porch(-.8, 1.98)[1], 190, 12, .3)]
    # The back legs and stretchers, behind.
    leg_x = (X0 + .1, X1 - .1)
    for X in leg_x:
        (xt, yt), (xb, yb) = at_porch(X, Db - .04, H - thick), at_porch(X + (-.02 if X < -.8 else .02), Db - .04)
        w = porch_scale(Db) * .025
        out.append(shadow(xb + 3, yb + 1, w * 2, 2, .3))
        out.append(inked(poly([(xt - w, yt), (xt + w, yt), (xb + w, yb), (xb - w, yb)]), '#6f5a4a', INK, 1, (.6, -.4)))
    a, b = at_porch(leg_x[0], Db - .04, .16), at_porch(leg_x[1], Db - .04, .16)
    hb = porch_scale(Db) * .03
    out.append(inked(poly([a, b, (b[0], b[1] + hb), (a[0], a[1] + hb)]), '#6a5546', INK, .9, (.6, -.4)))
    a, b = at_porch(leg_x[1], Df + .04, .16), at_porch(leg_x[1], Db - .04, .16)
    out.append(inked(poly([a, b, (b[0], b[1] + hb), (a[0], a[1] + porch_scale(Df) * .03)]), '#7a6352', INK, .9, (.6, -.4)))
    a, b = at_porch(leg_x[0], Df + .04, .16), at_porch(leg_x[1], Df + .04, .16)
    hf = porch_scale(Df) * .035
    out.append(inked(poly([a, b, (b[0], b[1] + hf), (a[0], a[1] + hf)]), '#7c6656', INK, 1.1, (.6, -.4)))
    out.append(stroke([(a[0] + 3, a[1] + 1.5), (b[0] - 3, b[1] + 1.5)], '#a08a74', 1, .6))
    for X in leg_x:
        (xt, yt), (xb, yb) = at_porch(X, Df + .04, H - thick), at_porch(X + (-.025 if X < -.8 else .025), Df + .04, -.02)
        w = porch_scale(Df) * .028
        out.append(inked(poly([(xt - w, yt), (xt + w, yt), (xb + w * 1.08, yb), (xb - w * 1.08, yb)]), '#8a7462', INK, 1.3, (.7, -.5)))
        out.append(f'<path d="{poly([(xt + w * .3, yt), (xt + w, yt), (xb + w * 1.08, yb), (xb + w * .3, yb)])}" fill="#2c2420" opacity=".14"/>')
        out.append(f'<circle cx="{f(xt + (xb - xt) * .74)}" cy="{f(a[1] + hf / 2)}" r="1.6" fill="#5a473a"/>')
    # The seat: three planks.
    out.append(inked(poly([top(X0, 0), top(X1, 0), top(X1, 1), top(X0, 1)]), '#b09780', INK, 1.4, (.8, -.5)))
    tones = ['#b39a82', '#aa917a', '#b6a089']
    for i in range(3):
        t0, t1 = i / 3, (i + 1) / 3
        out.append(f'<path d="{poly([top(X0, t0), top(X1, t0), top(X1, t1), top(X0, t1)])}" fill="{tones[i]}"/>')
        for _ in range(3):
            t = t0 + (t1 - t0) * rng.uniform(.2, .8)
            pa, pb = top(X0 + .03, t), top(X1 - .03, t)
            out.append(stroke([pa, ((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2 + rng.uniform(-.6, .6)), pb], '#8f7865', .8, .35))
    for t in (1 / 3, 2 / 3):
        out.append(stroke([top(X0, t), top(X1, t)], '#6f5a4a', 1.6, .8))
        out.append(stroke([(top(X0, t)[0], top(X0, t)[1] + 1.5), (top(X1, t)[0], top(X1, t)[1] + 1.5)], '#d6bfa3', .9, .5))
    out.append(stroke([(top(X0, 0)[0] + 2, top(X0, 0)[1] - .6), (top(X1, 0)[0] - 2, top(X1, 0)[1] - .6)], '#d8c2a6', 1.2, .7))
    rx, ry = top(-1.32, .55)
    out.append(f'<ellipse cx="{f(rx)}" cy="{f(ry)}" rx="13" ry="3.6" fill="none" stroke="#7d6553" stroke-width=".9" opacity=".35"/>')
    rx, ry = at_porch(-1.05, Df, H - thick / 2)
    out.append(f'<ellipse cx="{f(rx)}" cy="{f(ry)}" rx="3.6" ry="2.2" fill="#6f5a4a"/>')
    # The front face, and the end toward us with its end grain.
    fl, fr = top(X0, 0), top(X1, 0)
    th = porch_scale(Df) * thick
    out.append(inked(poly([fl, fr, (fr[0], fr[1] + th), (fl[0], fl[1] + th)]), '#8f7764', INK, 1.4, (.8, -.5)))
    out.append(stroke([(fl[0] + 10, fl[1] + th * .5), ((fl[0] + fr[0]) / 2, fl[1] + th * .45), (fr[0] - 30, fl[1] + th * .55)], '#755f4e', .8, .5))
    br = top(X1, 1)
    out.append(inked(poly([fr, br, (br[0], br[1] + porch_scale(Db) * thick), (fr[0], fr[1] + th)]), '#c7ab8b', INK, 1.1, (.6, -.4)))
    # On the seat: the bun, the blanket with a mitten on it, the mugs. The small things are drawn
    # a third bigger than they would be, as an illustrator would, so they read at a glance.
    out.append(bun_plate(*top(-.98, .5), size=1.45))
    out.append(blanket(top, X1))
    out.append(mitten(*top(-.27, .55), -14, 1.6))
    m1, m2 = top(-.76, .58), top(-.58, .36)
    out.append(enamel_mug(*m1, '#ebe4d6', '#3d5068', '#5a3a2a', 1.65))
    out.append(enamel_mug(*m2, '#a85448', '#3a3433', '#7a5641', 1.65, spoon=True))
    out.append(mitten(*at_porch(.05, 1.9), 168, 1.85))
    steam = rising('steam', m1[0], m1[1] - 40, 3, 11, 'url(#m-steam)') + rising('vapor', m2[0], m2[1] - 40, 3, 11, 'url(#m-steam)')
    return '\n    '.join(out), steam


def blanket(top, X1):
    """A folded wool blanket on the bench's end, cream with stripes of rust and slate blue: folded in
    layers on the seat (the edge of the top fold showing), its end hanging over the front in soft
    folds, fringed. About 40 cm across."""
    A, B = X1 - .32, X1 - .01
    (a, front), (b, _) = top(A, 0), top(B, 0)
    lie = smooth([top(A, .92), top(B, .92), (b + 1, front - 1), (a, front)], k=.06)
    drop = 30
    hang = [(a - 2, front - 1), (b + 2, front - 2), (b + 4, front + 12), (b + 2, front + drop), (b - 18, front + drop + 3.5),
            (b - 38, front + drop), (a + 20, front + drop + 3.5), (a + 1, front + drop), (a - 4, front + 12)]
    out = [inked(lie, '#e8dfcf', INK, 1.2, (.7, -.5))]
    fold = [top(A + .01, .3), top((A + B) / 2, .32), top(B - .01, .3)]
    out.append(stroke([(x, y + 2) for x, y in fold], '#9c8f7d', 2.4, .35))
    out.append(stroke(fold, '#f7f1e6', 1.4, .9))
    for t, color, w in ((.62, '#a85a50', 3), (.74, '#6f8296', 1.6)):
        out.append(stroke([top(A + .01, t), top(B - .01, t)], color, w, .85))
    out.append(stroke([top(A + .01, .14), top(B - .01, .14)], '#a85a50', 2.6, .8))
    out.append(inked(smooth(hang, k=.12), '#e8dfcf', INK, 1.2, (.7, -.5)))
    out.append(f'<clipPath id="m-blanket"><path d="{smooth(hang, k=.12)}"/></clipPath><g clip-path="url(#m-blanket)">')
    for y, color, h in ((front + 9, '#a85a50', 4), (front + 15, '#6f8296', 2), (front + 24, '#a85a50', 4)):
        out.append(f'<path d="M{f(a - 6)} {f(y)}Q{f((a + b) / 2)} {f(y + 2)} {f(b + 6)} {f(y - .2)}" fill="none" stroke="{color}" stroke-width="{h}" opacity=".85"/>')
    for x in (a + 20, b - 18, b - 38):
        out.append(f'<path d="M{f(x - 4)} {f(front + 2)}Q{f(x)} {f(front + 16)} {f(x + 1)} {f(front + drop + 4)}L{f(x + 6)} {f(front + drop + 4)}'
                   f'Q{f(x + 4)} {f(front + 16)} {f(x + 3)} {f(front + 2)}Z" fill="#5c4b40" opacity=".13"/>')
    out.append(f'<path d="M{f(a - 4)} {f(front + 2)}H{f(b + 6)}" stroke="#2c2420" stroke-width="4" opacity=".08"/>')
    out.append('</g>')
    out.append(stroke([(a - 1, front - .4), ((a + b) / 2, front - 1.4), (b + 2, front - 1.4)], '#f7f1e6', 2, .85))
    rng = random.Random(6550)
    fringe = ''.join(f'M{f(x)} {f(front + drop + .5 + (3 if abs(x - b + 18) < 8 or abs(x - a - 20) < 8 else 0))}l{f(rng.uniform(-.8, .8))} 5'
                     for x in range(int(a) + 3, int(b) + 2, 4))
    out.append(f'<path d="{fringe}" stroke="#ddd2c0" stroke-width="1.3" stroke-linecap="round"/>')
    return ''.join(out)


def railing():
    """On a wide screen: the porch rail on both sides of the steps, the garland on it, bulbs off;
    a snow shovel leaning on the post by the steps."""
    rng = random.Random(6600)
    out = []
    for x0, x1 in ((-20, POSTS[0]), (POSTS[1], 1620)):
        x = x0 + 18
        while x < x1 - 8:
            j = rng.uniform(-.5, .5)
            out.append(inked(poly([(x - 3.8, 760), (x + 3.8, 760), (x + 3.8 + j, EDGE), (x - 3.8 + j, EDGE)]), '#8f7a68', INK, 1, (.7, -.5)))
            out.append(f'<path d="M{f(x + 1.3)} 760H{f(x + 3.8)}L{f(x + 3.8 + j)} {EDGE}H{f(x + 1.3 + j)}Z" fill="#2c2420" opacity=".13"/>')
            x += 20 + rng.uniform(-.8, .8)
        for y, h in ((746, 14), (880, 9)):
            out.append(inked(smooth([(x0, y), (x1, y + 1), (x1, y + h + 1), (x0, y + h)], k=.02), '#9a8572', INK, 1.4))
            out.append(f'<path d="M{x0} {y + h - 3}L{x1} {y + h - 2}V{y + h + 1}L{x0} {y + h}Z" fill="#2c2420" opacity=".12"/>')
            out.append(stroke([(x0, y + 1.6), (x1, y + 2.4)], '#c2ab92', 1, .55))
        out.append(snow_layer([(x, 745 + rnd.uniform(-.6, .6)) for x in range(int(x0), int(x1) + 1, 30)], 6, True, .3))
        out.append(snow_layer([(x, 879 + rnd.uniform(-.6, .6)) for x in range(int(x0), int(x1) + 1, 40)], 3, True, .2))
    for x in POSTS:
        out.append(inked(poly([(x - 10, 734), (x + 10, 734), (x + 10.5, EDGE + 2), (x - 10.5, EDGE + 2)]), '#8a7462', INK, 1.6))
        out.append(f'<path d="M{x + 3.5} 734H{x + 10}L{x + 10.5} {EDGE + 2}H{x + 4}Z" fill="#2c2420" opacity=".15"/>')
        out.append(stroke([(x - 8, 738), (x - 8.4, EDGE - 2)], '#b39c84', 1.2, .6))
        out.append(inked(poly([(x - 14, 726), (x + 14, 726), (x + 14, 735), (x - 14, 735)]), '#7c6656', INK, 1.3))
        out.append(f'<path d="M{x - 14} 732H{x + 14}V735H{x - 14}Z" fill="#2c2420" opacity=".14"/>')
        out.append(inked(blob(x, 724, 16, 6, .1, 10), 'url(#m-cap)', SNOW_INK, 1.3))
    greens = ['#2c6443', '#3a7a4e', '#4b8c5a', '#2f5a3e', '#5c9a63']
    bulbs = []
    for x0, x1 in ((-20, POSTS[0]), (POSTS[1], 1620)):
        hooks = [x0 + (x1 - x0) * k / 3 for k in range(4)]
        for p, q in zip(hooks, hooks[1:]):
            p0, p1 = (p, 750), (q, 750)
            c = ((p + q) / 2, 796)
            for s in range(25):
                x, y = quad(p0, c, p1, s / 24)
                for _ in range(2):
                    out.append(f'<path d="{blob(x + rnd.uniform(-3, 3), y + rnd.uniform(-3, 3), 8, 4.2, .1, 7, rnd.uniform(0, 180))}" '
                               f'fill="{rnd.choice(greens)}"/>')
            for t in (.25, .5, .75):
                bulbs.append(quad(p0, c, p1, t))
    for j, (x, y) in enumerate(bulbs):
        a = rnd.uniform(-12, 12)
        out.append(f'<g transform="rotate({f(a)} {f(x)} {f(y + 4)})">'
                   f'<rect x="{f(x - 2.8)}" y="{f(y + 4)}" width="5.6" height="5" rx="1" fill="#8b8781"/>'
                   + inked(blob(x, y + 16, 5.8, 8.5, .04, 10), BULBS[j % len(BULBS)], INK, 1.1, (.8, -.6))
                   + f'<ellipse cx="{f(x - 2)}" cy="{f(y + 13)}" rx="1.4" ry="2.8" fill="#ffffff" opacity=".75"/></g>')
    px = POSTS[1] - 14
    out.append(f'<g transform="translate({px - 46} 930) scale(1.12) translate({46 - px} -951)">{shovel(px)}</g>')
    return '\n    '.join(out)


def shovel(px):
    """A snow shovel left leaning against the post by the steps it cleared: a plastic blade with a
    raised rim and ribs, an aluminium wear strip riveted along its edge, snow still in it; a wooden
    shaft with a D-grip. About as tall as the rail and a third."""
    out = [shadow(px - 40, 948, 54, 6, .3)]
    out.append(stroke([(px - 46, 892), (px - 2, 782)], '#5b4638', 8))
    out.append(stroke([(px - 46, 892), (px - 2, 782)], '#a07d58', 5.5))
    out.append(stroke([(px - 42, 884), (px - 5, 792)], '#c9a679', 1.4, .6))
    for t in (.36, .62):
        x, y = px - 46 + 44 * t, 892 - 110 * t
        out.append(stroke([(x - 3, y - 1.2), (x + 3, y + 1.2)], '#7a5c42', 1, .5))
    out.append(inked(smooth([(px - 6, 790), (px - 2, 770), (px + 9, 768), (px + 7, 786), (px + 2, 782), (px + 3, 774), (px, 775),
                             (px - 1, 790)], k=.1), '#3f3a38', INK, 1, (.6, -.4)))
    out.append(stroke([(px - 6, 791), (px - 1, 792)], '#8b8781', 2.4))
    blade = [(px - 80, 894), (px - 46, 887), (px - 13, 897), (px - 8, 946), (px - 46, 951), (px - 88, 945)]
    out.append(inked(smooth(blade, k=.06), '#6582a0', INK, 1.5, (.9, -.6)))
    out.append(stroke([(px - 79, 897), (px - 46, 890.5), (px - 15, 900)], '#87a0b8', 2.2, .8))
    out.append(f'<path d="M{px - 16} 899L{px - 11} 945L{px - 22} 947L{px - 26} 900Z" fill="#2c2420" opacity=".12"/>')
    for x in (px - 66, px - 46, px - 27):
        out.append(stroke([(x, 900), (x + .5, 936)], '#7e98b2', 2.4, .85))
        out.append(stroke([(x + 1.6, 900), (x + 2.1, 936)], '#4f6984', .8, .5))
    out.append(inked(smooth([(px - 60, 896), (px - 32, 897), (px - 34, 906), (px - 58, 905)], k=.1), '#5a7590', INK, 1, (.6, -.4)))
    out.append(inked(smooth([(px - 86, 938), (px - 9, 941), (px - 9, 946), (px - 46, 950), (px - 86, 944)], k=.05), '#b9bec2', INK, 1, (.6, -.4)))
    out.append(stroke([(px - 84, 939.4), (px - 11, 942.4)], '#e4e6e7', .9, .8))
    for x in (px - 76, px - 56, px - 36, px - 16):
        out.append(f'<circle cx="{x}" cy="{f(941.5 + (x - px + 86) * .04)}" r="1.1" fill="#7e8487"/>')
    out.append(inked(smooth([(px - 84, 934), (px - 70, 925), (px - 52, 928), (px - 34, 920), (px - 18, 924), (px - 11, 932), (px - 13, 939),
                             (px - 48, 941), (px - 84, 939)], k=.16), 'url(#m-cap)', SNOW_INK, 1.1, (.7, -.5)))
    out.append(f'<path d="M{px - 80} 937Q{px - 48} 941 {px - 14} 936L{px - 14} 939Q{px - 48} 942 {px - 82} 939Z" fill="#c4d0db" opacity=".6"/>')
    out.append(inked(blob(px - 14, 950, 12, 4, .14, 9), 'url(#m-cap)', SNOW_INK, 1, (.7, -.5)))
    out.append(inked(blob(px - 96, 949, 6, 2.6, .2, 8), 'url(#m-cap)', SNOW_INK, .9, (.6, -.4)))
    return ''.join(out)


# ---------------------------------------------------------------- the eave over the top

CLUMP = {}


def eave():
    rng = random.Random(5000)
    # The porch roof's underside over us: its boards running out to the edge, a nail at each end.
    out = [f'<path d="{smooth([(-20, -10), (1620, -10), (1620, 30), (800, 34), (-20, 30)], k=.02)}" fill="url(#m-soffit)"/>']
    for x in range(-60, 1680, 27):
        x = x + rng.uniform(-1, 1)
        top_x = 800 + (x - 800) * 1.1
        out.append(stroke([(top_x, -10), (x, 31)], '#3a2f29', 1.1, .6))
        out.append(stroke([(top_x + 1.6, -10), (x + 1.5, 31)], '#7a6458', .7, .3))
        out.append(f'<circle cx="{f(x + 13)}" cy="27" r=".9" fill="#2e2621" opacity=".7"/>')
    # The fascia board along the edge, painted once, its paint gone a little dull.
    out.append(inked(smooth([(-20, 24), (800, 27), (1620, 24), (1620, 37), (800, 40), (-20, 37)], k=.02), '#ddd3c3', INK, 1.4))
    out.append(stroke([(-20, 26.5), (800, 29.5), (1620, 26.5)], '#2c2420', 2, .12))
    # The snow on the roof, hanging over the edge: its front lit, its curled underside in blue
    # shade, soft scallops along it.
    top = [(x, 19 + rng.uniform(-2, 2)) for x in range(-20, 1641, 22)]
    under = [(x + rng.uniform(-3, 3), 46 + rng.uniform(0, 7) + (6 if k % 3 == 1 else 0)) for k, (x, _) in enumerate(top)]
    out.append(inked(smooth(top + under[::-1], k=.14), 'url(#m-cap)', SNOW_INK, 1.5))
    curl = [(x, y - 7 - rng.uniform(0, 3)) for x, y in under]
    out.append(f'<path d="{smooth(curl + under[::-1], k=.14)}" fill="#c6d2dd" opacity=".55"/>')
    out.append(stroke([(x, y - 9) for x, y in under[::2]], '#ffffff', 1.4, .5))
    out.append(stroke([(x, y + 2.5) for x, y in top], '#ffffff', 2.2, .75))
    under = sorted(under)
    # Icicles, irregular; four in the middle drip (one near each of these x, long enough to).
    rng = random.Random(5100)
    hanging = icicles(rng)
    drippers = {}
    for k, target in enumerate((862, 918, 975, 1012)):
        near = [i for i, (x, ln, _) in enumerate(hanging) if ln >= 16 and abs(x - target) < 40]
        if not near:
            hanging.append((target, rng.uniform(22, 36), rng.uniform(9, 12)))
            near = [len(hanging) - 1]
        drippers[min(near, key=lambda i: abs(hanging[i][0] - target))] = k
    for i, (x, ln, w) in enumerate(hanging):
        svg, tip = icicle(x, line_y(under, x) - 2, ln, w, rng.uniform(-.07, .07), rng)
        out.append(svg)
        if i in drippers:
            out.append(drip(*tip, f'drip-eave-{drippers[i]}'))
    # The lump that slides off and drops onto the porch's edge (morning.css .clump).
    cx = 822
    cy = line_y(under, cx)
    lump = inked(smooth([(cx - 26, cy - 14), (cx + 24, cy - 15), (cx + 22, cy + 2), (cx + 12, cy + 11), (cx - 4, cy + 14), (cx - 20, cy + 6)], k=.17),
                 'url(#m-cap)', SNOW_INK, 1.5)
    land = (cx - 6, EDGE + 2)
    CLUMP.update(x=cx, y=cy + 4, land=land)
    mound = snow_layer([(land[0] - 20 + 5 * k, EDGE + 1) for k in range(9)], 8, True, .5)
    puffs = ''.join(f'<circle class="puff puff-{k}" cx="{f(land[0])}" cy="{f(land[1] - 8)}" r="{r}" fill="url(#m-puff)"/>'
                    for k, r in enumerate((18, 15, 14, 17)))
    return '\n    '.join(out), f'<g class="clump">{lump}</g>', f'<g class="landed">{mound}</g>{puffs}'


# ---------------------------------------------------------------- light

def light():
    out = ['<rect class="sunwash" width="1600" height="1000" fill="url(#m-sun)"/>']
    for k, (x, y) in enumerate(((600, 760), (700, 820), (880, 772), (980, 846), (560, 860), (930, 712))):
        out.append(f'<g class="glint glint-{k}"><circle cx="{x}" cy="{y}" r="8" fill="url(#m-glint)"/>'
                   f'<circle cx="{x}" cy="{y}" r="1.8" fill="#ffffff"/></g>')
    return '\n    '.join(out)


def page():
    """The picture as layers, one over another, each the whole scene's size: what stays still and
    takes long to draw (the fells and their forests; the snow, the trees and the porch) apart from
    what moves over it (the birds in the sky; the mist; the steam, the light, the falling snow and
    the drips), so that what moves never makes the phone draw the forests again."""
    eave_svg, clump_svg, landed_svg = eave()
    bench_svg, steam_svg = bench()
    near = '\n    '.join(svg for _, svg in sorted(field_trees() + markers(), key=lambda item: item[0]))
    layers = [
        ('sky', [DEFS, sky(), birds()]),
        ('land still', [tree_defs(), '<g filter="url(#m-hand)">', fells(), forest(), '</g>']),
        ('drift', [mist()]),
        ('near still', ['<g filter="url(#m-hand)">', field(), trail(), footprints(), near, deck(), railing(), bench_svg, '</g>']),
        ('air', [steam_svg, landed_svg, light(), clump_svg, eave_svg]),
    ]
    svgs = '\n  '.join(f'<svg class="{name}" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true">\n    '
                       + '\n    '.join(parts) + '\n  </svg>' for name, parts in layers)
    return f'''<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="#4c3e37">
  <title>クリスマスのしおり</title>
  <link rel="stylesheet" href="/css/morning.css">
</head>
<body>
  <!-- Generated by scripts/build_morning.py: edit that, then run it again. -->
  <div class="morning" role="img" aria-label="ポーチから見た、雪の山の朝">
  {svgs}
  </div>
</body>
</html>
'''


def main():
    html = page()
    OUT.write_bytes(html.encode('utf-8'))
    print(f'wrote {OUT.relative_to(ROOT)} ({len(html) // 1024} KiB)')
    print(f'eave lump: from ({CLUMP["x"]}, {CLUMP["y"]:.1f}) lands at {CLUMP["land"]}: '
          f'drop {CLUMP["land"][1] - CLUMP["y"]:.1f}, across {CLUMP["land"][0] - CLUMP["x"]}')


if __name__ == '__main__':
    main()
