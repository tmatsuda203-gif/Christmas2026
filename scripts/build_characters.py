"""Draw the six characters, each thinking and happy, as a picture book would (48 x 48 each).

How they are drawn: every shape a little uneven (a fixed seed per character, so they come out the
same each time), filled flat in the colors they had, gone over in brown ink a little off the fill,
the ink heavier along the shadow side (lower right), a soft shade inside that side and a small
highlight opposite, the two eyes, cheeks and antlers never quite a pair, and the head tilted a
little (towards the question when thinking, the other way when happy). The question mark is drawn
by hand, not set in a font.

    py -3 scripts/build_characters.py            # writes public/media/characters/*-{thinking,happy}.svg
    py -3 scripts/build_check_faces.py           # then packs each pair into <name>.svg
"""

import math
import random
import sys
from pathlib import Path

INK = '#56443a'
DARK = '#3a2a28'
CHEEK = '#f29c9c'
MOUTH = '#a3303b'
TONGUE = '#e2737c'


def f(n):
    text = f'{n:.2f}'.rstrip('0').rstrip('.')
    return '0' if text in ('', '-0') else text


def smooth(points, closed=True):
    n = len(points)

    def at(i):
        return points[i % n] if closed else points[max(0, min(n - 1, i))]

    d = f'M{f(points[0][0])} {f(points[0][1])}'
    for i in range(n if closed else n - 1):
        p0, p1, p2, p3 = at(i - 1), at(i), at(i + 1), at(i + 2)
        d += (f'C{f(p1[0] + (p2[0] - p0[0]) / 6)} {f(p1[1] + (p2[1] - p0[1]) / 6)} '
              f'{f(p2[0] - (p3[0] - p1[0]) / 6)} {f(p2[1] - (p3[1] - p1[1]) / 6)} {f(p2[0])} {f(p2[1])}')
    return d + ('Z' if closed else '')


class Pen:
    """One character's drawing: its own seed, its shapes in order."""

    def __init__(self, name, state):
        self.name = name
        self.rnd = random.Random(name)
        self.id = f'{name}-{state}'
        self.parts = []
        self.clips = 0

    def j(self, amount):
        return (self.rnd.random() - .5) * 2 * amount

    def blob(self, cx, cy, rx, ry=None, n=11, wobble=.035, turn=0):
        ry = rx if ry is None else ry
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        points = []
        for i in range(n):
            t = i / n * math.tau
            k = 1 + self.j(wobble)
            x, y = math.cos(t) * rx * k, math.sin(t) * ry * k
            points.append((cx + x * c - y * s, cy + x * s + y * c))
        return points

    def shaky(self, points, amount=.25):
        return [(x + self.j(amount), y + self.j(amount)) for x, y in points]

    def add(self, markup):
        self.parts.append(markup)

    def shape(self, points, fill, w=1, heavy=True, shade=None, light=None, opacity=None):
        """A filled shape, its ink a little off it, heavier along its lower right; a shade inside
        that side and a highlight opposite (both kept inside the shape)."""
        d = smooth(points)
        extra = f' opacity="{opacity}"' if opacity else ''
        self.add(f'<path d="{d}" fill="{fill}"{extra}/>')
        if shade or light:
            self.clips += 1
            clip = f'{self.id}-{self.clips}'
            xs = [x for x, _ in points]
            ys = [y for _, y in points]
            cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
            rx, ry = (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2
            inner = ''
            if shade:
                inner += f'<path d="{smooth(self.blob(cx + rx * .62, cy + ry * .62, rx * 1.02, ry * 1.02, 9, .05))}" fill="{shade}" opacity=".5"/>'
            if light:
                inner += f'<path d="{smooth(self.blob(cx - rx * .42, cy - ry * .5, rx * .3, ry * .2, 7, .12, -30))}" fill="{light}" opacity=".6"/>'
            self.add(f'<clipPath id="{clip}"><path d="{d}"/></clipPath><g clip-path="url(#{clip})">{inner}</g>')
        self.add(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{f(w * .82)}" stroke-linejoin="round" '
                 f'transform="translate(.35 -.25)"/>')
        if heavy:
            n = len(points)
            side = [points[i % n] for i in range(round(n * .02), round(n * .4) + 1)]
            self.add(f'<path d="{smooth(side, False)}" fill="none" stroke="{INK}" stroke-width="{f(w * 1.35)}" '
                     f'stroke-linecap="round" transform="translate(.35 -.25)"/>')

    def line(self, points, color, w, opacity=None):
        extra = f' opacity="{opacity}"' if opacity else ''
        self.add(f'<path d="{smooth(points, False)}" fill="none" stroke="{color}" stroke-width="{f(w)}" '
                 f'stroke-linecap="round" stroke-linejoin="round"{extra}/>')

    def tilt(self, deg, cx=24, cy=28):
        self.add(f'<g transform="rotate({f(deg)} {cx} {cy})">')
        return lambda: self.add('</g>')

    def svg(self):
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">\n'
                + '\n'.join('  ' + part for part in self.parts) + '\n</svg>\n')


