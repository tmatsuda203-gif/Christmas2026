import { buildWalkMap, WALK_MAP_SHOP_KINDS } from './walk-map-layout.js';
import { WALK_MAPS } from './walk-maps.js';

// Draws each area's walking map from walk-maps.js and the shop cards' data-map-* attributes.
// Shop card attributes:
//   data-map-kind="cafe|dinner"            required to appear on the map
//   data-map-place="midtown"               a place key from walk-maps.js (shops in one building share it)
//   data-map-lat / data-map-lng            coordinates instead of a place key
//   data-map-label="短い名前"               optional; defaults to the card's heading
export function initializeWalkMaps(root = document) {
  root.querySelectorAll('section.walk-map').forEach(section => {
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
  const layout = buildWalkMap(area, config, shops);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'walk-map-svg');
  svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-labelledby', `${layout.titleId} ${layout.descriptionId}`);
  svg.innerHTML = layout.markup;
  return svg;
}
