import { ChecklistStore } from './server/checklist/checklist-object.js';
export { ChecklistStore };

// Durable Object host only. The public API remains the Pages /api/checklist route.
export default { fetch: () => new Response(null, { status: 404 }) };