def face(pen, state, cx, eyes, mouth, cheeks, apart=4.4, cheek_apart=8.4, dark=DARK, small=1, blush='.6'):
    """Eyes, cheeks and mouth: happy shuts the eyes in arches and opens the mouth; thinking looks
    up with round eyes, one brow raised, the mouth pulled to one side. Its own seed, so the rest of
    the character is drawn the same in both."""
    main = pen.rnd
    pen.rnd = random.Random(f'{pen.name}-face')
    for side in (-1, 1):
        pen.add(f'<path d="{smooth(pen.blob(cx + side * cheek_apart + pen.j(.18), cheeks + pen.j(.2), 2.2, 1.55, 8, .1))}" fill="{CHEEK}" opacity="{blush}"/>')
    spots = [(cx + side * apart + pen.j(.2), eyes + pen.j(.25) + (.25 if side > 0 else 0)) for side in (-1, 1)]
    pen.rnd = random.Random(f'{pen.name}-{state}')
    for side, (x, y) in zip((-1, 1), spots):
        if state == 'happy':
            w = 2.05 + pen.j(.15)
            pen.line([(x - w, y + .55), (x - w * .45, y - 1.2), (x + w * .5, y - 1.25), (x + w, y + .45)], dark, 1.5)
        else:
            pen.add(f'<path d="{smooth(pen.blob(x, y, 1.25 + pen.j(.08), 1.5 + pen.j(.08), 7, .07))}" fill="{dark}"/>')
            if dark == DARK:
                pen.add(f'<circle cx="{f(x - .45)}" cy="{f(y - .55)}" r=".42" fill="#fff"/>')
            if side > 0:
                pen.line([(x - 1.8, y - 3), (x - .2, y - 4.3), (x + 1.9, y - 3.7)], dark, 1.1)
            else:
                pen.line([(x - 1.7, y - 2.7), (x + .1, y - 2.9), (x + 1.6, y - 2.6)], dark, 1.1)
    if state == 'happy':
        s = small
        d = (f'M{f(cx - 3 * s)} {f(mouth)}Q{f(cx)} {f(mouth + .9 * s)} {f(cx + 3.1 * s)} {f(mouth - .25 * s)}'
             f'Q{f(cx + 2.3 * s)} {f(mouth + 3.9 * s)} {f(cx + .1)} {f(mouth + 3.6 * s)}'
             f'Q{f(cx - 2.5 * s)} {f(mouth + 3.3 * s)} {f(cx - 3 * s)} {f(mouth)}Z')
        pen.add(f'<path d="{d}" fill="{MOUTH}"/>')
        pen.add(f'<path d="{smooth(pen.blob(cx + .45 * s, mouth + 2.5 * s, 1.3 * s, .75 * s, 7, .08))}" fill="{TONGUE}"/>')
        pen.add(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width=".8" stroke-linejoin="round" transform="translate(.3 -.2)"/>')
    else:
        pen.line([(cx - 1.2, mouth + 1.1), (cx + .2, mouth + .4), (cx + 1.4, mouth + 1.1), (cx + 2.8, mouth + .5)], dark, 1.25)
    pen.rnd = main


def question(pen, x=40.6, y=25):
    pen.line([(x - 1.9, y + 1.4), (x - 1.4, y - .6), (x + .4, y - 1.2), (x + 2, y + .1), (x + 1.6, y + 2.2), (x + .3, y + 3.4), (x + .2, y + 5.2)],
             '#8a6b5a', 1.55)
    pen.add(f'<path d="{smooth(pen.blob(x + .25, y + 7.6, .95, .9, 6, .1))}" fill="#8a6b5a"/>')


def holly(pen, x, y, turn=0):
    for deg, length in ((turn - 30, 4.6), (turn + 35, 4.2)):
        a = math.radians(deg)
        tip = (x + math.cos(a) * length, y + math.sin(a) * length)
        n = (-math.sin(a) * 1.5, math.cos(a) * 1.5)
        mid = ((x + tip[0]) / 2, (y + tip[1]) / 2)
        pen.shape([(x, y), (mid[0] + n[0], mid[1] + n[1]), tip, (mid[0] - n[0], mid[1] - n[1])], '#2f8a5a', w=.6, heavy=False)
    for dx, dy in ((-.6, .4), (.9, .9)):
        pen.shape(pen.blob(x + dx, y + dy, 1.15, 1.1, 7, .08), '#d6404a', w=.55, heavy=False)


def snowman(pen, state):
    done = pen.tilt(-5 if state == 'thinking' else 3)
    head = pen.blob(24, 27, 13, 12.6, 12, .03)
    pen.shape(head, '#fdfdfb', shade='#d8e4ef', light='#ffffff')
    face(pen, state, 24, 24.6, 31.8, 29.4, cheek_apart=8.4)
    pen.shape(pen.shaky([(24, 27.5), (28.4, 27.9), (32.6, 29.3), (28.3, 30.3), (24, 30.6)], .12), '#f08a2c', w=.8, heavy=False)
    pen.line([(27, 28.3), (27.3, 29.3)], '#c96a1e', .6)
    pen.line([(29.4, 28.8), (29.6, 29.7)], '#c96a1e', .6)
    pen.shape(pen.shaky([(11, 35.4), (17, 38.6), (24, 40), (31, 38.4), (37, 35), (37.4, 39.8), (31, 43.6), (24, 45), (17, 43.8), (10.8, 40.2)], .2),
              '#2f7a5a', shade='#1f5a40')
    pen.line([(17.5, 39), (17.2, 43.4)], '#5aa37f', .9)
    pen.line([(22.5, 40.2), (22.4, 44.6)], '#5aa37f', .9)
    pen.shape(pen.shaky([(29.4, 40.2), (33.4, 47.2), (37, 45.6), (33.6, 39.2)], .15), '#276a4d', w=.9)
    pen.line([(33.6, 47), (33.2, 48)], '#276a4d', .8)
    pen.line([(35.6, 46.2), (35.8, 47.4)], '#276a4d', .8)
    hat = pen.tilt(-9, 24, 12)
    pen.shape(pen.shaky([(16.6, 3.4), (24, 2.8), (31.4, 3), (31.9, 8), (32, 13), (24, 13.3), (16.1, 13.4), (16.3, 8)], .2), '#2b2b33', light='#5a5a6a')
    pen.shape(pen.shaky([(16.2, 10.1), (24, 9.8), (31.9, 9.9), (32, 12.9), (24, 13.1), (16.1, 13.2)], .12), '#c8323c', w=.8, heavy=False)
    pen.shape(pen.shaky([(11.6, 13.4), (24, 12.7), (36.4, 12.9), (36.6, 15.5), (24, 15.6), (11.5, 16.1)], .15), '#2b2b33', w=.9)
    holly(pen, 29, 11.2, -20)
    hat()
    done()
    if state == 'thinking':
        question(pen)


def reindeer(pen, state):
    done = pen.tilt(-5 if state == 'thinking' else 3)
    for beam, tines, w in (
        ([(18.2, 17.6), (15.2, 12.2), (12.4, 7.6), (11.4, 4.2)], [[(14.6, 11.2), (10.2, 10.4), (8.2, 11.8)], [(13, 8.6), (15.6, 5)]], 2.3),
        ([(29.8, 17.6), (33, 12.4), (36.4, 8.8), (38, 5.6)], [[(33.2, 12.2), (38.4, 13)], [(35.6, 9.6), (34, 5.6), (34.4, 3.8)]], 2.2)):
        pen.line(pen.shaky(beam, .15), '#6b4528', w)
        for tine in tines:
            pen.line(pen.shaky(tine, .15), '#6b4528', w * .8)
    for x, y, turn in ((12.3, 22.1, -28), (35.7, 21.7, 22)):
        pen.shape(pen.blob(x, y, 4.4, 2.3, 9, .05, turn), '#94603d', w=.9, heavy=False)
        pen.add(f'<path d="{smooth(pen.blob(x + (.6 if x < 24 else -.6), y + .2, 2.4, 1.05, 7, .08, turn))}" fill="#c99273"/>')
    pen.shape(pen.blob(24, 28, 11, 12, 12, .035), '#a9714b', shade='#875536', light='#c99273')
    pen.shape(pen.shaky([(21.2, 17.6), (22.3, 14.8), (23.6, 16.6), (24.7, 14.2), (25.9, 16.7), (27.1, 15.2), (27.3, 17.8), (24.2, 18.6)], .1), '#a9714b', w=.8, heavy=False)
    pen.shape(pen.blob(24, 34.4, 6.9, 5, 10, .05), '#e4c19e', heavy=False, w=.85)
    face(pen, state, 24, 25.6, 35.6, 29.2, apart=4.4, small=.82)
    pen.shape(pen.blob(24, 31.2, 2.95, 2.6, 9, .06), '#e23b3b', w=.85, heavy=False)
    pen.add(f'<path d="{smooth(pen.blob(23, 30.3, .85, .6, 6, .1, -20))}" fill="#ffd0c8"/>')
    done()
    if state == 'thinking':
        question(pen, 41.2, 26)


def elf(pen, state):
    done = pen.tilt(-5 if state == 'thinking' else 3)
    pen.shape(pen.shaky([(14.6, 25), (8.5, 20.8), (5, 19), (8.4, 24.6), (14.6, 31)], .15), '#f2c4ab', w=.9, heavy=False)
    pen.shape(pen.shaky([(33.4, 25), (39.8, 21.2), (43.2, 19.8), (39.6, 25.6), (33.4, 31)], .15), '#f2c4ab', w=.9, heavy=False)
    pen.shape(pen.blob(24, 28.4, 11, 10.8, 12, .035), '#f9d3bd', shade='#eab49a', light='#fff1e6')
    for x0 in (15.6, 30.6):
        for dx, dy in ((0, 0), (1.6, .5), (.7, 1.6)):
            pen.add(f'<circle cx="{f(x0 + dx + pen.j(.2))}" cy="{f(31 + dy + pen.j(.2))}" r=".38" fill="#cf8a6c" opacity=".7"/>')
    face(pen, state, 24, 28.6, 32.4, 31.4, apart=4.3)
    pen.shape(pen.shaky([(12.3, 21.4), (15.5, 14), (19.6, 8.6), (25, 4.4), (30.6, 3.2), (35, 4.6), (37.8, 8.6), (34.2, 7.8), (31.2, 8.4), (33.4, 13.6), (35.6, 21.2)], .15),
              '#2f8a5a', shade='#1f6a43', light='#5fb486')
    pen.shape(pen.blob(37.6, 9.4, 2.8, 2.7, 9, .12), '#e6b93c', w=.8, heavy=False)
    pen.shape(pen.shaky([(10.8, 18.8), (24, 18.2), (37.2, 18.4), (37.4, 23.2), (24, 23.6), (10.6, 23.6)], .15), '#c8323c', shade='#a3242d')
    for x in (15, 20.5, 26, 31.5):
        pen.add(f'<circle cx="{f(x + pen.j(.3))}" cy="{f(20.9 + pen.j(.3))}" r=".7" fill="#f6e3c0" opacity=".85"/>')
    done()
    if state == 'thinking':
        question(pen)


def gingerbread(pen, state):
    icing = '#fff8ef'
    done = pen.tilt(-5 if state == 'thinking' else 3, 24, 30)
    pen.shape(pen.blob(9.6, 32.2, 6, 3.4, 9, .05, -20), '#c47a3e', w=.9, heavy=False)
    pen.shape(pen.blob(38.4, 31.6, 6, 3.3, 9, .05, 17), '#c47a3e', w=.9)
    pen.shape(pen.shaky([(15, 29.6), (24, 27.6), (33, 29.6), (34.6, 38), (35, 44), (31.5, 47.2), (16.6, 47.2), (13, 44), (13.4, 38)], .15),
              '#c47a3e', shade='#a35f2c')
    pen.shape(pen.blob(24, 19, 11, 10.8, 12, .035), '#c47a3e', shade='#a35f2c', light='#dc9a5e')
    arc = [(24 + math.cos(math.radians(a)) * (8.3 + (.7 if i % 2 else -.4)), 19 + math.sin(math.radians(a)) * (8.3 + (.7 if i % 2 else -.4)))
           for i, a in enumerate(range(205, 340, 12))]
    pen.line(pen.shaky(arc, .1), icing, 1.15)
    for x, d in ((6, 1), (36.4, -1)):
        pen.line(pen.shaky([(x, 31.6), (x + 1.4, 30.3), (x + 2.8, 31.8), (x + 4.2, 30.4), (x + 5.6, 31.6)], .1), icing, 1.05)
    pen.line(pen.shaky([(16, 45), (19, 44.2), (22, 45.2)], .1), icing, .9)
    pen.line(pen.shaky([(26, 45.1), (29, 44.3), (32, 45)], .1), icing, .9)
    pen.shape(pen.blob(24, 35.2, 1.85, 1.8, 7, .08), '#d6404a', w=.7, heavy=False)
    pen.shape(pen.blob(24.3, 40.6, 1.8, 1.85, 7, .08), '#3f9a62', w=.7, heavy=False)
    face(pen, state, 24, 18.6, 22.4, 22.2, apart=4.2, cheek_apart=8, dark=icing)
    done()
    if state == 'thinking':
        question(pen, 41, 14)


def polarbear(pen, state):
    done = pen.tilt(-5 if state == 'thinking' else 3)
    for x, y, r in ((14, 15.2, 5), (34.2, 15, 4.8)):
        pen.shape(pen.blob(x, y, r, r * .96, 9, .05), '#fbfbf8', w=.9, heavy=False)
        pen.add(f'<path d="{smooth(pen.blob(x + pen.j(.2), y + .3, r * .5, r * .48, 7, .08))}" fill="#f3c4c4"/>')
    pen.shape(pen.blob(24, 27, 13, 12.6, 12, .03), '#fbfbf8', shade='#dfe6ee', light='#ffffff')
    pen.shape(pen.blob(24, 32.2, 6.3, 4.7, 10, .05), '#f1ede6', w=.8, heavy=False)
    face(pen, state, 24, 25.6, 33.6, 29.4, apart=4.3, cheek_apart=9)
    pen.shape(pen.blob(24, 30, 2.5, 1.8, 8, .06), DARK, w=.6, heavy=False)
    pen.add(f'<path d="{smooth(pen.blob(23.3, 29.5, .7, .45, 6, .1, -15))}" fill="#fff" opacity=".7"/>')
    holly(pen, 35.4, 10.2, -40)
    done()
    if state == 'thinking':
        question(pen, 41.4, 26)


def tree(pen, state):
    done = pen.tilt(-4 if state == 'thinking' else 2.5, 24, 44)
    pen.shape(pen.shaky([(21, 42.5), (27, 42.4), (27.4, 47.4), (20.6, 47.6)], .12), '#8a5a3a', w=.9)

    def tier(top, bottom, half, top_half, color, apex=False):
        left = [(24 - top_half, top)] if not apex else [(24, top)]
        right = [(24 + top_half, top)] if not apex else []
        scallops = []
        count = 4 if half > 14 else 3
        for i in range(count + 1):
            x = 24 + half - 2 * half * i / count
            scallops.append((x, bottom + pen.j(.3)))
            if i < count:
                scallops.append((x - half / count, bottom + 1.4 + pen.j(.3)))
        points = right + [(24 + half * .55, (top + bottom) / 2 + pen.j(.3))] + scallops + [(24 - half * .55, (top + bottom) / 2 + pen.j(.3))] + left
        pen.shape(pen.shaky(points, .12), color, shade='#2b7a50')

    tier(25.5, 43.4, 18, 7, '#3c9a68')
    tier(15.5, 32.6, 13, 4, '#45a572')
    tier(5.6, 22.6, 9, 0, '#3c9a68', apex=True)
    pen.line(pen.shaky([(14, 29.6), (19, 30.8), (24, 30.4), (29, 29.2), (34, 28.6)], .15), '#f6e3c0', .9, '.85')
    for x, y, color in ((9.8, 42.4, '#d6404a'), (38.2, 42.2, '#f2c443'), (18.6, 26, '#f2c443'), (30.6, 25, '#d6404a'), (23.4, 17.2, '#d6404a')):
        pen.shape(pen.blob(x, y, 1.75, 1.7, 7, .08), color, w=.7, heavy=False)
        pen.add(f'<circle cx="{f(x - .55)}" cy="{f(y - .6)}" r=".45" fill="#fff" opacity=".7"/>')
    star = []
    for i in range(10):
        r = 4 if i % 2 == 0 else 1.75
        a = math.radians(-90 + 4 + i * 36)
        star.append((24 + math.cos(a) * r * (1 + pen.j(.06)), 4.6 + math.sin(a) * r * (1 + pen.j(.06))))
    d = 'M' + 'L'.join(f'{f(x)} {f(y)}' for x, y in star) + 'Z'
    pen.add(f'<path d="{d}" fill="#f2c443" stroke="#f2c443" stroke-width=".6" stroke-linejoin="round"/>')
    pen.add(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width=".8" stroke-linejoin="round" transform="translate(.35 -.25)"/>')
    face(pen, state, 24, 35.4, 38.2, 38.4, apart=4, cheek_apart=7.6, blush='.85')
    done()
    if state == 'thinking':
        question(pen, 41.2, 18)


CHARACTERS = {'snowman': snowman, 'reindeer': reindeer, 'elf': elf, 'gingerbread': gingerbread, 'polarbear': polarbear, 'tree': tree}

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / 'public' / 'media' / 'characters'
    out.mkdir(parents=True, exist_ok=True)
    for name, draw in CHARACTERS.items():
        for state in ('thinking', 'happy'):
            pen = Pen(name, state)
            draw(pen, state)
            (out / f'{name}-{state}.svg').write_text(pen.svg(), encoding='utf-8')
