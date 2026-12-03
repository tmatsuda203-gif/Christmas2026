import { cleanScheduleStop, orderScheduleStops } from '../shared/schedule-rules.js';

// Rules and projections only. No DOM, network, browser storage or timers.
export function validScheduleAreas(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).every(stops => Array.isArray(stops)
    && stops.every(stop => cleanScheduleStop(stop) !== null)
    && new Set(stops.map(stop => stop.id)).size === stops.length);
}

// Shows an unsent edit at once. An added stop keeps a temporary ID until the server replies.
export function applyScheduleEdit(stops, operation, tempId) {
  const values = { time: operation.time, label: operation.label, icon: operation.icon };
  if (operation.op === 'add') return orderScheduleStops([...stops, { id: tempId, ...values, pending: true }]);
  if (operation.op === 'edit') return orderScheduleStops(stops.map(stop => stop.id === operation.id ? { ...stop, ...values } : stop));
  if (operation.op === 'delete') return stops.filter(stop => stop.id !== operation.id);
  return stops;
}
