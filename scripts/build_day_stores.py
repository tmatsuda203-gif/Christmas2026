"""Make the day builder's listed stores from the area pages (run on a PC that can read Tabelog).

Tabelog refuses the production server, so the cafes and dinners already listed on the area pages
are read here instead, once, and written to public/lab/day-stores.json. The day builder adds each
of them to the two people's shared stores the first time it sees it (the server remembers which,
so a store someone removed does not come back).

For each cafe card and dinner restaurant, the store's Tabelog page is taken from its links in this
order: 店舗情報, 利用・予約, 写真, メニュー, the score. Photo credits are not used: they may name another branch.
A card with store links but none on Tabelog is looked up with Tabelog's keyword search; the top hit
is kept only when it lies within the area's walk-map bounds (about 1 km around them). Cards without
store links (a "warm drink" note, say) are not stores and are left out.
Only a store's top page is read, a few seconds apart. Reviews and prices are not kept.
The ornament photo is Tabelog's main photo of the store, which is often the room or the front, unless
scripts/day_store_photos.json names a better one (a food photo chosen by eye from the area page's
card or its collected store photos, public/content/store-photos.json).

    py -3 scripts/build_day_stores.py            # read every listed store
    py -3 scripts/build_day_stores.py --dry-run  # list what would be read, without reading
"""
import argparse
from html import unescape
import json
from pathlib import Path
import re
import sys
import time
from urllib.parse import quote
from urllib.request import Request, urlopen

import tabelog_preview

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / 'public' / 'content'
OUTPUT = ROOT / 'public' / 'lab' / 'day-stores.json'
WALK_MAPS = ROOT / 'public' / 'js' / 'walk-map' / 'walk-maps.js'
PHOTO_PICKS = ROOT / 'scripts' / 'day_store_photos.json'
SEARCH_URL = 'https://tabelog.com/tokyo/rstLst/?sw={}'
MARGIN_DEGREES = 0.009  # about 1 km
AREAS = ('roppongi', 'futakotamagawa', 'jingugaien', 'marunouchi', 'tatsumi-odaiba')
LINK_ORDER = ('info', 'booking', 'photos', 'menu')
PAUSE_SECONDS = 3


def _text(fragment):
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', ' ', fragment))).strip()


def listed_stores(area, html):
    """Yield (scene, card id, name, Tabelog store URL or None) for each listed cafe and dinner store."""
    cards = [('cafe', match) for match in re.finditer(r'<article class="cafe-card"[^>]*>.*?</article>', html, re.S)]
    cards += [('dinner', match) for match in re.finditer(r'<article class="restaurant[" ][^>]*>.*?</article>', html, re.S)]
    for scene, match in cards:
        card = match.group(0)
        card_id = (re.search(r'\bid="([^"]+)"', card) or [None, ''])[1]
        heading = re.search(r'<h3[^>]*>(.*?)</h3>' if scene == 'cafe' else r'<h4[^>]*>(.*?)</h4>', card, re.S)
        name = _text(re.sub(r'<span class="pick-label".*?</span>', '', heading[1], flags=re.S)) if heading else ''
        links = {action: href for href, action in re.findall(r'<a href="([^"]+)" data-store-action="([a-z]+)"', card)}
        if not links:
            continue
        score = re.search(r'<a class="score" href="([^"]+)"', card)
        candidates = [links.get(action) for action in LINK_ORDER] + [score[1] if score else None]
        url = next((tabelog_preview.normalize(unescape(href)) for href in candidates
                    if href and tabelog_preview.normalize(unescape(href))), None)
        yield scene, card_id, name, url


def area_bounds():
    """Each area's walk-map bounds, [[south, west], [north, east]]."""
    text = WALK_MAPS.read_text(encoding='utf-8')
    found = {}
    for area in AREAS:
        block = re.search(r"['\"]?%s['\"]?\s*:\s*\{.*?bounds:\s*\[\[([\d.]+),\s*([\d.]+)\],\s*\[([\d.]+),\s*([\d.]+)\]\]"
                          % re.escape(area), text, re.S)
        if block:
            found[area] = [float(value) for value in block.groups()]
    return found


def inside(bounds, lat, lng):
    if not bounds or lat is None or lng is None:
        return False
    south, west, north, east = bounds
    return south - MARGIN_DEGREES <= lat <= north + MARGIN_DEGREES and west - MARGIN_DEGREES <= lng <= east + MARGIN_DEGREES


