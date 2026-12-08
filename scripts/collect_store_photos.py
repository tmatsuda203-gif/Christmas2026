"""Collect distinct food/interior photos from explicitly selected store photo pages.

Run only when refreshing the local photo collection; never from the visitor's browser.
The manifest retains provenance while display credits remain in the area footer.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
from html import unescape
import json
from pathlib import Path
import re
import sys
from urllib.request import Request, urlopen

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
WORK = ROOT / '.tmp-store-photo-work'
MANIFEST = PUBLIC / 'content' / 'store-photos.json'
HEADERS = {'User-Agent': 'Mozilla/5.0'}


def fetch(url):
    with urlopen(Request(url, headers=HEADERS), timeout=30) as response:
        return response.read()


def candidates(page):
    result = []
    for block in re.findall(r'<li class="rstdtl-thumb-list__item">(.*?)</li>', page, re.S):
        image = re.search(r'<a\s+href="(https://tblg\.k-img\.com/restaurant/images/[^" ]+)"', block)
        if not image:
            continue
        alt = re.search(r'<img\b[^>]*\balt="([^"]*)"', block)
        thumbnail = re.search(r'<img\b[^>]*\bsrc="([^"]*)"', block)
        author = re.search(r'rstdtl-thumb-list__rvwr-name[^>]*>(.*?)</span>', block, re.S)
        result.append({
            'url': unescape(image[1]),
            'thumbnail': unescape(thumbnail[1]) if thumbnail else unescape(image[1]),
            'description': unescape(alt[1]) if alt else '',
            'author': unescape(re.sub('<[^>]+>', '', author[1])).strip() if author else '',
        })
    return result


def fingerprint(image):
    small = image.convert('L').resize((9, 8))
    pixels = list(small.getdata())
    return sum((pixels[y * 9 + x] > pixels[y * 9 + x + 1]) << (y * 8 + x)
               for y in range(8) for x in range(8))


def collect(store):
    store_id = store['id']
    output = {'name': store['name'], 'area': store['area'], 'page': store['page'], 'photos': []}
    directory = PUBLIC / 'media' / 'stores' / store_id
    directory.mkdir(parents=True, exist_ok=True)
    seen = set()
    hashes = []
    for category, number in [('food', 1), ('interior', 3)]:
        page_url = store['page'] + f'dtlphotolst/{number}/smp2/'
        cache = WORK / f'{store_id}-{category}.html'
        if not cache.exists():
            cache.write_bytes(fetch(page_url))
        markup = cache.read_text(encoding='utf-8')
        title = re.search(r'<title>(.*?)</title>', markup, re.S)
        store.setdefault('verifiedTitles', {})[category] = unescape(title[1]).strip() if title else ''
        options = candidates(markup)
        if category in store.get('selection', {}):
            options = [options[index] for index in store['selection'][category]]
        entries = []
        for candidate in options:
            if candidate['url'] in seen:
                continue
            description = candidate['description']
            if category == 'food' and any(word in description for word in ['レシート', 'メニュー表', 'ワインボトル']):
                continue
            image_cache = WORK / (hashlib.sha256(candidate['url'].encode()).hexdigest() + '.img')
            try:
                if not image_cache.exists():
                    image_cache.write_bytes(fetch(candidate['url']))
                with Image.open(image_cache) as raw:
                    image = ImageOps.exif_transpose(raw).convert('RGB')
                if min(image.size) < 180:
                    continue
                signature = fingerprint(image)
                if any(bin(signature ^ old).count('1') <= 5 for old in hashes):
                    continue
                hashes.append(signature)
                image.thumbnail((960, 960))
                relative = f'media/stores/{store_id}/{category}-{len(entries) + 1:02d}.webp'
                image.save(PUBLIC / relative, 'WEBP', quality=83, method=6)
                entries.append({'src': relative, 'category': category, 'source': page_url,
                                'original': candidate['url'], 'author': candidate['author'],
                                'width': image.width, 'height': image.height})
                seen.add(candidate['url'])
                if len(entries) >= 5:
                    break
            except Exception as error:
                print(f'Image skipped: {store_id}: {error}', flush=True)
        output['photos'].extend(entries)
        print(f'{store_id}: {category} {len(entries)}/5 ({len(options)} candidates)', flush=True)
        if len(entries) < 5:
            raise ValueError(f'{category}: fewer than 5 usable, distinct photographs')
    output['verifiedTitles'] = store['verifiedTitles']
    return store_id, output


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--store', action='append', default=[])
    args = parser.parse_args()
    stores = json.loads((ROOT / 'scripts' / 'store_photo_sources.json').read_text(encoding='utf-8'))
    WORK.mkdir(exist_ok=True)
    existing = json.loads(MANIFEST.read_text(encoding='utf-8')) if MANIFEST.exists() else {}
    if args.store:
        stores = [store for store in stores if store['id'] in args.store]
    failures = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = {pool.submit(collect, store): store['id'] for store in stores}
        for future in as_completed(futures):
            try:
                key, result = future.result()
                existing[key] = result
                MANIFEST.write_text(json.dumps(existing, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            except Exception as error:
                failures.append(f'{futures[future]}: {error}')
    for failure in failures:
        print('FAILED', failure)
    return bool(failures)


if __name__ == '__main__':
    raise SystemExit(main())
