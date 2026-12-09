// Local-only preview. Secrets and shared edits live in this process and disappear on exit.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto, randomBytes } = require('node:crypto');
const { createModuleLoader } = require('./module_harness.cjs');
const root = path.join(__dirname, '..');
const publicDir = path.join(root, 'public');
const load = createModuleLoader(vm.createContext({ Request, Response, Headers, URL, URLSearchParams,
  TextEncoder, TextDecoder, crypto: webcrypto, Date, setTimeout, clearTimeout }));
const { default: worker } = load(path.join(root, 'worker.js'));
const password = `preview-${randomBytes(6).toString('hex')}`;
const values = new Map();
const { DayPlansStore } = load(path.join(root, 'server/day-plans/day-plans-object.js'));
const env = {
  SITE_PASSWORD: password,
  SESSION_SECRET: randomBytes(32).toString('hex'),
  CHECKS: {
    async get(key, format) { const value = values.get(key); return value && format === 'json' ? JSON.parse(value) : value ?? null; },
    async put(key, value) { values.set(key, value); }
  },
  ASSETS: { async fetch(request) {
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url).pathname); } catch { return new Response(null, { status: 400 }); }
    if (pathname === '/') pathname = '/index.html';
    if (pathname === '/login') pathname = '/login.html';
    if (pathname === '/morning') pathname = '/morning.html';
    const file = path.resolve(publicDir, '.' + pathname);
    if (!file.startsWith(publicDir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response('Not found', { status: 404 });
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
    return new Response(request.method === 'HEAD' ? null : fs.readFileSync(file), { headers: { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' } });
  } }
};
// Match the production atomic adapter, using process-local storage in this preview.
const documents = new Map();
let transactions = Promise.resolve();
const storage = {
  get: async key => structuredClone(documents.get(key)),
  put: async (key, value) => documents.set(key, structuredClone(value)),
  transaction(work) {
    const result = transactions.then(() => work(storage));
    transactions = result.catch(() => {});
    return result;
  }
};
const dayPlans = new DayPlansStore({ storage, blockConcurrencyWhile: work => work() }, env);
env.DAY_PLANS_STORE = { idFromName: name => name, get: () => dayPlans };
const port = Number(process.argv[2] || 8001);
const server = http.createServer(async (incoming, outgoing) => {
  try {
    const chunks = []; let length = 0;
    for await (const chunk of incoming) {
      length += chunk.length;
      if (length > 65536) { outgoing.writeHead(413); outgoing.end(); return; }
      chunks.push(chunk);
    }
    const headers = new Headers(incoming.headers);
    headers.set('CF-Connecting-IP', incoming.socket.remoteAddress);
    const options = { method: incoming.method, headers };
    if (!['GET', 'HEAD'].includes(incoming.method)) options.body = Buffer.concat(chunks);
    const request = new Request(`http://127.0.0.1:${port}${incoming.url}`, options);
    const response = await worker.fetch(request, env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error.message);
    outgoing.writeHead(500); outgoing.end('Preview error');
  }
});
server.on('error', error => console.error(`Preview could not start: ${error.message}`));
server.listen(port, '127.0.0.1', () => {
  console.log(`Auth preview: http://127.0.0.1:${port}/`);
  console.log(`Preview-only password: ${password}`);
});
