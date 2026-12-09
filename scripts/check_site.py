"""Validate the assembled static site without a browser or third-party packages."""

import argparse
import json
from datetime import date
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit

import site_config


# Mirrors SCHEDULE_MAX_LABEL in public/js/shared/schedule-rules.js.
SCHEDULE_MAX_LABEL = 12
VOID_TAGS = set('area base br col embed hr img input link meta param source track wbr'.split())


class Node:
    def __init__(self, tag='', attrs=(), source='', line=1):
        self.tag = tag
        self.attrs = dict(attrs)
        self.source = source
        self.line = line
        self.children = []
        self.has_text = False
        self.text = ''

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

    def handle_data(self, data):
        self.stack[-1].text += data
        if data.strip():
            self.stack[-1].has_text = True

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


def matches(node, tag, class_name=None):
    return node.tag == tag and (class_name is None or node.has_class(class_name))


def expect_children(node, expected, report, message):
    valid = len(node.children) == len(expected) and all(
        matches(child, *spec) for child, spec in zip(node.children, expected))
    if not valid:
        report(node, message)
    return valid


def check_plan_overview_sources(panel, report, schedule_areas):
    # The shared overview is generated from these existing sources in every planned area.
    sections = ('meeting', 'skate-gallery', 'cafe-section', 'dinner-header')
    stops = [panel.find(name) for name in sections]
    lights = [n for n in panel.walk() if n.attrs.get('data-stage') == 'lights']
    stops += lights
    stops += [n for n in panel.walk() if matches(n, 'header', 'stop-header')]
    optional_nodes = {child for n in panel.walk() if matches(n, 'details', 'extra') for child in n.walk()}
    # Other timed headings are transfers, whose heading text becomes the editable stop name.
    named_nodes = {child for n in [*map(panel.find, sections), *lights] if n for child in n.walk()}
    if panel.find('dinner-header') and panel.attrs.get('id') not in schedule_areas:
        report(panel, 'Add the area ID to CHECKLIST_AREAS so its day schedule can be edited and shared')
    for stop in filter(None, stops):
        if stop in optional_nodes:
            continue
        heading = next((n for n in stop.walk() if n.tag == 'h2'), None)
        if heading is None or not heading.attrs.get('id'):
            report(stop, 'Plan overview requires an existing h2 ID for every timed stop')
            continue
        parent = next(n for n in (stop, *stop.walk()) if heading in n.children)
        time = next((n for n in parent.walk() if n.tag == 'time'), None)
        if time is None or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00', time.attrs.get('datetime', '')) or not time.has_text:
            report(heading, 'Plan overview requires a time with datetime beside its heading')
        if heading not in named_nodes and len(heading.text.strip()) > SCHEDULE_MAX_LABEL:
            report(heading, f'Transfer headings become schedule names; keep them to {SCHEDULE_MAX_LABEL} characters')
    for card in (n for n in panel.walk() if matches(n, 'article', 'restaurant')):
        meta = card.find('restaurant-meta')
        if (not card.attrs.get('id') or not any(n.tag == 'h4' and n.has_text for n in card.walk())
                or meta is None or not meta.children or meta.children[0].tag != 'span'
                or not meta.children[0].has_text):
            report(card, 'Dinner comparison requires a store ID, name and cuisine/location')
        status = card.find('xmas-status')
        if status is None or not status.has_text:
            report(card, 'Dinner comparison requires the existing course/booking status')


