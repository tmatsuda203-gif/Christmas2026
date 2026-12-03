// Cloudflare Pages Function for /api/day-plans. It uses the same KV binding CHECKS as the checklist.
import { handleDayPlans } from '../../worker.js';

export const onRequest = ({ request, env }) => handleDayPlans(request, env);
