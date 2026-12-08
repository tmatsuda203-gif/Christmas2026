// Cloudflare Pages Function for /api/tabelog (the day builder's stores made from a Tabelog link; the field is off for now: LINK_FIELD).
import { handleTabelog } from '../../worker.js';

export const onRequest = ({ request, env }) => handleTabelog(request, env);
