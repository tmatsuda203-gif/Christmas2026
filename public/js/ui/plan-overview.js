// Read the existing itinerary and restaurant cards; keep their copy as the source of truth.
const ICONS = {
  meeting: '<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21Z"/><circle cx="12" cy="10.5" r="2.3"/>',
  skate: '<path d="M6 3.5h4.5v6l6.2 2.2a2.6 2.6 0 0 1 1.8 2.5V16H6Z"/><path d="M3.5 19.5h14.8a2.6 2.6 0 0 0 2.2-1.2"/><path d="M8.5 16v3.5M15.5 16v3.5"/>',
  transfer: '<path d="M4.5 12h14"/><path d="m13.5 6.5 5.5 5.5-5.5 5.5"/>',
  cafe: '<path d="M4.5 9.5h12v3.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5Z"/><path d="M16.5 11h1.3a2.4 2.4 0 0 1 0 4.8h-1.9"/><path d="M8.5 3.5c-.8 1 .8 1.8 0 3M12.5 3.5c-.8 1 .8 1.8 0 3"/>',
  lights: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="m18.5 15 .7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>',
  dinner: '<path d="M7.5 3.5h9l-.6 5a3.9 3.9 0 0 1-7.8 0Z"/><path d="M12 12.5v7M8.5 20h7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.2"/>'
};
const GLASS = '<path d="M2 1h8l-.5 4a3.5 3.5 0 0 1-2.75 3.05v5.35H9.2V15H2.8v-1.6h2.45V8.05A3.5 3.5 0 0 1 2.5 5Z"/>';

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
}

function hiddenText(text) {
  return node('span', 'plan-sr', text);
}

function icon(name) {
  const result = node('span', `plan-icon plan-icon-${name}`);
  result.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return result;
}

function phaseOf(heading) {
  if (heading.closest('.scene-night')) return 'night';
  if (heading.closest('.scene-sunset')) return 'sunset';
  return 'day';
}

function buildTimeline(panel, dinnerCount) {
  const overview = node('nav', 'plan-overview');
  const title = node('h2', 'plan-sr', '一日の流れ');
  title.setAttribute('id', `${panel.id}-plan-overview-title`);
  overview.setAttribute('aria-labelledby', title.id);
  overview.append(title);
  const stops = node('ol', 'plan-overview-stops');
  panel.querySelectorAll('h2').forEach(heading => {
    if (heading.closest('details')) return;
    const time = heading.parentElement.querySelector('time[datetime]');
    if (!time || !heading.id) return;
    let kind = 'transfer';
    let label = heading.textContent;
    if (heading.closest('.meeting')) [kind, label] = ['meeting', '集合'];
    else if (heading.closest('.skate-gallery')) [kind, label] = ['skate', 'スケート'];
    else if (heading.closest('.cafe-section')) [kind, label] = ['cafe', 'カフェ'];
    else if (heading.closest('[data-stage="lights"]')) [kind, label] = ['lights', 'イルミ'];
    else if (heading.closest('.dinner-stop')) [kind, label] = ['dinner', 'ディナー'];
    const link = node('a');
    link.setAttribute('href', `#${heading.id}`);
    link.setAttribute('data-phase', phaseOf(heading));
    const name = node('span', 'plan-overview-label', label);
    link.append(time.cloneNode(true), icon(kind), name);
    if (kind === 'dinner' && dinnerCount) {
      // The badge on the icon shows these are candidates without another line of copy.
      name.append(hiddenText('候補'));
      const badge = node('span', 'plan-overview-count', String(dinnerCount));
      badge.append(hiddenText('店'));
      link.append(badge);
    }
    // Native fragment links can focus the destination without adding it to Tab order.
    heading.setAttribute('tabindex', '-1');
    const stop = node('li');
    stop.append(link);
    stops.append(stop);
  });
  if (!stops.childElementCount) return null;
  stops.style.setProperty('--plan-count', String(stops.childElementCount));
  overview.append(stops);
  return overview;
}

