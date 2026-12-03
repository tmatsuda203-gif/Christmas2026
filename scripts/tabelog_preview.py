"""Read one Tabelog store page for the day-builder prototype (local preview only).

Only a store's top page is fetched, once per URL a person pastes. The result keeps what the page
offers for link previews and its structured data (name, main photo, place, genre, rating) and the
store's own PR comment. Reviewers' comments and prices are not returned.
"""
from html import unescape
import json
import re
from urllib.error import HTTPError
from urllib.request import Request, urlopen

STORE_URL = re.compile(r'^https://(?:s\.)?tabelog\.com/([a-z]+)/(A\d{4})/(A\d{6})/(\d{6,10})(?:/[^\s]*)?$')
HEADERS = {'User-Agent': 'Mozilla/5.0', 'Accept': 'text/html', 'Accept-Language': 'ja'}
MAX_BYTES = 3_000_000
MAX_COMMENT = 160
_cache = {}


def normalize(url):
    """Return the canonical store top-page URL, or None when the text is not a Tabelog store URL."""
    match = STORE_URL.match((url or '').strip())
    return 'https://tabelog.com/{}/{}/{}/{}/'.format(*match.groups()) if match else None


def _clean(value):
    if not isinstance(value, str):
        return ''
    text = unescape(re.sub(r'<[^>]+>', ' ', value)).replace('\xa0', ' ')
    return re.sub(r'\s+', ' ', text).strip()


def _meta(page, name):
    match = re.search(r'<meta[^>]+property="og:%s"[^>]+content="([^"]*)"' % name, page)
    return unescape(match[1]) if match else ''


def _restaurant(page):
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S):
        try:
            data = json.loads(block)
        except ValueError:
            continue
        if isinstance(data, dict) and data.get('@type') == 'Restaurant':
            return data
    return None


def _comment(page):
    def element(name):
        return re.search(r'<(\w+)[^>]*\bclass="%s[" ][^>]*>(.*?)</\1>' % name, page, re.S)

    parts = [_clean(match[2]) for match in (element('pr-comment-title'), element('pr-comment__first')) if match]
    text = ' '.join(part for part in parts if part)
    text = re.sub(r'\s*(?:\.\.\.|…)?\s*続きを読む.*$', '', text)
    return text if len(text) <= MAX_COMMENT else text[:MAX_COMMENT - 1] + '…'


def _number(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def parse(page, url):
    data = _restaurant(page)
    if not data or not _clean(data.get('name')):
        raise ValueError('Not a Tabelog store page')
    geo = data.get('geo') or {}
    address = data.get('address') or {}
    rating = _number((data.get('aggregateRating') or {}).get('ratingValue'))
    return {
        'url': url,
        'name': _clean(data.get('name')),
        'cuisine': _clean(data.get('servesCuisine')),
        'rating': rating if rating and rating > 0 else None,
        'lat': _number(geo.get('latitude')),
        'lng': _number(geo.get('longitude')),
        'address': _clean(' '.join(filter(None, [address.get('addressLocality'), address.get('streetAddress')]))),
        'photo': _meta(page, 'image') or (data.get('image') if isinstance(data.get('image'), str) else ''),
        'comment': _comment(page),
    }


def failure_reason(error):
    """A short label for why a store could not be read (same labels as server/tabelog)."""
    if isinstance(error, HTTPError):
        return 'tabelog-{}'.format(error.code)
    message = str(error)
    if 'Not a Tabelog store page' in message:
        return 'not-store-page'
    if 'too large' in message:
        return 'too-large'
    return 'network'


def fetch_store(url, opener=urlopen):
    canonical = normalize(url)
    if not canonical:
        raise ValueError('Not a Tabelog store URL')
    if canonical not in _cache:
        with opener(Request(canonical, headers=HEADERS), timeout=15) as response:
            body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError('Store page is too large')
        _cache[canonical] = parse(body.decode('utf-8', 'replace'), canonical)
    return _cache[canonical]
