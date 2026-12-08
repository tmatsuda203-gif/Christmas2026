// Reads one Tabelog store page for the day builder (public/day/day-builder.html).
// The same rules serve the local preview in scripts/tabelog_preview.py; keep both in step.
// Only a store's top page is read. The reply keeps what the page offers for link previews and its
// structured data (name, main photo, genre, rating, place) and the store's own PR comment.
// Reviewers' comments and prices are never returned.
const STORE_URL = /^https:\/\/(?:s\.)?tabelog\.com\/([a-z]+)\/(A\d{4})\/(A\d{6})\/(\d{6,10})(?:\/\S*)?$/;
const MAX_COMMENT = 160;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const TABELOG_MAX_BYTES = 3000000;

// The canonical store top-page URL, or null when the text is not a Tabelog store URL.
export function normalizeTabelogUrl(value) {
  const match = typeof value === 'string' ? value.trim().match(STORE_URL) : null;
  return match ? `https://tabelog.com/${match[1]}/${match[2]}/${match[3]}/${match[4]}/` : null;
}

function unescapeHtml(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return Number.isInteger(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
  });
}

function clean(value) {
  if (typeof value !== 'string') return '';
  return unescapeHtml(value.replace(/<[^>]+>/g, ' ')).replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
}

function meta(page, name) {
  const match = page.match(new RegExp(`<meta[^>]+property="og:${name}"[^>]+content="([^"]*)"`));
  return match ? unescapeHtml(match[1]) : '';
}

function restaurant(page) {
  for (const block of page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(block[1]);
      if (data && typeof data === 'object' && !Array.isArray(data) && data['@type'] === 'Restaurant') return data;
    } catch { /* another script block */ }
  }
  return null;
}

function comment(page) {
  const element = name => page.match(new RegExp(`<(\\w+)[^>]*\\bclass="${name}[" ][^>]*>([\\s\\S]*?)</\\1>`));
  const text = [element('pr-comment-title'), element('pr-comment__first')]
    .filter(Boolean).map(match => clean(match[2])).filter(Boolean).join(' ')
    .replace(/\s*(?:\.\.\.|…)?\s*続きを読む.*$/, '');
  const chars = [...text];
  return chars.length <= MAX_COMMENT ? text : `${chars.slice(0, MAX_COMMENT - 1).join('')}…`;
}

function number(value) {
  if (value === null || value === undefined || value === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

export function parseTabelogStore(page, url) {
  const data = restaurant(page);
  if (!data || !clean(data.name)) throw new Error('Not a Tabelog store page');
  const geo = data.geo ?? {};
  const address = data.address ?? {};
  const rating = number(data.aggregateRating?.ratingValue);
  return {
    url,
    name: clean(data.name),
    cuisine: clean(data.servesCuisine),
    rating: rating && rating > 0 ? rating : null,
    lat: number(geo.latitude),
    lng: number(geo.longitude),
    address: clean([address.addressLocality, address.streetAddress].filter(Boolean).join(' ')),
    photo: meta(page, 'image') || (typeof data.image === 'string' ? data.image : ''),
    comment: comment(page)
  };
}
