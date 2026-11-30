"""Validate the assembled static site without a browser or third-party packages."""

import argparse
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit


VOID_TAGS = set('area base br col embed hr img input link meta param source track wbr'.split())


class Node:
    def __init__(self, tag='', attrs=(), source='', line=1):
        self.tag = tag
        self.attrs = dict(attrs)
        self.source = source
        self.line = line
        self.children = []

    def has_class(self, name):
        return name in self.attrs.get('class', '').split()

    def walk(self):
        for child in self.children:
            yield child
            yield from child.walk()

    def find(self, name):
        return next((n for n in self.walk() if n.has_class(name)), None)


class Parser(HTMLParser):
    def __init__(self, source, report):
        super().__init__(convert_charrefs=True)
        self.root = Node(source=source)
        self.stack = [self.root]
        self.report = report

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.root.source, self.getpos()[0])
        self.stack[-1].children.append(node)
        if tag not in VOID_TAGS:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID_TAGS:
            self.stack.pop()

    def handle_endtag(self, tag):
        if len(self.stack) == 1 or self.stack[-1].tag != tag:
            self.report(Node(source=self.root.source, line=self.getpos()[0]),
                        f'Unexpected closing tag </{tag}>')
            return
        self.stack.pop()

    def finish(self):
        for node in self.stack[1:]:
            self.report(node, f'Unclosed <{node.tag}>')
        return self.root


