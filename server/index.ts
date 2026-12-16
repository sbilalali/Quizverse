import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';

const root = path.resolve(import.meta.dirname, '..'); process.chdir(root);
if (existsSync('.env')) process.loadEnvFile('.env');
const dev = process.argv.includes('--dev'), PORT = Number(process.env.PORT ?? 8787), HOST = process.env.HOST ?? (dev ? '127.0.0.1' : '0.0.0.0');

const { UPLOADS, sessionUser } = await import('./db.ts');
const { seed } = await import('./seed.ts'); seed();
const { handleApi, readToken, sameOrigin } = await import('./api.ts');
const { handleMessage, hub } = await import('./rooms.ts');

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.json': 'application/json' };
const dist = path.join(root, 'dist');
const vite = dev ? await (await import('vite')).createServer({ root, appType: 'spa', server: { middlewareMode: true, hmr: { port: PORT + 1, host: '127.0.0.1' }, watch: { ignored: ['**/data/**'] } } }) : null;
if (!dev && !existsSync(dist)) { console.error('Run "npm run build" first.'); process.exit(1); }

const server = createServer((req, res) => {
  let url: URL; try { url = new URL(req.url ?? '/', 'http://x'); decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin');
  if (url.pathname.startsWith('/api/')) { void handleApi(req, res, url); return; }
  const file = (base: string, rel: string, cache: string) => {
    const f = path.join(base, rel); if (!f.startsWith(base + path.sep) || !existsSync(f) || !statSync(f).isFile()) return false;
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'Cache-Control': cache }); createReadStream(f).pipe(res); return true;
  };
  const p = decodeURIComponent(url.pathname);
  if (p.startsWith('/uploads/')) { if (!file(UPLOADS, p.slice(9), 'public, max-age=31536000, immutable')) res.writeHead(404).end(); return; }
  if (vite) { vite.middlewares(req, res); return; }
  if (file(dist, p, p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')) return;
  if (path.extname(p)) { res.writeHead(404).end(); return; }
  res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); res.end(readFileSync(path.join(dist, 'index.html')));
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
server.on('upgrade', (req, socket, head) => {
  if (!req.url?.startsWith('/ws')) { socket.destroy(); return; }
  const uid = sameOrigin(req) ? sessionUser(readToken(req)) : undefined;
  if (!uid) { socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n'); return; }
  wss.handleUpgrade(req, socket, head, (ws) => {
    const c = { ws, uid, room: null, budget: 200, alive: true }; hub.add(c);
    ws.send(JSON.stringify({ t: 'hello', now: Date.now() }));
    ws.on('pong', () => { c.alive = true; }); ws.on('error', () => {}); ws.on('close', () => hub.remove(c));
    ws.on('message', (d) => { if (c.budget-- <= 0) return; let m: any; try { m = JSON.parse(String(d)); } catch { return; } if (m && typeof m === 'object' && hub.clients.get(uid)?.has(c)) handleMessage(c, m); });
  });
});
setInterval(() => { for (const s of hub.clients.values()) for (const c of s) c.budget = Math.min(200, c.budget + 80); }, 1000).unref();
setInterval(() => { for (const s of hub.clients.values()) for (const c of s) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 10_000).unref();

server.listen(PORT, HOST, () => {
  console.log(`QuizVerse is running at http://localhost:${PORT}`);
  if (HOST === '0.0.0.0') for (const l of Object.values(networkInterfaces())) for (const a of l ?? []) if (a.family === 'IPv4' && !a.internal) console.log(`  On your Wi-Fi: http://${a.address}:${PORT}`);
});
