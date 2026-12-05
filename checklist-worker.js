import { ChecklistStore } from './server/checklist/checklist-object.js';
export { ChecklistStore };
import { DayPlansStore } from './server/day-plans/day-plans-object.js';
export { DayPlansStore };

// Durable Object host only. The public API remains the Pages /api/checklist route.
export default { fetch: () => new Response(null, { status: 404 }) };
