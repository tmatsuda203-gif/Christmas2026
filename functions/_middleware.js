import { handleSiteAccess } from '../server/auth/access.js';

// Root middleware also guards static assets and the existing API functions.
export const onRequest = context => handleSiteAccess(context.request, context.env, () => context.next());
