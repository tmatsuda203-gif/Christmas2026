"""Keep the two people's confirmed day plans for the day-builder prototype (local preview only).

Plans live in memory while the preview server runs. Each person is one of two characters and
keeps a display name and a plan: the chosen area and snapshots of the cafe and dinner bubbles, so
the other person can see a store that was added from a Tabelog link on another device.
"""
import re
import threading

ROLES = ('reindeer', 'snowman')
SCENES = ('cafe', 'dinner')
MAX_BODY = 16_000
_ID = re.compile(r'^[A-Za-z0-9_-]{1,80}$')
_lock = threading.Lock()
_plans = {role: None for role in ROLES}


def _text(value, limit):
    if not isinstance(value, str):
        return None
    value = re.sub(r'[\x00-\x1f\x7f]+', ' ', value).strip()
    return value if 0 < len(value) <= limit else None


def _photo(value):
    if not isinstance(value, str) or len(value) > 600:
        return ''
    return value if value.startswith('https://') or re.match(r'^media/[\w./-]+$', value) else ''


def _snapshot(raw, scene):
    if not isinstance(raw, dict) or not _ID.match(str(raw.get('id', ''))):
        return None
    name = _text(raw.get('name'), 80)
    area = raw.get('area')
    if not name or not isinstance(area, str) or not _ID.match(area):
        return None
    snapshot = {'id': raw['id'], 'scene': scene, 'name': name, 'area': area, 'photo': _photo(raw.get('photo'))}
    url = raw.get('url')
    if url is not None:
        if not isinstance(url, str) or len(url) > 200 or not url.startswith('https://tabelog.com/'):
            return None
        snapshot['url'] = url
    return snapshot


def clean_entry(raw):
    """Return a normalized {name, plan} for one person, or None when the body is not acceptable."""
    if not isinstance(raw, dict):
        return None
    entry = {'name': _text(raw.get('name'), 12) or '', 'plan': None}
    plan = raw.get('plan')
    if plan is None:
        return entry
    if not isinstance(plan, dict) or not isinstance(plan.get('area'), str) or not _ID.match(plan['area']):
        return None
    stops = {}
    for scene in SCENES:
        snapshot = _snapshot(plan.get(scene), scene)
        if not snapshot:
            return None
        stops[scene] = snapshot
    entry['plan'] = {'area': plan['area'], **stops}
    return entry


def read_plans():
    with _lock:
        return dict(_plans)


def write_plan(role, raw):
    """Store one person's entry. Returns all plans, or None for an unknown role or a bad body."""
    entry = clean_entry(raw)
    if role not in ROLES or entry is None:
        return None
    with _lock:
        _plans[role] = entry
        return dict(_plans)


def clear():
    with _lock:
        for role in ROLES:
            _plans[role] = None
