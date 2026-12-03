import { CHECKLIST_AREAS } from './checklist-rules.js';

// Shared by the browser editor and the /api/schedule server. No DOM, network or storage.
export const SCHEDULE_AREAS = CHECKLIST_AREAS.filter(area => area !== 'all');
export const SCHEDULE_ICONS = ['meeting', 'walk', 'train', 'car', 'skate', 'cafe', 'lights', 'dinner', 'clock', 'info'];
export const SCHEDULE_MAX_STOPS = 10;
export const SCHEDULE_MAX_LABEL = 12;

const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const ID = /^[a-z0-9-]{1,80}$/;

export function cleanScheduleLabel(value) {
  if (typeof value !== 'string') return '';
  const label = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return label.length <= SCHEDULE_MAX_LABEL ? label : '';
}

export function validScheduleTime(value) {
  return typeof value === 'string' && TIME.test(value);
}

// Returns a normalized stop, or null. target is the heading ID of the body section, if any.
export function cleanScheduleStop(raw) {
  const label = cleanScheduleLabel(raw?.label);
  if (!label || !ID.test(raw?.id) || !validScheduleTime(raw?.time) || !SCHEDULE_ICONS.includes(raw?.icon)) return null;
  const stop = { id: raw.id, time: raw.time, label, icon: raw.icon };
  if (raw.target !== undefined) {
    if (!ID.test(raw.target)) return null;
    stop.target = raw.target;
  }
  return stop;
}

// A transfer names its means of travel; anything else is shown as walking.
export function travelIcon(text) {
  if (/電車|地下鉄|メトロ|ゆりかもめ|モノレール|線/.test(text)) return 'train';
  if (/タクシー|車/.test(text)) return 'car';
  return 'walk';
}

// Schedules saved before walk/train/car existed used one 'transfer' arrow. Read them as the
// matching vehicle so old saved data and caches stay valid; the next write stores the new icon.
export function upgradeScheduleAreas(areas) {
  if (!areas || typeof areas !== 'object' || Array.isArray(areas)) return areas;
  return Object.fromEntries(Object.entries(areas).map(([area, stops]) => [area, Array.isArray(stops)
    ? stops.map(stop => stop?.icon === 'transfer' ? { ...stop, icon: travelIcon(String(stop.label ?? '')) } : stop)
    : stops]));
}

// Stops are shown by start time. Equal times keep their saved order.
export function orderScheduleStops(stops) {
  return stops.map((stop, index) => ({ stop, index }))
    .sort((left, right) => left.stop.time.localeCompare(right.stop.time) || left.index - right.index)
    .map(entry => entry.stop);
}
