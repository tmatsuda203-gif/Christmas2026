import { ChecklistStore } from './server/checklist/checklist-object.js';
export { ChecklistStore };
import { DayPlansStore } from './server/day-plans/day-plans-object.js';
export { DayPlansStore };

// Durable Object host only (ChecklistStore, DayPlansStore). The public APIs stay on the site's
// /api/checklist and /api/day-plans routes.
export default { fetch: () => new Response(null, { status: 404 }) };
