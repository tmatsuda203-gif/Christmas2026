// Draws each area's walking map from walk-maps.js and the shop cards' data-map-* attributes.
// Shop card attributes:
//   data-map-kind="cafe|dinner"            required to appear on the map
//   data-map-place="midtown"               a place key from walk-maps.js (shops in one building share it)
//   data-map-lat / data-map-lng            coordinates instead of a place key
//   data-map-label="短い名前"               optional; defaults to the card's heading
function initializeWalkMaps() {
  if (typeof WALK_MAPS === 'undefined') return;
  document.querySelectorAll('section.walk-map').forEach(section => {
    const area = section.id.replace(/-route$/, '');
    const config = WALK_MAPS[area];
    const figure = section.querySelector('.route-overview figure');
    if (!config || !figure) return;
    const scope = section.closest('.area-panel') || document;
    const svg = drawWalkMap(area, config, collectMapShops(scope, config));
    figure.querySelector('img, svg')?.remove();
    figure.prepend(svg);
  });
}

const WALK_MAP_COLORS = {
  paper: '#fbf5ec', frame: '#d9b98a', ink: '#3d2a30', text: '#4f3a3f', muted: '#9a8571',
  berry: '#6f2839', gold: '#a57835', amber: '#c08a2e', green: '#2f5d46', greenText: '#5d7a5f',
  venue: '#f3e3e1', venueEdge: '#dcbcb8', park: '#dde8d4', roadEdge: '#e4d4c2', road: '#fffdf9', water: '#d6e7ef', rail: '#9a8f86',
  building: '#7d5a63', window: '#f8dfa8', red: '#b23a3a', blue: '#5d8fd0', card: '#fffdf9', cardEdge: '#e3cfc0'
};

const WALK_MAP_SHOP_KINDS = {
  cafe: { color: WALK_MAP_COLORS.gold, icon: 'cafe', name: 'カフェ', legend: 'カフェ' },
  dinner: { color: WALK_MAP_COLORS.berry, icon: 'dinner', name: '夕食', legend: '夕食' }
};

function collectMapShops(scope, config) {
  const groups = new Map();
  scope.querySelectorAll('[data-map-kind]').forEach(card => {
    const kind = card.dataset.mapKind;
    if (!WALK_MAP_SHOP_KINDS[kind]) return;
    const placeKey = card.dataset.mapPlace;
    const place = placeKey ? config.places?.[placeKey] : null;
    const lat = Number(card.dataset.mapLat);
    const lng = Number(card.dataset.mapLng);
    const at = place ? place.at : (Number.isFinite(lat) && Number.isFinite(lng) && card.dataset.mapLat ? [lat, lng] : null);
    if (!at) {
      console.warn('walk-map: no position for', card.id || card);
      return;
    }
    const heading = card.querySelector('h3, h4');
    const name = card.dataset.mapLabel || (heading ? heading.textContent.trim() : '');
    const spot = placeKey || at.join(',');
    const key = `${kind}|${spot}`;
    if (!groups.has(key)) groups.set(key, { kind, at, spot, names: [] });
    groups.get(key).names.push(name);
  });
  const shops = [...groups.values()].map(group => {
    const count = group.names.length;
    const label = count > 2 ? `${WALK_MAP_SHOP_KINDS[group.kind].name}${count}店` : group.names.join('・');
    return { ...group, label };
  });
  // Cafes and restaurants in the same building sit side by side instead of on top of each other.
  shops.forEach(shop => {
    const together = shops.filter(other => other.spot === shop.spot);
    shop.shift = (together.indexOf(shop) - (together.length - 1) / 2) * 21;
    // A hotel's cafe and restaurant often share a name: label the pair once.
    if (together.indexOf(shop) > 0 && together.every(other => other.label === shop.label)) shop.label = '';
  });
  return shops;
}