def search_store(name, opener=urlopen):
    """The first store URL in Tabelog's keyword search for this name, or None."""
    with opener(Request(SEARCH_URL.format(quote(name)), headers=tabelog_preview.HEADERS), timeout=20) as response:
        page = response.read(tabelog_preview.MAX_BYTES + 1).decode('utf-8', 'replace')
    match = re.search(r'class="list-rst__rst-name-target[^"]*"[^>]*href="([^"]+)"', page)
    return tabelog_preview.normalize(match[1]) if match else None


def read_store(url, opener=urlopen):
    """The store's data from its Tabelog top page, with the photo URL that carries no token."""
    with opener(Request(url, headers=tabelog_preview.HEADERS), timeout=20) as response:
        page = response.read(tabelog_preview.MAX_BYTES + 1).decode('utf-8', 'replace')
    store = tabelog_preview.parse(page, url)
    image = (tabelog_preview._restaurant(page) or {}).get('image')
    if isinstance(image, str) and image.startswith('https://'):
        store['photo'] = image
    return store


def photo_picks():
    """The chosen ornament photos, {store id: path under public/}; each must exist."""
    picks = json.loads(PHOTO_PICKS.read_text(encoding='utf-8')) if PHOTO_PICKS.exists() else {}
    for store_id, src in picks.items():
        if not (ROOT / 'public' / src).is_file():
            raise FileNotFoundError(f'{PHOTO_PICKS.name}: {store_id} の写真 {src} がありません')
    return picks


def build(dry_run=False, pause=PAUSE_SECONDS, opener=urlopen, log=print):
    stores, seen, missing, searched = [], set(), [], []
    bounds = area_bounds()
    picks = photo_picks()
    reads = 0
    for area in AREAS:
        html = (CONTENT / f'{area}.html').read_text(encoding='utf-8')
        for scene, card_id, name, url in listed_stores(area, html):
            found_by_search = False
            if not url:
                if dry_run:
                    log(f'{area:15} {scene:6} {name} （食べログを検索）')
                    continue
                if reads:
                    time.sleep(pause)
                reads += 1
                try:
                    url = search_store(name, opener)
                except Exception as error:  # noqa: BLE001
                    missing.append(f'{area} {card_id} {name}: 検索できませんでした（{tabelog_preview.failure_reason(error)}）')
                    continue
                if not url:
                    missing.append(f'{area} {card_id} {name}: 食べログで見つかりませんでした')
                    continue
                found_by_search = True
            store_id = 'tabelog-' + url.rstrip('/').rsplit('/', 1)[1]
            if store_id in seen:
                missing.append(f'{area} {card_id} {name}: 同じ店がほかの欄にもある（{store_id}）')
                continue
            seen.add(store_id)
            if dry_run:
                log(f'{area:15} {scene:6} {name} {url}')
                continue
            if reads:
                time.sleep(pause)
            reads += 1
            try:
                data = read_store(url, opener)
            except Exception as error:  # noqa: BLE001 - report and go on with the next store
                missing.append(f'{area} {card_id} {name}: 読めませんでした（{tabelog_preview.failure_reason(error)}）')
                continue
            if found_by_search:
                if not inside(bounds.get(area), data['lat'], data['lng']):
                    missing.append(f'{area} {card_id} {name}: 検索の1件目「{data["name"]}」がエリアの外なので使いません')
                    seen.discard(store_id)
                    continue
                searched.append(f'{area} {name} → 食べログ「{data["name"]}」 {url}')
            stores.append({
                'id': store_id, 'url': url, 'name': name or data['name'], 'scene': scene, 'area': area,
                'photo': picks.get(store_id, data['photo']), 'rating': data['rating'], 'cuisine': data['cuisine'],
                'comment': data['comment'], 'address': data['address'], 'lat': data['lat'], 'lng': data['lng'],
            })
            log(f'{area:15} {scene:6} {stores[-1]["name"]} ★{data["rating"]} {"写真あり" if data["photo"] else "写真なし"}')
    return stores, missing, searched


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--dry-run', action='store_true', help='list the stores without reading Tabelog')
    args = parser.parse_args(argv)
    stores, missing, searched = build(args.dry_run)
    for line in searched:
        print('  検索で決めた店:', line)
    for line in missing:
        print('  skip:', line, file=sys.stderr)
    if not args.dry_run:
        OUTPUT.write_text(json.dumps(stores, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        print(f'{len(stores)} stores -> {OUTPUT.relative_to(ROOT)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
