// Cloudflare Pages Function for /api/day-plans. DAY_PLANS_STORE owns shared updates; CHECKS is read only during migration.
import { handleDayPlans } from '../../worker.js';

export const onRequest = ({ request, env }) => handleDayPlans(request, env);
