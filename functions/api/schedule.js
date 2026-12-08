// Cloudflare Pages Function for /api/schedule. It uses the same KV binding CHECKS as the checklist.
import { handleSchedule } from '../../worker.js';

export const onRequest = ({ request, env }) => handleSchedule(request, env);
