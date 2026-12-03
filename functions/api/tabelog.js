// Cloudflare Pages Function for /api/tabelog (the day builder's Tabelog link bubbles).
import { handleTabelog } from '../../worker.js';

export const onRequest = ({ request, env }) => handleTabelog(request, env);