function drinkMeter(card) {
  const score = Number(card.querySelector('.drink-meter')?.getAttribute('data-drink-score'));
  if (!Number.isInteger(score) || score < 1 || score > 5) return null;
  const meter = node('span', 'comparison-drink');
  meter.setAttribute('role', 'img');
  meter.setAttribute('aria-label', `お酒 5段階中${score}`);
  meter.innerHTML = Array.from({ length: 5 }, (_, index) => (
    `<svg${index < score ? ' class="is-filled"' : ''} viewBox="0 0 12 16" aria-hidden="true">${GLASS}</svg>`
  )).join('');
  return meter;
}

function buildComparison(panel, cards) {
  const comparison = node('details', 'dinner-comparison');
  const summary = node('summary');
  const comparisonTitle = `${panel.id}-dinner-comparison-title`;
  summary.setAttribute('id', comparisonTitle);
  const faces = node('span', 'comparison-faces');
  faces.setAttribute('aria-hidden', 'true');
  const label = node('span', 'comparison-summary-label');
  label.append(hiddenText('ディナー候補'), node('span', '', `${cards.length}店を比較`));
  summary.append(faces, label);
  comparison.append(summary);

  const list = node('ul', 'comparison-list');
  list.setAttribute('aria-labelledby', comparisonTitle);
  cards.forEach(card => {
    const name = card.querySelector('.store-actions')?.getAttribute('aria-label') || card.querySelector('h4').textContent;
    const photo = card.querySelector('.restaurant-photo img')?.getAttribute('src');
    const pick = card.querySelector('.pick-label');
    const item = node('li', pick ? 'comparison-store is-pick' : 'comparison-store');

    const link = node('a', 'comparison-link');
    link.setAttribute('href', `#${card.id}`);
    const thumb = node('span', 'comparison-thumb');
    thumb.setAttribute('aria-hidden', 'true');
    if (photo) {
      const image = node('img');
      image.setAttribute('src', photo);
      image.setAttribute('alt', '');
      image.setAttribute('loading', 'lazy');
      thumb.append(image);
      faces.append(image.cloneNode(true));
    }
    const heading = node('span', 'comparison-name');
    heading.append(node('strong', '', name));
    if (pick) heading.append(node('span', 'comparison-pick', pick.textContent));
    heading.append(node('span', 'comparison-place', card.querySelector('.restaurant-meta span')?.textContent));
    link.append(thumb, heading);

    const score = card.querySelector('.score');
    if (score) {
      const rating = node('span', 'comparison-score', score.textContent.replace('★', '').trim());
      rating.setAttribute('aria-label', score.getAttribute('aria-label') || '');
      rating.setAttribute('role', 'img');
      link.append(rating);
    }

    const facts = node('div', 'comparison-facts');
    const meter = drinkMeter(card);
    if (meter) facts.append(meter);
    const duration = node('span', 'comparison-duration');
    duration.append(icon('clock'), hiddenText('時間：'));
    const durationText = card.querySelector('.duration')?.textContent;
    if (durationText) duration.append(node('span', '', durationText));
    else {
      // Do not infer a time; keep the gap visible as a dash and readable as text.
      const gap = node('span', 'comparison-missing', '—');
      gap.setAttribute('aria-hidden', 'true');
      duration.append(gap, hiddenText('本文に記載なし'));
    }
    facts.append(duration);

    const status = card.querySelector('.xmas-status')?.textContent;
    const caution = card.querySelector('.course-caution')?.textContent;
    let course;
    if (caution) {
      course = node('details', 'comparison-course');
      const toggle = node('summary', 'comparison-status', status);
      toggle.append(icon('info'), hiddenText('予約条件'));
      course.append(toggle, node('p', 'comparison-caution', caution));
    } else {
      course = node('div', 'comparison-course');
      course.append(node('span', 'comparison-status', status));
    }

    card.setAttribute('tabindex', '-1');
    item.append(link, facts, course);
    list.append(item);
  });
  comparison.append(list);
  return comparison;
}

export function initializePlanOverview(panel) {
  const day = panel.querySelector('.scene-day .scene-inner');
  const dinner = panel.querySelector('.dinner-stop');
  if (!day || !dinner || panel.querySelector('.plan-overview')) return;

  const cards = [...dinner.querySelectorAll('article.restaurant')];
  const overview = buildTimeline(panel, cards.length);
  if (!overview) return;
  day.insertBefore(overview, day.children[0]);

  if (!cards.length) return;
  dinner.insertBefore(buildComparison(panel, cards), dinner.children[1]);
}