function drawWalkMap(area, config, shops) {
  const C = WALK_MAP_COLORS;
  const [width, height] = config.size;
  const [[south, west], [north, east]] = config.bounds;
  const kx = Math.cos((south + north) / 2 * Math.PI / 180);
  const scale = Math.min(width / ((east - west) * kx), height / (north - south));
  const offsetX = (width - (east - west) * kx * scale) / 2;
  const offsetY = (height - (north - south) * scale) / 2;
  const resolve = point => (typeof point === 'string' ? config.places[point].at : point);
  const project = point => {
    const [lat, lng] = resolve(point);
    return [offsetX + (lng - west) * kx * scale, offsetY + (north - lat) * scale];
  };
  const id = name => `walk-map-${area}-${name}`;
  const esc = text => String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const f = n => Math.round(n * 10) / 10;
  const textWidth = (text, size) => [...text].reduce((sum, ch) => sum + (ch.charCodeAt(0) < 0x2000 ? .6 : 1) * size, 0);
  const pathOf = points => points.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join('');

  // Boxes already used, so labels can avoid them.
  const taken = [];
  const take = (x, y, w, h) => taken.push({ x, y, w, h });
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  function placeLabel(x, y, radius, text, size, radiusY = radius) {
    const w = textWidth(text, size);
    const h = size * 1.25;
    const candidates = [
      { x: x + radius + 3, y: y - h / 2, anchor: 'start' },
      { x: x - radius - 3 - w, y: y - h / 2, anchor: 'end' },
      { x: x - w / 2, y: y + radiusY + 2, anchor: 'middle' },
      { x: x - w / 2, y: y - radiusY - 2 - h, anchor: 'middle' },
      { x: x - radius, y: y + radiusY + 2, anchor: 'start' },
      { x: x + radius - w, y: y + radiusY + 2, anchor: 'end' },
      { x: x - radius, y: y - radiusY - 2 - h, anchor: 'start' },
      { x: x + radius - w, y: y - radiusY - 2 - h, anchor: 'end' }
    ].map(c => {
      const box = { x: c.x, y: c.y, w, h };
      const outside = box.x < 8 || box.y < 8 || box.x + w > width - 8 || box.y + h > height - 8;
      return { ...c, box, cost: (outside ? 1e6 : 0) + taken.reduce((sum, t) => sum + overlap(box, t), 0) };
    });
    const best = candidates.reduce((a, b) => (b.cost < a.cost ? b : a));
    taken.push(best.box);
    const tx = best.anchor === 'start' ? best.box.x : best.anchor === 'end' ? best.box.x + w : best.box.x + w / 2;
    return { x: f(tx), y: f(best.box.y + h / 2 + size * .36), anchor: best.anchor };
  }

  const icons = {
    cafe: (c = C.berry) => `<path d="M-5-3h9v3a4.5 4.5 0 0 1-9 0Z" fill="${c}"/><path d="M4-1.5h1.2a1.8 1.8 0 0 1 0 3.6H3.6M-6.5 5.5h12" fill="none" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>`,
    dinner: (c = C.berry) => `<path d="M-4-6v12M-6-6v3.5a2 2 0 0 0 4 0V-6M4 6V-6c-2.2 1-2.6 4-2.4 7H4" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>`,
    skate: (c = C.berry) => `<path d="M-5-6h4v4l5 2.2c1 .5 1.5 1.3 1.5 2.3V3H-5Z" fill="${c}"/><path d="M-6.5 6h12.5c1 0 1.6-.6 1.8-1.4" fill="none" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>`,
    lights: (c = C.amber) => `<path d="M0-7l2 4.6 5 .5-3.8 3.3 1.1 4.9L0 3.7-4.3 6.3l1.1-4.9L-7-1.9l5-.5Z" fill="${c}"/>`,
    'lights-blue': () => icons.lights(C.blue),
    market: (c = C.red) => `<rect x="-6" y="-2" width="12" height="8" rx="1" fill="${c}"/><rect x="-7" y="-5" width="14" height="3.5" rx="1" fill="${c}"/><path d="M0-5v11" stroke="${C.card}" stroke-width="1.6"/><path d="M0-5c-1.5-3-5-3-4.2-.6M0-5c1.5-3 5-3 4.2-.6" fill="none" stroke="${c}" stroke-width="1.3"/>`,
    tree: (c = C.green) => `<path d="M0-9l6 8h-3l5 6.5H-8L-3-1h-3Z" fill="${c}"/><rect x="-1.4" y="5.5" width="2.8" height="3" fill="${c}"/>`
  };
  const icon = (name, x, y, s = 1, color) => `<g transform="translate(${f(x)} ${f(y)})${s === 1 ? '' : ` scale(${s})`}">${icons[name](color)}</g>`;
  const text = (x, y, value, attrs = '') => `<text x="${f(x)}" y="${f(y)}" ${attrs}>${esc(value)}</text>`;

  const back = [];
  const front = [];
  const overlay = [];

  // Frame and snow.
  back.push(`<rect width="${width}" height="${height}" rx="18" fill="${C.paper}"/>`);
  let seed = [...area].reduce((s, ch) => s + ch.charCodeAt(0), 7);
  const random = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 14; i += 1) back.push(`<circle cx="${f(12 + random() * (width - 24))}" cy="${f(12 + random() * (height - 24))}" r="${f(.9 + random() * .8)}" fill="#e6dacb"/>`);
  const waterIndex = back.length;

  // Areas.
  (config.areas || []).forEach(item => {
    const points = item.points.map(project);
    const park = item.kind === 'park';
    back.push(`<path d="${pathOf(points)}Z" fill="${park ? C.park : C.venue}" ${park ? '' : `stroke="${C.venueEdge}" stroke-width="1.2"`} stroke-linejoin="round"/>`);
    if (item.label) {
      const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
      const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
      front.push(text(cx, cy + 3.5, item.label, `text-anchor="middle" font-size="10.5" fill="${C.greenText}"`));
      take(cx - textWidth(item.label, 10.5) / 2, cy - 6, textWidth(item.label, 10.5), 13);
    }
  });

  // Lines: rivers under everything, then streets (casing, surface, expressway dashes), then railways.
  const roads = (config.roads || []).map(road => ({ ...road, xy: road.points.map(project) }));
  const streets = roads.filter(road => !road.kind);
  roads.filter(road => road.kind === 'river').forEach(road => {
    back.splice(waterIndex, 0, `<path d="${pathOf(road.xy)}" fill="none" stroke="${C.water}" stroke-width="${road.width || 26}" stroke-linecap="round" stroke-linejoin="round"/>`);
  });
  streets.forEach(road => back.push(`<path d="${pathOf(road.xy)}" fill="none" stroke="${C.roadEdge}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>`));
  streets.forEach(road => back.push(`<path d="${pathOf(road.xy)}" fill="none" stroke="${C.road}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`));
  streets.filter(road => road.expressway).forEach(road => back.push(`<path d="${pathOf(road.xy)}" fill="none" stroke="#cdbfb1" stroke-width="2" stroke-dasharray="7 4"/>`));
  roads.filter(road => road.kind === 'rail').forEach(road => {
    back.push(`<path d="${pathOf(road.xy)}" fill="none" stroke="${C.rail}" stroke-width="4" stroke-linejoin="round"/><path d="${pathOf(road.xy)}" fill="none" stroke="${C.paper}" stroke-width="2" stroke-dasharray="6 6"/>`);
  });
  const visibleSegments = road => road.xy.slice(1).map((b, i) => {
    const a = road.xy[i];
    // Keep only the part inside the frame, so labels and lights stay visible.
    let t0 = 0;
    let t1 = 1;
    [[a[0], b[0], 10, width - 10], [a[1], b[1], 10, height - 10]].forEach(([p, q, lo, hi]) => {
      const d = q - p;
      if (Math.abs(d) < 1e-9) {
        if (p < lo || p > hi) t1 = -1;
        return;
      }
      const ta = (lo - p) / d;
      const tb = (hi - p) / d;
      t0 = Math.max(t0, Math.min(ta, tb));
      t1 = Math.min(t1, Math.max(ta, tb));
    });
    if (t1 <= t0) return null;
    const lerp = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return [lerp(t0), lerp(t1)];
  }).filter(Boolean);
  const pointAlong = (segments, fraction) => {
    const lengths = segments.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]));
    let rest = lengths.reduce((s, l) => s + l, 0) * fraction;
    for (let i = 0; i < segments.length; i += 1) {
      if (rest <= lengths[i] || i === segments.length - 1) {
        const [a, b] = segments[i];
        const t = lengths[i] ? Math.min(1, rest / lengths[i]) : 0;
        return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
      }
      rest -= lengths[i];
    }
    return null;
  };
  roads.forEach(road => {
    const segments = visibleSegments(road);
    if (!segments.length) return;
    if (road.lights) {
      const total = segments.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
      const count = Math.max(2, Math.floor(total / 16));
      for (let i = 0; i <= count; i += 1) {
        const p = pointAlong(segments, i / count);
        back.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="3" fill="#9cc8ff" filter="url(#${id('glow')})"/><circle cx="${f(p.x)}" cy="${f(p.y)}" r="1.3" fill="#fff"/>`);
      }
    }
    // Keep the whole name on the visible part of the road.
    const visibleLength = segments.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
    const half = (textWidth(road.name, 10) / 2 + 6) / visibleLength;
    const p = pointAlong(segments, Math.min(1 - half, Math.max(half, road.labelAt ?? .5)));
    let angle = p.angle;
    if (angle > Math.PI / 2) angle -= Math.PI;
    if (angle < -Math.PI / 2) angle += Math.PI;
    const offset = road.labelOffset || 0;
    const x = p.x - Math.sin(angle) * offset;
    const y = p.y + Math.cos(angle) * offset;
    const color = road.lights ? '#4f78a8' : road.kind === 'river' ? '#5b88a6' : road.kind === 'rail' ? '#7a6f66' : C.muted;
    const weight = road.lights || road.kind === 'river' ? ' font-weight="700"' : '';
    back.push(`<text transform="translate(${f(x)} ${f(y)}) rotate(${f(angle * 180 / Math.PI)})" y="3.5" text-anchor="middle" font-size="10" letter-spacing=".5" fill="${color}"${weight}>${esc(road.name)}</text>`);
  });

  // Routes.
  (config.routes || []).forEach(route => {
    const d = pathOf(route.points.map(project));
    if (route.style === 'main') back.push(`<path d="${d}" fill="none" stroke="${C.berry}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`);
    else back.push(`<path d="${d}" fill="none" stroke="${C.gold}" stroke-width="3" stroke-dasharray=".5 6" stroke-linecap="round" stroke-linejoin="round"/>`);
  });

  // Fixed furniture first, so labels avoid it: title, compass, cards, legend, badges, walking time.
  const title = config.title || '';
  overlay.push(`<g transform="translate(20 22)">
    <path d="M8 10c4-3 9-3 12 0c-2 0-2.6 2.6-1 4c-2.5-.4-3.6 1.8-2.4 3.6C13 16 10.2 13.7 8 10Z" fill="${C.green}"/>
    <path d="M8 10c-1 4.6-.4 9.8 2.6 12.6c0-2 2.6-2.8 4-1.4c-.6-2.5 1.4-3.8 3.4-2.8C16.8 15.2 12.5 11.4 8 10Z" fill="#3c7055"/>
    <path d="M8 10c-4-3-9-2.6-12 .4c2 0 2.4 2.6.8 4c2.5-.3 3.4 2 2.2 3.6C2.8 16 5.8 13.6 8 10Z" fill="#3c7055"/>
    <circle cx="6" cy="9" r="2.8" fill="${C.red}"/><circle cx="10.5" cy="7.5" r="2.5" fill="#c94b44"/>
    ${text(28, 16, title, `style="font-family: var(--serif)" font-size="19" font-weight="600" fill="${C.berry}"`)}
    ${config.subtitle ? text(29, 33, config.subtitle, `font-size="10" letter-spacing="1.5" fill="${C.gold}"`) : ''}
  </g>`);
  const titleWidth = Math.max(textWidth(title, 19), config.subtitle ? textWidth(config.subtitle, 11.5) : 0);
  take(14, 14, 34 + titleWidth, 46);
  const compassX = f(Math.min(width - 24, 58 + titleWidth));
  overlay.push(`<g transform="translate(${compassX} 38)"><path d="M0-13L4.5 1H-4.5Z" fill="${C.berry}"/><path d="M0 13L4.5 1H-4.5Z" fill="#d6c4b2"/>${text(0, -16, 'N', `text-anchor="middle" font-size="10" font-weight="700" fill="${C.berry}"`)}</g>`);
  take(compassX - 8, 14, 16, 40);

  const badge = (x, y, number, r = 13) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${C.berry}" stroke="${C.paper}" stroke-width="3"/>${text(x, y + r * .38, number, `text-anchor="middle" font-size="${f(r * 1.08)}" font-weight="700" fill="#fff"`)}`;

  (config.cards || []).forEach(card => {
    const rowHeight = 23;
    const top = card.time ? 50 : 34;
    const h = top + card.rows.length * rowHeight + 2;
    const parts = [`<rect width="${card.width}" height="${h}" rx="10" fill="${C.card}" stroke="${C.cardEdge}"/>`];
    parts.push(badge(18, 18, card.number, 10.5));
    parts.push(text(34, 23, card.title, `font-size="14" font-weight="700" fill="${C.ink}"`));
    if (card.time) parts.push(text(14, 42, card.time, `font-size="12" font-weight="700" fill="${C.gold}"`));
    card.rows.forEach((row, i) => {
      const y = top + i * rowHeight + 10;
      parts.push(icon(row.icon, 19, y));
      parts.push(text(33, y + 4.5, row.text, `font-size="13" fill="${C.text}"`));
      if (row.time) parts.push(text(card.width - 10, y + 4.5, row.time, `text-anchor="end" font-size="12" font-weight="700" fill="${C.gold}"`));
    });
    overlay.push(`<g transform="translate(${card.x} ${card.y})">${parts.join('')}</g>`);
    take(card.x, card.y, card.width, h);
  });

  if (config.legend) {
    const kinds = [...new Set(shops.map(s => s.kind))];
    const parts = [];
    let x = 0;
    kinds.forEach(kind => {
      const info = WALK_MAP_SHOP_KINDS[kind];
      parts.push(`<circle cx="${x + 9}" cy="0" r="8.5" fill="${info.color}" stroke="${C.paper}" stroke-width="2"/>${icon(info.icon, x + 9, 0, .72, '#fff')}`);
      let labelX = x + 22;
      if (kind === 'dinner' && config.legend.dinnerNumber) {
        parts.push(`<circle cx="${labelX + 7}" cy="0" r="7" fill="none" stroke="${C.berry}" stroke-width="1.2"/>${text(labelX + 7, 3.8, config.legend.dinnerNumber, `text-anchor="middle" font-size="10" font-weight="700" fill="${C.berry}"`)}`);
        labelX += 18;
      }
      parts.push(text(labelX, 4.5, info.legend, `font-size="11.5" fill="${C.text}"`));
      x = labelX + textWidth(info.legend, 11.5) + 12;
    });
    overlay.push(`<g transform="translate(${config.legend.x} ${config.legend.y})">${parts.join('')}</g>`);
    take(config.legend.x, config.legend.y - 10, x, 20);
  }

  (config.stops || []).forEach(stop => {
    const [x, y] = project(stop.at);
    overlay.push(badge(x, y, stop.number));
    take(x - 15, y - 15, 30, 30);
  });

  if (config.walkTime) {
    const [x, y] = project(config.walkTime.at);
    const w = textWidth(config.walkTime.text, 12.5) + 20;
    overlay.push(`<rect x="${f(x - w / 2)}" y="${f(y - 11)}" width="${f(w)}" height="22" rx="11" fill="${C.berry}"/>${text(x, y + 4.5, config.walkTime.text, `text-anchor="middle" font-size="12.5" font-weight="700" fill="${C.paper}"`)}`);
    take(x - w / 2, y - 11, w, 22);
  }

  // Landmarks: a station dot, buildings, and off-map directions such as Tokyo Tower.
  const labels = [];
  (config.landmarks || []).forEach(mark => {
    let [x, y] = project(mark.at);
    let label = mark.label;
    const margin = 30;
    if (x < margin || x > width - margin || y < margin || y > height - margin) {
      // Off the map: show it at the edge, in its direction from the map's centre.
      const cx = width / 2;
      const cy = height / 2;
      const dx = x - cx;
      const dy = y - cy;
      const t = Math.min(
        dx ? (dx > 0 ? width - margin - cx : margin - cx) / dx : Infinity,
        dy ? (dy > 0 ? height - margin - cy : margin - cy) / dy : Infinity
      );
      x = cx + dx * t;
      y = cy + dy * t;
      label += '方面';
    }
    if (mark.kind === 'station') {
      front.push(`<circle cx="${f(x)}" cy="${f(y)}" r="6.5" fill="#4f6f8f" stroke="${C.paper}" stroke-width="2"/>${text(x, y + 3.2, 'M', `text-anchor="middle" font-size="8.5" font-weight="700" fill="#fff"`)}`);
      take(x - 8, y - 8, 16, 16);
      labels.push({ x, y, r: 8, label, size: 11, color: '#5c4a3f' });
    } else if (mark.kind === 'tokyo-tower') {
      front.push(`<g transform="translate(${f(x)} ${f(y)})"><path d="M0-24L2.6-7L5.5 7L9 16H4.6L1.8 8H-1.8L-4.6 16H-9L-5.5 7L-2.6-7Z" fill="#c8563f"/><path d="M-3.6-2H3.6M-5.6 7H5.6" stroke="${C.paper}" stroke-width="1.5"/></g>`);
      take(x - 10, y - 24, 20, 40);
      labels.push({ x, y: y - 4, r: 11, label, size: 10.5, color: C.muted });
    } else if (mark.kind === 'building') {
      front.push(`<g transform="translate(${f(x)} ${f(y)})"><rect x="-8" y="-20" width="16" height="40" rx="2.5" fill="${C.building}"/>${[-15, -8, -1, 6, 13].map((wy, i) => `<rect x="${i % 2 ? 1.5 : -4.5}" y="${wy}" width="3" height="3" fill="${C.window}"/>`).join('')}</g>`);
      take(x - 9, y - 21, 18, 42);
      labels.push({ x, y, r: 10, ry: 21, label, size: 10.5, color: C.building });
    }
  });

  (config.spots || []).forEach(spot => {
    const [x, y] = project(spot.at);
    front.push(icon(spot.kind, x, y, 1.1));
    take(x - 8, y - 9, 16, 18);
    if (spot.label) labels.push({ x, y, r: 9, label: spot.label, size: 10.5, color: spot.kind === 'market' ? C.red : C.building });
  });

  shops.forEach(shop => {
    const info = WALK_MAP_SHOP_KINDS[shop.kind];
    const [baseX, y] = project(shop.at);
    const x = baseX + shop.shift;
    front.push(`<circle cx="${f(x)}" cy="${f(y)}" r="9" fill="${info.color}" stroke="${C.paper}" stroke-width="2"/>${icon(info.icon, x, y, .75, '#fff')}`);
    take(x - 10, y - 10, 20, 20);
    if (shop.label) labels.push({ x, y, r: 10, label: shop.label, size: 11, color: info.color, weight: 700 });
  });

  labels.forEach(item => {
    const p = placeLabel(item.x, item.y, item.r, item.label, item.size, item.ry);
    front.push(`<text x="${p.x}" y="${p.y}" text-anchor="${p.anchor}" font-size="${item.size}" fill="${item.color}"${item.weight ? ` font-weight="${item.weight}"` : ''} paint-order="stroke" stroke="${C.paper}" stroke-width="3" stroke-linejoin="round">${esc(item.label)}</text>`);
  });

  const names = shops.flatMap(s => s.names).join('、');
  const description = `${config.description || ''}${names ? `地図上の候補：${names}。` : ''}縮尺不同。`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'walk-map-svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-labelledby', `${id('title')} ${id('desc')}`);
  svg.innerHTML = `<title id="${id('title')}">${esc(title)}</title><desc id="${id('desc')}">${esc(description)}</desc>
    <defs><filter id="${id('glow')}" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="1.8"/></filter>
    <clipPath id="${id('clip')}"><rect width="${width}" height="${height}" rx="18"/></clipPath></defs>
    <g clip-path="url(#${id('clip')})">${back.join('')}</g>
    <rect x="6" y="6" width="${width - 12}" height="${height - 12}" rx="14" fill="none" stroke="${C.frame}" stroke-dasharray="1.5 5" stroke-linecap="round"/>
    ${front.join('')}${overlay.join('')}`;
  return svg;
}
