// Cloudflare Pages Function for /api/checks. The KV binding CHECKS is set in the Pages dashboard.
import { handleChecks } from '../../worker.js';

export const onRequest = ({ request, env }) => handleChecks(request, env, new URL(request.url));
