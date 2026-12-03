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

// Stops are shown by start time. Equal times keep their saved order.
export function orderScheduleStops(stops) {
  return stops.map((stop, index) => ({ stop, index }))
    .sort((left, right) => left.stop.time.localeCompare(right.stop.time) || left.index - right.index)
    .map(entry => entry.stop);
}
