"""Keep the two people's confirmed day plans and shared stores for the day-builder prototype
(local preview only). Same rules as server/day-plans; keep both in step.

Plans and stores live in memory while the preview server runs. Each person holds one of two slots
with the character they chose and a plan: the chosen area and snapshots of the cafe and dinner bubbles, so
the other person can see a store that was added from a Tabelog link on another device. The stores
both people choose from are the ones added from Tabelog links, shared by both.
"""
import re
import threading

ROLES = ('reindeer', 'snowman')
AVATARS = ('reindeer', 'snowman', 'elf', 'gingerbread', 'polarbear', 'tree')
SCENES = ('cafe', 'dinner')
MAX_BODY = 16_000
_ID = re.compile(r'^[A-Za-z0-9_-]{1,80}$')
_lock = threading.Lock()
_plans = {role: None for role in ROLES}
_stores = []
_seeded = []
MAX_PER_SCENE = 10  # per area and step
MAX_SEED = 10
MAX_SEEDED = 300
_STORE_ID = re.compile(r'^tabelog-\d{6,10}$')
_SCENE_LABELS = {'cafe': 'カフェ', 'dinner': 'ディナー'}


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
    """Return a normalized {avatar, plan} for one person, or None when the body is not acceptable."""
    if not isinstance(raw, dict) or raw.get('avatar') not in AVATARS:
        return None
    entry = {'avatar': raw['avatar'], 'plan': None}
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


def _avatar(role):
    entry = _plans.get(role)
    return entry.get('avatar') if entry else None


def write_plan(role, raw):
    """Store one person's entry. Returns (status, plans, error). A slot keeps the character it was
    taken with, and the other person's character cannot be taken."""
    entry = clean_entry(raw)
    if role not in ROLES or entry is None:
        return 400, read_plans(), '送信内容が正しくありません'
    with _lock:
        if 'expectedReset' in raw and raw['expectedReset'] != _reset_count(role):
            return 409, dict(_plans), '予定がリセットされています。確認してから保存してね'
        other = next(key for key in ROLES if key != role)
        held = _avatar(role)
        if _avatar(other) == entry['avatar'] or (held and held != entry['avatar']):
            return 409, dict(_plans), '相手が先にキャラクターを選びました。選び直してね'
        reset = _reset_count(role)
        _plans[role] = {**entry, **_kept_marks(_plans.get(role)), **({'reset': reset} if reset else {})}
        return 200, dict(_plans), None


def change_avatar(body):
    """Choose a character again: { op: 'change-avatar', role, from, avatar }. Only from the one the slot
    holds, never to the other person's (same rules as server/day-plans). Returns (status, plans, error)."""
    body = body if isinstance(body, dict) else {}
    role, avatar = body.get('role'), body.get('avatar')
    if role not in ROLES or avatar not in AVATARS:
        return 400, read_plans(), '送信内容が正しくありません'
    with _lock:
        entry = _plans.get(role)
        if not entry or not entry.get('avatar') or entry['avatar'] != body.get('from'):
            return 409, dict(_plans), 'キャラクターが変わっていたよ。開き直してね'
        other = next(key for key in ROLES if key != role)
        if _avatar(other) == avatar:
            return 409, dict(_plans), '相手が選んでいるキャラクターだよ'
        _plans[role] = {**entry, 'avatar': avatar}
        return 200, dict(_plans), None


# Marks one person puts on the shared day, kept with their slot through later saves (starting over
# clears them): 'likes' (hearts sent for the other person's choices), 'reserved' (stores of the day
# they have booked) and 'walkin' (stores fine without booking). Same rules as server/day-plans.
MARK_KINDS = ('likes', 'reserved', 'walkin')
MARK_MAX = 20


def clean_marks(raw):
    if not isinstance(raw, list):
        return []
    seen = []
    for value in raw:
        if isinstance(value, str) and _ID.match(value) and value not in seen:
            seen.append(value)
    return seen[-MARK_MAX:]


def _kept_marks(entry):
    entry = entry or {}
    return {kind: clean_marks(entry.get(kind)) for kind in MARK_KINDS if clean_marks(entry.get(kind))}


