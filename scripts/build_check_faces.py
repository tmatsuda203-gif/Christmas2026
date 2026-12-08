"""Pack each pair of checklist expressions into one SVG (no site build required)."""

from pathlib import Path


CHARACTERS = Path(__file__).resolve().parents[1] / 'public' / 'media' / 'characters'


def sprite(name):
    drawings = []
    for state in ('thinking', 'happy'):
        source = (CHARACTERS / f'{name}-{state}.svg').read_text(encoding='utf-8')
        drawing = source.split('\n', 1)[1].rsplit('</svg>', 1)[0].rstrip()
        drawings.append('\n'.join('  ' + line for line in drawing.splitlines()))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 48">\n'
            '  <svg width="48" height="48" viewBox="0 0 48 48">\n'
            + drawings[0] + '\n  </svg>\n'
            '  <svg x="48" width="48" height="48" viewBox="0 0 48 48">\n'
            + drawings[1] + '\n  </svg>\n</svg>\n')


if __name__ == '__main__':
    for source in sorted(CHARACTERS.glob('*-thinking.svg')):
        name = source.stem.removesuffix('-thinking')
        (CHARACTERS / f'{name}.svg').write_text(sprite(name), encoding='utf-8')
