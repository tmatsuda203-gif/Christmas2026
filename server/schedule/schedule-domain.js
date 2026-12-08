import {
  SCHEDULE_AREAS, SCHEDULE_ICONS, SCHEDULE_MAX_STOPS, cleanScheduleLabel, cleanScheduleStop,
  orderScheduleStops, validScheduleTime
} from '../../public/js/shared/schedule-rules.js';

// The saved document maps an area panel ID to its stops: { [area]: stop[] }.
export function buildScheduleSeed(input) {
  const seen = new Set();
  const stops = [];
  for (const raw of Array.isArray(input) ? input.slice(0, SCHEDULE_MAX_STOPS) : []) {
    const stop = cleanScheduleStop(raw);
    if (!stop || seen.has(stop.id)) continue;
    seen.add(stop.id);
    stops.push(stop);
  }
  return orderScheduleStops(stops);
}

// newId is generated before a storage transaction, which may retry this transform.
export function applyScheduleOperation(current, operation, { newId }) {
  const areas = current ?? {};
  const area = operation?.area;
  const invalid = error => ({ status: 400, error, areas });
  if (!SCHEDULE_AREAS.includes(area)) return invalid('unknown area');
  const unchanged = () => ({ status: 200, areas, changed: false });
  const save = stops => ({ status: 200, areas: { ...areas, [area]: orderScheduleStops(stops) }, changed: true });
  if (operation.op === 'seed') {
    // The first visitor's page markup becomes the shared schedule. Later seeds never overwrite it.
    if (Array.isArray(areas[area])) return unchanged();
    return save(buildScheduleSeed(operation.stops));
  }
  const stops = areas[area];
  if (!Array.isArray(stops)) return { status: 409, error: 'schedule is not seeded yet', areas };
  const index = stops.findIndex(stop => stop.id === operation.id);
  const fields = () => {
    const label = cleanScheduleLabel(operation.label);
    if (!label || !validScheduleTime(operation.time) || !SCHEDULE_ICONS.includes(operation.icon)) return null;
    return { time: operation.time, label, icon: operation.icon };
  };
  switch (operation.op) {
    case 'add': {
      const values = fields();
      if (!values) return invalid('expected { area, time, label, icon }');
      if (stops.length >= SCHEDULE_MAX_STOPS) return invalid('too many stops');
      return save([...stops, { id: newId(area), ...values }]);
    }
    case 'edit': {
      const values = fields();
      if (!values) return invalid('expected { area, id, time, label, icon }');
      if (index < 0) return { status: 404, error: 'stop not found', areas };
      return save(stops.map((stop, position) => position === index ? { ...stop, ...values } : stop));
    }
    case 'delete':
      if (index < 0) return unchanged();
      return save(stops.filter((_stop, position) => position !== index));
    default:
      return invalid('unknown op');
  }
}