def check(public_dir):
    root = Path(public_dir).resolve()
    errors = []

    def report(node, message):
        errors.append(f'{node.source}:{node.line}: {message}')

    def read(relative):
        path = root / relative
        parser = Parser(str(relative), report)
        parser.feed(path.read_text(encoding='utf-8-sig'))
        return parser.finish()

    def local_path(node, value):
        url = urlsplit(value)
        if url.scheme or url.netloc or not url.path:
            return None
        path = (root / unquote(url.path).lstrip('/')).resolve()
        if root not in path.parents and path != root:
            report(node, f'Local path escapes public/: {value}')
        elif not path.is_file():
            report(node, f'Missing local file: {value}')
        return path

    page = read('index.html')
    panels = [n for n in page.walk() if 'data-content' in n.attrs]
    for panel in panels:
        relative = panel.attrs['data-content']
        path = local_path(panel, relative)
        if not path or not path.is_file() or root not in path.parents:
            continue
        fragment = read(path.relative_to(root))
        if any(n.tag in {'html', 'head', 'body'} for n in fragment.walk()):
            report(panel, 'Area content must be a fragment, not a full document')
        panel.children = fragment.children

    nodes = list(page.walk())
    ids = {}
    for node in nodes:
        value = node.attrs.get('id')
        if value:
            if value in ids:
                report(node, f'Duplicate ID: {value} (first: {ids[value].source}:{ids[value].line})')
            ids[value] = node
        if node.tag == 'img' and 'alt' not in node.attrs:
            report(node, 'Image is missing alt')
        for name in ('src', 'href'):
            if node.attrs.get(name):
                local_path(node, node.attrs[name])

    for node in nodes:
        for name in ('aria-labelledby', 'aria-describedby', 'aria-controls'):
            for target in node.attrs.get(name, '').split():
                if target not in ids:
                    report(node, f'{name} refers to missing ID: {target}')
        href = node.attrs.get('href', '')
        if href.startswith('#') and href[1:] not in ids:
            report(node, f'Link refers to missing ID: {href}')

    for panel in panels:
        stages = Counter(n.attrs['data-stage'] for n in panel.walk() if 'data-stage' in n.attrs)
        if stages and stages != Counter({'skate': 1, 'cafe': 1, 'lights': 1}):
            report(panel, 'Use exactly one skate, cafe and lights data-stage per populated area')
        if panel.find('cafe-section') and not stages:
            report(panel, 'Populated area is missing data-stage markers')

    for section in [n for n in nodes if n.has_class('cafe-section')]:
        for card in [n for n in section.children if n.tag == 'article' and n.has_class('cafe-card')]:
            expected = ('cafe-card-header', 'cafe-gallery', 'cafe-card-body')
            if len(card.children) != 3 or not all(n.has_class(c) for n, c in zip(card.children, expected)):
                report(card, 'Cafe requires header, gallery and body in this order')
                continue
            header, gallery, body = card.children
            heading = next((n for n in header.children if n.tag == 'h3'), None)
            if heading is None or card.attrs.get('aria-labelledby') != heading.attrs.get('id'):
                report(card, 'Cafe aria-labelledby must point to its own h3')
            for name in ('cafe-location',):
                if not header.find(name):
                    report(card, f'Cafe missing {name}')
            for name in ('cafe-photos', 'cafe-photo-source'):
                if not gallery.find(name):
                    report(card, f'Cafe missing {name}')
            for name in ('cafe-recommendation', 'cafe-facts', 'actions'):
                if not body.find(name):
                    report(card, f'Cafe missing {name}')
            photos = gallery.find('cafe-photos')
            if photos:
                if not photos.children:
                    report(photos, 'Cafe gallery has no photos')
                for figure in photos.children:
                    if (figure.tag != 'figure' or len(figure.children) != 1
                            or figure.children[0].tag != 'a'
                            or [n.tag for n in figure.children[0].children] != ['img']):
                        report(figure, 'Each cafe photo must use figure > a > img')

    for gallery in [n for n in nodes if n.has_class('skate-gallery')]:
        track = gallery.find('skate-track')
        thumbnails = gallery.find('gallery-thumbnails')
        if not track or not thumbnails or not gallery.find('skate-layout'):
            report(gallery, 'Skate gallery requires track, thumbnails and layout control')
            continue
        slides = [n for n in track.children if n.has_class('skate-slide')]
        buttons = [n for n in thumbnails.children if n.tag == 'button']
        if not slides or len(slides) != len(buttons):
            report(gallery, 'Slide and thumbnail counts must match and be non-zero')
        for slide, button in zip(slides, buttons):
            images = [n for n in slide.walk() if n.tag == 'img']
            thumbs = [n for n in button.walk() if n.tag == 'img']
            if not images or not thumbs or images[0].attrs.get('src') != thumbs[0].attrs.get('src'):
                report(button, 'Thumbnail must match its slide image')
            if button.attrs.get('aria-controls') != track.attrs.get('id'):
                report(button, 'Thumbnail must control its own track')

    for rating in [n for n in nodes if n.has_class('skate-rating')]:
        rows = [n for n in rating.walk() if n.has_class('skate-rating-row')]
        notes = [n for n in rating.walk() if 'data-rating-note' in n.attrs]
        keys = [n.attrs.get('data-rating') for n in rows]
        if not keys or None in keys or len(keys) != len(set(keys)):
            report(rating, 'Rating keys must be present and unique')
        if Counter(keys) != Counter(n.attrs['data-rating-note'] for n in notes):
            report(rating, 'Each rating needs exactly one matching explanation')
        for row in rows:
            if not re.fullmatch('[1-5]', row.attrs.get('data-score', '')):
                report(row, 'data-score must be an integer from 1 to 5')
            if [n.tag for n in row.children] != ['dt', 'dd']:
                report(row, 'Rating row requires dt and dd')
            elif row.children[1].children:
                report(row, 'Rating stars are generated from data-score; leave dd empty')

    for error in errors:
        print(error, file=sys.stderr)
    if errors:
        print(f'FAIL: {len(errors)} issue(s)', file=sys.stderr)
        return 1
    print(f'PASS: {len(panels)} areas; HTML, IDs, references, assets, cafe cards, galleries and ratings')
    return 0


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--public-dir', type=Path,
                        default=Path(__file__).resolve().parents[1] / 'public')
    args = parser.parse_args()
    try:
        sys.exit(check(args.public_dir))
    except (OSError, UnicodeError) as error:
        print(f'FAIL: {error}', file=sys.stderr)
        sys.exit(1)