def mark(body):
    """Set one heart or booking: { op: 'mark', role, kind, id, on }. Returns (status, plans, error)."""
    body = body if isinstance(body, dict) else {}
    role, kind, value, on = body.get('role'), body.get('kind'), body.get('id'), body.get('on')
    if role not in ROLES or kind not in MARK_KINDS or not isinstance(value, str) or not _ID.match(value) or not isinstance(on, bool):
        return 400, read_plans(), '送信内容が正しくありません'
    with _lock:
        entry = _plans.get(role)
        if not entry or not entry.get('avatar'):
            return 409, dict(_plans), '先にキャラクターを選んでね'
        others = [item for item in clean_marks(entry.get(kind)) if item != value]
        _plans[role] = {**entry, kind: clean_marks(others + [value] if on else others)}
        return 200, dict(_plans), None


def _reset_count(role):
    reset = (_plans.get(role) or {}).get('reset')
    return reset if isinstance(reset, int) and not isinstance(reset, bool) and reset > 0 else 0


def reset_person(role):
    """Start one person over, as on their first visit (same rules as server/day-plans). Returns
    (status, plans, error)."""
    if role not in ROLES:
        return 400, read_plans(), '送信内容が正しくありません'
    with _lock:
        _plans[role] = {'reset': _reset_count(role) + 1, 'plan': None}
        return 200, dict(_plans), None


def _bounded(value, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return value if low <= value <= high else None


def clean_store(raw):
    """Return a normalized shared store, or None when it is not acceptable."""
    if not isinstance(raw, dict) or not _STORE_ID.match(str(raw.get('id', ''))):
        return None
    name = _text(raw.get('name'), 80)
    area = raw.get('area')
    url = raw.get('url')
    if not name or raw.get('scene') not in SCENES or not isinstance(area, str) or not _ID.match(area):
        return None
    if not isinstance(url, str) or len(url) > 200 or not url.startswith('https://tabelog.com/'):
        return None
    return {
        'id': raw['id'], 'url': url, 'name': name, 'scene': raw['scene'], 'area': area,
        'photo': _photo(raw.get('photo')), 'rating': _bounded(raw.get('rating'), 0, 5),
        'cuisine': _text(raw.get('cuisine'), 80) or '', 'comment': _text(raw.get('comment'), 200) or '',
        'address': _text(raw.get('address'), 120) or '', 'station': _text(raw.get('station'), 40) or '',
        'km': _bounded(raw.get('km'), 0, 50),
    }


def read_stores():
    with _lock:
        return list(_stores)


def read_seeded():
    with _lock:
        return list(_seeded)


def _full(area, scene):
    return sum(1 for store in _stores if store['area'] == area and store['scene'] == scene) >= MAX_PER_SCENE


def _too_many(scene):
    return 409, list(_stores), '{}のオーナメントは1つのエリアで{}個までです'.format(_SCENE_LABELS[scene], MAX_PER_SCENE)


def write_store(body):
    """Add, remove, move or seed shared stores. Returns (status, stores, error or None).

    'seed-stores' adds the area pages' listed stores, each the first time its id arrives only, so
    one that someone removed stays removed (same rules as server/day-plans).
    """
    body = body if isinstance(body, dict) else {}
    op = body.get('op')
    with _lock:
        if op == 'seed-stores':
            raw = body.get('stores')
            incoming = [clean_store(store) for store in raw] if isinstance(raw, list) else None
            if incoming is None or len(incoming) > MAX_SEED or not all(incoming):
                return 400, list(_stores), '送信内容が正しくありません'
            for store in incoming:
                if store['id'] in _seeded:
                    continue
                _seeded.append(store['id'])
                if not any(entry['id'] == store['id'] for entry in _stores) and not _full(store['area'], store['scene']):
                    _stores.append(store)
            del _seeded[:-MAX_SEEDED]
            return 200, list(_stores), None
        if op == 'add-store':
            store = clean_store(body.get('store'))
            if not store:
                return 400, list(_stores), '送信内容が正しくありません'
            if any(entry['id'] == store['id'] for entry in _stores):
                return 200, list(_stores), None
            if _full(store['area'], store['scene']):
                return _too_many(store['scene'])
            _stores.append(store)
            return 200, list(_stores), None
        index = next((i for i, entry in enumerate(_stores) if entry['id'] == body.get('id')), None)
        if op == 'remove-store':
            if index is not None:
                del _stores[index]
            return 200, list(_stores), None
        if op == 'move-store' and index is not None and body.get('scene') in SCENES:
            if _stores[index]['scene'] != body['scene']:
                if _full(_stores[index]['area'], body['scene']):
                    return _too_many(body['scene'])
                _stores[index] = {**_stores[index], 'scene': body['scene']}
            return 200, list(_stores), None
        return 400, list(_stores), '送信内容が正しくありません'


def clear():
    with _lock:
        for role in ROLES:
            _plans[role] = None
        _stores.clear()
        _seeded.clear()
