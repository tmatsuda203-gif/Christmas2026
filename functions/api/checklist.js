// Cloudflare Pages Function for /api/checklist. The KV binding CHECKS is set in the Pages dashboard.
import { handleChecklist } from '../../worker.js';

export const onRequest = ({ request, env }) => handleChecklist(request, env);