def check_area_structure(panel, report, schedule_areas):
    check_plan_overview_sources(panel, report, schedule_areas)
    text_phase = panel.attrs.get('data-content-phase') == 'text'
    scenes = (('div', 'scene-day'), ('div', 'scene-sunset'), ('div', 'scene-night'))
    if not expect_children(panel, scenes, report, 'Area requires day, sunset and night scenes in this order'):
        return
    inners = []
    for scene in panel.children:
        if not scene.has_class('scene'):
            report(scene, 'Area scene requires the shared scene class')
        if not expect_children(scene, (('div', 'scene-inner'),), report,
                               'Each scene requires exactly one scene-inner wrapper'):
            return
        inners.append(scene.children[0])
    day, sunset, night = inners
    maps = [n for n in day.walk() if matches(n, 'section', 'walk-map')]
    if not (text_phase and not maps) and (len(maps) != 1 or len(day.children) < 3 or day.children[1] is not maps[0]):
        report(day, 'Day scene requires one independent walk-map between meeting and skate')
    for route in maps:
        if expect_children(route, (('details', 'walk-map-disclosure'),), report,
                           'Walking map requires one shared disclosure'):
            disclosure = route.children[0]
            if 'open' in disclosure.attrs:
                report(disclosure, 'Walking map must be collapsed by default')
            if not disclosure.children or disclosure.children[0].tag != 'summary':
                report(disclosure, 'Walking map disclosure requires summary first')
    day_stops = [n for n in day.children if not matches(n, 'section', 'walk-map')]
    if len(day_stops) < 2 or any(not matches(n, 'article', 'day-stop') or not n.has_class('stop')
                               for n in day_stops):
        report(day, 'Day scene requires meeting and skate articles, followed by optional transfer articles')
    else:
        meeting, skate, *transfers = day_stops
        if expect_children(meeting, (('section', 'meeting'), ('nav', 'actions')), report,
                           'Meeting requires photo section then actions'):
            if not meeting.children[0].has_class('photo'):
                report(meeting, 'Meeting section requires the shared photo class')
        if expect_children(skate, (('section', 'skate-gallery'),), report,
                           'Skate stop requires a skate-gallery section'):
            gallery = skate.children[0]
            required = [n for n in gallery.children if not n.has_class('stop-note')]
            expected = (('section', 'skate-rating'), ('details', 'skate-layout'),
                        ('div', 'gallery-stage'), ('div', 'gallery-thumbnails'), ('nav', 'actions'))
            if text_phase and not gallery.find('skate-track'):
                expected = (('section', 'skate-rating'), ('header', 'stop-header'), ('nav', 'actions'))
            if len(required) != len(expected) or any(not matches(n, *s) for n, s in zip(required, expected)):
                report(gallery, 'Skate requires rating, layout, stage, thumbnails and actions in this order')
        for transfer in transfers:
            expect_children(transfer, (('header', 'stop-header'), ('p', 'stop-note'), ('nav', 'actions')),
                            report, 'Transfer requires stop-header, stop-note and actions')
    if expect_children(sunset, (('section', 'cafe-section'), ('article', 'night-stop')), report,
                       'Sunset scene requires cafe section then lights article'):
        lights = sunset.children[1]
        if not lights.has_class('stop') or lights.attrs.get('data-stage') != 'lights':
            report(lights, 'Lights article requires stop class and lights data-stage')
        if not lights.find('light-gallery'):
            report(lights, 'Lights article requires shared light-gallery events')
    required = [n for n in night.children if not matches(n, 'details', 'extra')]
    if len(required) != 2 or not matches(required[0], 'section', 'dinner-stop') or required[1].tag != 'footer':
        report(night, 'Night scene requires dinner section then credits footer, with optional extra details')
    elif night.children[0] is not required[0] or night.children[-1] is not required[-1]:
        report(night, 'Optional extra details must be between dinner and footer')
    else:
        dinner, footer = required
        if not dinner.has_class('stop') or not dinner.has_class('night-stop'):
            report(dinner, 'Dinner section requires stop and night-stop classes')
        if (len(dinner.children) < 2 or not matches(dinner.children[0], 'header', 'dinner-header')
                or any(not (matches(n, 'div', 'restaurants') or matches(n, 'section', 'restaurant-group'))
                       for n in dinner.children[1:])):
            report(dinner, 'Dinner requires dinner-header then restaurants or restaurant groups')
        if 'data-publication' not in footer.attrs:
            report(footer, 'Footer requires shared publication notice')
        expect_children(footer, (('ul', 'credits-sources'),), report, 'Footer contains only the area source list')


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

    def local_path(node, value, base=None):
        url = urlsplit(value)
        if url.scheme or url.netloc or not url.path:
            return None
        base = root if url.path.startswith('/') else (base or root)
        path = (base / unquote(url.path).lstrip('/')).resolve()
        if root not in path.parents and path != root:
            report(node, f'Local path escapes public/: {value}')
        elif not path.is_file():
            report(node, f'Missing local file: {value}')
        return path

    page = read('index.html')
    viewers = [n for n in page.walk() if n.has_class('store-photo-viewer')]
    if len(viewers) != 1 or viewers[0].tag != 'dialog' or not viewers[0].attrs.get('aria-label'):
        report(page, 'Use one labelled native dialog for the shared store photo viewer')
    else:
        viewer = viewers[0]
        for name in ('store-photo-title', 'store-photo-stage', 'store-photo-status', 'store-photo-position'):
            if not viewer.find(name):
                report(viewer, f'Store photo viewer missing {name}')
        for attr in ('data-photo-close', 'data-photo-previous', 'data-photo-next', 'data-photo-more'):
            controls = [n for n in viewer.walk() if attr in n.attrs]
            if len(controls) != 1:
                report(viewer, f'Store photo viewer requires one {attr} control')
        if not any(n.attrs.get('role') == 'status' for n in viewer.walk()):
            report(viewer, 'Store photo viewer requires a loading and error status')
        if any(viewer.find(name) for name in ('store-photo-caption', 'store-photo-source', 'store-photo-credits')):
            report(viewer, 'Keep photo comments and credits outside the store photo viewer')
    # Native modules have transitive references that are not visible in HTML src attributes.
    scripts = [n for n in page.walk() if n.tag == 'script' and 'src' in n.attrs]
    if len(scripts) != 1 or scripts[0].attrs.get('type') != 'module' or scripts[0].attrs['src'] != 'js/app.js':
        report(page, 'Use js/app.js as the single module entry point')
    for module in root.rglob('*.js'):
        source = module.read_text(encoding='utf-8')
        for match in re.finditer(r"^import\s+\{([^}]+)\}\s+from\s+['\"]([^'\"]+)['\"]", source, re.M):
            bindings, specifier = match.groups()
            node = Node(source=str(module.relative_to(root)), line=source.count('\n', 0, match.start()) + 1)
            dependency = (module.parent / specifier).resolve()
            if not specifier.startswith('.') or root not in dependency.parents:
                report(node, f'Module import escapes public/: {specifier}')
                continue
            if not dependency.is_file():
                report(node, f'Missing local module: {specifier}')
                continue
            exports = set(re.findall(r'^export\s+(?:async\s+)?(?:function|const|class)\s+(\w+)',
                                     dependency.read_text(encoding='utf-8'), re.M))
            for binding in bindings.split(','):
                name = binding.strip().split(' as ')[0]
                if name and name not in exports:
                    report(node, f'Missing module export: {name} from {specifier}')
    # CSS URLs resolve against the stylesheet, unlike injected area fragments.
    for stylesheet in root.rglob('*.css'):
        source = stylesheet.read_text(encoding='utf-8')
        for match in re.finditer(r'''url\(\s*(['"]?)(.*?)\1\s*\)''', source):
            node = Node(source=str(stylesheet.relative_to(root)), line=source.count('\n', 0, match.start()) + 1)
            local_path(node, match[2].strip(), stylesheet.parent)
    updated = [n for n in page.walk() if 'data-site-updated' in n.attrs]
    site_updated = None
    try:
        if len(updated) != 1:
            raise ValueError()
        site_updated = date.fromisoformat(updated[0].attrs.get('datetime', ''))
    except ValueError:
        report(page, 'Use one valid data-site-updated date as the publication date source')
    # Each update entry starts with its own date, newest first, never after the site update date.
    previous = None
    for item in [n for list_ in page.walk() if list_.has_class('updates-list') for n in list_.children]:
        try:
            if not item.children or item.children[0].tag != 'time':
                raise ValueError()
            day = date.fromisoformat(item.children[0].attrs.get('datetime', ''))
        except ValueError:
            report(item, 'Update entry must start with <time datetime="YYYY-MM-DD">')
            continue
        if previous and day > previous:
            report(item, 'Update entries must be listed newest first')
        if site_updated and day > site_updated:
            report(item, 'Update entry is dated after data-site-updated')
        previous = day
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
    text_phase_nodes = set()
    for panel in panels:
        phase = panel.attrs.get('data-content-phase')
        if phase is not None and phase != 'text':
            report(panel, 'Unknown data-content-phase; only text is supported')
        if phase == 'text':
            text_phase_nodes.update(panel.walk())
    stores = {n.attrs['id']: n for n in nodes
              if 'id' in n.attrs and (n.has_class('cafe-card') or n.has_class('restaurant'))}
    manifest_node = Node(source='content/store-photos.json')
    collections = {}
    try:
        data = json.loads((root / 'content/store-photos.json').read_text(encoding='utf-8'))
        if not isinstance(data, dict):
            raise ValueError('Expected a store ID mapping')
        collections = data
    except (OSError, ValueError) as error:
        report(manifest_node, f'Invalid store photo manifest: {error}')
    required_stores = {key for key, card in stores.items()
                       if card not in text_phase_nodes or any(n.tag == 'img' for n in card.walk())}
    if not required_stores <= collections.keys() <= stores.keys():
        report(manifest_node, 'Store photo manifest must cover every store card ID exactly once')
    photo_paths = set()
    original_urls = set()
    source_links = {(n.source, n.attrs.get('href')) for n in nodes if n.tag == 'a'}
    for store_id, collection in collections.items():
        if not isinstance(collection, dict) or not isinstance(collection.get('photos'), list):
            report(manifest_node, f'{store_id}: invalid photo collection')
            continue
        photos = collection.get('photos', [])
        if any(not isinstance(photo, dict) for photo in photos):
            report(manifest_node, f'{store_id}: invalid photo entry')
            continue
        counts = Counter(photo.get('category') for photo in photos)
        if counts['food'] < 5 or counts['interior'] < 5:
            report(manifest_node, f'{store_id}: requires at least 5 food and 5 interior photos')
        for photo in photos:
            src = photo.get('src', '')
            if not src.startswith(f'media/stores/{store_id}/') or not src.endswith('.webp'):
                report(manifest_node, f'{store_id}: use a local WebP within the store directory')
            local_path(manifest_node, src)
            if src in photo_paths or photo.get('original') in original_urls:
                report(manifest_node, f'{store_id}: duplicate store photograph')
            photo_paths.add(src)
            original_urls.add(photo.get('original'))
            category = photo.get('category')
            suffix = {'food': 'dtlphotolst/1/smp2/', 'interior': 'dtlphotolst/3/smp2/'}.get(category)
            if not suffix or photo.get('source') != collection.get('page', '') + suffix:
                report(manifest_node, f'{store_id}: photo source must match its store and category')
            if (stores.get(store_id, Node()).source, photo.get('source')) not in source_links:
                report(manifest_node, f'{store_id}: photo source must remain linked from its area')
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

    rules = (root / 'js/shared/checklist-rules.js').read_text(encoding='utf-8')
    listed = re.search(r'CHECKLIST_AREAS\s*=\s*\[([^\]]*)\]', rules)
    schedule_areas = set(re.findall(r"'([^']+)'", listed[1])) if listed else set()
    label_rule = re.search(r'SCHEDULE_MAX_LABEL\s*=\s*(\d+)', (root / 'js/shared/schedule-rules.js').read_text(encoding='utf-8'))
    if not label_rule or int(label_rule[1]) != SCHEDULE_MAX_LABEL:
        report(Node(source='js/shared/schedule-rules.js'), 'Keep SCHEDULE_MAX_LABEL in step with scripts/check_site.py')
    for panel in panels:
        stages = Counter(n.attrs['data-stage'] for n in panel.walk() if 'data-stage' in n.attrs)
        if stages and stages != Counter({'skate': 1, 'cafe': 1, 'lights': 1}):
            report(panel, 'Use exactly one skate, cafe and lights data-stage per populated area')
        if panel.find('cafe-section') and not stages:
            report(panel, 'Populated area is missing data-stage markers')
        if stages or panel.find('cafe-section'):
            check_area_structure(panel, report, schedule_areas)

    for section in [n for n in nodes if n.has_class('cafe-section')]:
        if (not section.children or not matches(section.children[0], 'header', 'stop-header')
                or section.children[0].attrs.get('data-stage') != 'cafe'):
            report(section, 'Cafe section must start with a stop-header carrying cafe data-stage')
        else:
            expect_children(section.children[0], (('time',), ('h2',)), report,
                            'Cafe heading requires time then h2')
        if any(not (matches(n, 'article', 'cafe-card') or matches(n, 'aside', 'cafe-card'))
               for n in section.children[1:]):
            report(section, 'Cafe section requires shared cafe-card articles or supplementary asides')
        for card in [n for n in section.children if n.tag == 'article' and n.has_class('cafe-card')]:
            expected = ('cafe-card-header', 'cafe-gallery', 'cafe-card-body')
            if card in text_phase_nodes and not card.find('cafe-gallery'):
                expected = ('cafe-card-header', 'cafe-card-body')
            if len(card.children) != len(expected) or not all(n.has_class(c) for n, c in zip(card.children, expected)):
                report(card, 'Cafe requires header, gallery and body in this order')
                continue
            header, body = card.children[0], card.children[-1]
            gallery = card.find('cafe-gallery')
            expect_children(header, (('p', 'cafe-location'), ('h3',)), report,
                            'Cafe header requires location then h3')
            expect_children(body, (('p', 'cafe-recommendation'), ('dl', 'cafe-facts'), ('nav', 'actions')),
                            report, 'Cafe body requires recommendation, facts and actions in this order')
            heading = next((n for n in header.children if n.tag == 'h3'), None)
            if heading is None or card.attrs.get('aria-labelledby') != heading.attrs.get('id'):
                report(card, 'Cafe aria-labelledby must point to its own h3')
            for name in ('cafe-location',):
                if not header.find(name):
                    report(card, f'Cafe missing {name}')
            for name in ('cafe-photos', 'cafe-photo-source'):
                if gallery and not gallery.find(name):
                    report(card, f'Cafe missing {name}')
            for name in ('cafe-recommendation', 'cafe-facts', 'actions'):
                if not body.find(name):
                    report(card, f'Cafe missing {name}')
            if not body.find('store-actions'):
                report(card, 'Store requires shared store-actions')
            photos = gallery.find('cafe-photos') if gallery else None
            if photos:
                if not photos.children:
                    report(photos, 'Cafe gallery has no photos')
                for figure in photos.children:
                    if (figure.tag != 'figure' or len(figure.children) != 1
                            or figure.children[0].tag != 'a'
                            or [n.tag for n in figure.children[0].children] != ['img']):
                        report(figure, 'Each cafe photo must use figure > a > img')

    for card in [n for n in nodes if n.has_class('restaurant')]:
        expected = (('a', 'restaurant-photo'), ('div', 'restaurant-copy'))
        if card in text_phase_nodes and not card.find('restaurant-photo'):
            expected = (('div', 'restaurant-copy'),)
        if not expect_children(card, expected, report,
                               'Restaurant requires photo link then restaurant-copy'):
            continue
        copy = card.children[-1]
        if not copy.find('store-actions'):
            report(card, 'Store requires shared store-actions')
        meters = [n for n in copy.children if matches(n, 'div', 'drink-meter')]
        for meter in meters:
            if not re.fullmatch('[1-5]', meter.attrs.get('data-drink-score', '')):
                report(meter, 'data-drink-score must be an integer from 1 to 5')
            parts = ('drink-meter-label', 'drink-meter-glasses', 'drink-meter-note')
            if len(meter.children) != 3 or not all(n.tag == 'span' and n.has_class(c) for n, c in zip(meter.children, parts)):
                report(meter, 'Drink meter requires label, glasses and note spans in this order')
            elif meter.children[1].children or meter.children[1].has_text:
                report(meter, 'Drink glasses are generated from data-drink-score; leave the span empty')
            elif not meter.children[0].has_text or not meter.children[2].has_text:
                report(meter, 'Drink meter requires label text and a note giving the reason')
        if len(meters) != 1:
            report(copy, 'Restaurant requires exactly one drink meter')
        else:
            index = copy.children.index(meters[0])
            if (index == 0 or not matches(copy.children[index - 1], 'p', 'recommendation')
                    or index + 1 >= len(copy.children) or not matches(copy.children[index + 1], 'div', 'course-meta')):
                report(meters[0], 'Drink meter belongs between the recommendation and the course')
        required = [n for n in copy.children if not (matches(n, 'p', 'award') or matches(n, 'p', 'course-caution')
                                                     or matches(n, 'div', 'drink-meter'))]
        expected = (('div', 'restaurant-meta'), ('h4',), ('p', 'recommendation'),
                    ('div', 'course-meta'), ('nav', 'actions'))
        if len(required) != len(expected) or any(not matches(n, *s) for n, s in zip(required, expected)):
            report(copy, 'Restaurant copy requires meta, h4, recommendation, course and actions in this order')
        else:
            heading_index = copy.children.index(required[1])
            course_index = copy.children.index(required[3])
            actions_index = copy.children.index(required[4])
            for index, child in enumerate(copy.children):
                if child.has_class('award') and not heading_index < index < copy.children.index(required[2]):
                    report(child, 'Restaurant award belongs after the h4')
                if child.has_class('course-caution') and not course_index < index < actions_index:
                    report(child, 'Restaurant caution belongs after the course')

    for actions in [n for n in nodes if n.has_class('store-actions')]:
        if [n.attrs.get('data-store-action') for n in actions.children] != ['info', 'menu', 'booking', 'photos']:
            report(actions, 'Store actions require info, menu, booking and photos in this order')
        for item in actions.children:
            if item.tag == 'a' and item.attrs.get('href', '').startswith('https://www.google.com/maps/dir/'):
                report(item, 'Walking routes belong in walk-map, not store actions')
            if item.tag not in {'a', 'span'} or (item.tag == 'span' and not item.has_class('action-unavailable')):
                report(item, 'Store action must be a link or an unavailable state')

    for gallery in [n for n in nodes if n.has_class('skate-gallery') or n.has_class('light-gallery')]:
        illumination = gallery.has_class('light-gallery')
        track = gallery.find('gallery-track' if illumination else 'skate-track')
        thumbnails = gallery.find('gallery-thumbnails')
        layout = gallery.find('gallery-layout' if illumination else 'skate-layout')
        if gallery in text_phase_nodes and not any((track, thumbnails, layout)):
            if illumination:
                expect_children(gallery, (('header', 'light-gallery-header'), ('p', 'stop-note'), ('nav', 'actions')),
                                report, 'Text light event requires header, note and actions')
                header = gallery.children[0] if gallery.children else gallery
                heading = next((n for n in header.children if n.tag == 'h3'), None)
                if heading is None or gallery.attrs.get('aria-labelledby') != heading.attrs.get('id'):
                    report(gallery, 'Light event aria-labelledby must point to its own h3')
            continue
        if not track or not thumbnails or not layout:
            report(gallery, 'Gallery requires track, thumbnails and layout control')
            continue
        if illumination:
            expected = (('header', 'light-gallery-header'), ('details', 'gallery-layout'),
                        ('div', 'gallery-stage'), ('div', 'gallery-thumbnails'),
                        ('p', 'gallery-source'), ('p', 'stop-note'), ('nav', 'actions'))
            expect_children(gallery, expected, report, 'Light event requires header, layout, stage, thumbnails, source, note and actions')
            header = gallery.children[0]
            heading = next((n for n in header.children if n.tag == 'h3'), None)
            if heading is None or gallery.attrs.get('aria-labelledby') != heading.attrs.get('id'):
                report(gallery, 'Light event aria-labelledby must point to its own h3')
            source = gallery.find('gallery-source')
            if not source or not any(n.tag == 'a' and n.attrs.get('href', '').startswith('https://') for n in source.walk()):
                report(gallery, 'Light event requires a linked photo source')
            summary = next((n for n in layout.children if n.tag == 'summary'), None)
            if not summary or summary.attrs.get('aria-controls') != track.attrs.get('id'):
                report(layout, 'Gallery layout must control its own photo track')
        slides = [n for n in track.children if n.has_class('gallery-slide' if illumination else 'skate-slide')]
        buttons = [n for n in thumbnails.children if n.tag == 'button']
        if not slides or len(slides) != len(buttons):
            report(gallery, 'Slide and thumbnail counts must match and be non-zero')
        if illumination:
            images = [n.attrs.get('src') for slide in slides for n in slide.walk() if n.tag == 'img']
            if not 5 <= len(slides) <= 6:
                report(gallery, 'Light event requires 5 or 6 photos')
            if len(set(images)) != len(slides):
                report(gallery, 'Light event photos must be distinct')
            for slide in slides:
                expect_children(slide, (('img',), ('figcaption',)), report, 'Light photo requires image then caption')
                if any(n.tag == 'img' and n.attrs.get('loading') != 'lazy' for n in slide.children):
                    report(slide, 'Light photos must use lazy loading')
        for slide, button in zip(slides, buttons):
            images = [n for n in slide.walk() if n.tag == 'img']
            thumbs = [n for n in button.walk() if n.tag == 'img']
            if not images or not thumbs or images[0].attrs.get('src') != thumbs[0].attrs.get('src'):
                report(button, 'Thumbnail must match its slide image')
            if button.attrs.get('aria-controls') != track.attrs.get('id'):
                report(button, 'Thumbnail must control its own track')

    # Shops placed on the generated walking maps (walk-map.js).
    map_config = root / 'js/walk-map/walk-maps.js'
    place_keys = set(re.findall(r"['\"]?([\w-]+)['\"]?: \{ at:", map_config.read_text(encoding='utf-8'))
                     if map_config.is_file() else ())
    for card in [n for n in nodes if 'data-map-kind' in n.attrs]:
        if card.attrs['data-map-kind'] not in {'cafe', 'dinner'}:
            report(card, 'data-map-kind must be cafe or dinner')
        place = card.attrs.get('data-map-place')
        if place:
            if place not in place_keys:
                report(card, f'data-map-place is not defined in walk-maps.js: {place}')
            continue
        try:
            lat = float(card.attrs.get('data-map-lat', ''))
            lng = float(card.attrs.get('data-map-lng', ''))
            if not (20 <= lat <= 46 and 122 <= lng <= 154):
                raise ValueError()
        except ValueError:
            report(card, 'Map shop requires data-map-place or data-map-lat/lng in Japan')

    for rating in [n for n in nodes if n.has_class('skate-rating')]:
        rows = [n for n in rating.walk() if n.has_class('skate-rating-row')]
        notes = [n for n in rating.walk() if 'data-rating-note' in n.attrs]
        keys = [n.attrs.get('data-rating') for n in rows]
        if not keys or None in keys or len(keys) != len(set(keys)):
            report(rating, 'Rating keys must be present and unique')
        if Counter(keys) != Counter(n.attrs['data-rating-note'] for n in notes):
            report(rating, 'Each rating needs exactly one matching explanation')
        for row in rows:
            if not re.fullmatch('[1-5]|unrated', row.attrs.get('data-score', '')):
                report(row, 'data-score must be an integer from 1 to 5 or unrated')
            if [n.tag for n in row.children] != ['dt', 'dd']:
                report(row, 'Rating row requires dt and dd')
            elif row.children[1].children:
                report(row, 'Rating stars are generated from data-score; leave dd empty')

    # The day and the two people live in js/shared/site-config.js; the HTML's fixed words follow it.
    try:
        for page in site_config.stale_pages(root):
            errors.append(f'{page}: fixed words differ from js/shared/site-config.js; run py -3 scripts/apply_site_config.py')
    except (ValueError, KeyError, TypeError) as error:
        errors.append(f'{site_config.CONFIG}: {error}')

    for error in errors:
        print(error, file=sys.stderr)
    if errors:
        print(f'FAIL: {len(errors)} issue(s)', file=sys.stderr)
        return 1
    light_events = [n for n in nodes if n.has_class('light-gallery')]
    photo_count = sum(1 for event in light_events for n in event.walk() if n.has_class('gallery-slide'))
    print(f'PASS: {len(panels)} areas; HTML, IDs, references, assets, cafe cards, galleries and ratings; '
          f'{len(light_events)} illumination events, {photo_count} photos')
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
