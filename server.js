import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const MAX_FILE = (Number(process.env.MAX_MB) || 2048) * 1024 * 1024;
const TTL = (Number(process.env.TTL_MIN) || 0) * 60 * 1000; // 0 = keep for the whole session
const EMPTY_TTL = (Number(process.env.EMPTY_MIN) || 10) * 60 * 1000; // session ends when nobody has been in the room this long
const MAX_TEXTS = 300;
const UPLOADS = path.join(os.tmpdir(), 'drop-uploads');

fs.rmSync(UPLOADS, { recursive: true, force: true });
fs.mkdirSync(UPLOADS, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};

/* ---------- version: changes whenever any public file changes ---------- */
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}
function version() {
  const h = crypto.createHash('sha1');
  for (const f of walk(PUBLIC).sort()) {
    const s = fs.statSync(f);
    h.update(f + s.size + s.mtimeMs);
  }
  return h.digest('hex').slice(0, 10);
}

/* ---------- LAN addresses ---------- */
function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list || [])
      if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  const rank = (a) => (a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a) ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b));
}

/* ---------- rooms ---------- */
const rooms = new Map(); // code -> { peers: Map<id, {ws, name, did}>, items: [], emptyAt }
const ROOM_RE = /^[a-z0-9]{4,16}$/;
const room = (code) => {
  if (!rooms.has(code)) rooms.set(code, { peers: new Map(), items: [], emptyAt: Date.now() });
  return rooms.get(code);
};
const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
const broadcast = (r, msg, exceptId) => {
  for (const [id, p] of r.peers) if (id !== exceptId) send(p.ws, msg);
};
const dropItem = (r, id) => {
  const i = r.items.findIndex((x) => x.id === id);
  if (i < 0) return;
  const [it] = r.items.splice(i, 1);
  if (it.kind === 'file') { fileIndex.delete(it.id); fs.rm(path.join(UPLOADS, it.id), () => {}); }
  broadcast(r, { t: 'del', id });
};
const pushItem = (r, item) => {
  r.items.push(item);
  if (item.kind === 'text') {
    const texts = r.items.filter((x) => x.kind === 'text');
    if (texts.length > MAX_TEXTS) dropItem(r, texts[0].id);
  }
  broadcast(r, { t: 'item', item });
};
const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || 'Device';
setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    if (TTL) for (const it of [...r.items]) if (now - it.at > TTL) dropItem(r, it.id);
    // the session is over once the room has stood empty for a while: wipe its files too
    if (!r.peers.size && now - r.emptyAt > EMPTY_TTL) { for (const it of [...r.items]) dropItem(r, it.id); rooms.delete(code); }
  }
}, 30_000).unref();

const fileIndex = new Map(); // id -> { room, name, type, size }

/* ---------- http ---------- */
const noStore = { 'Cache-Control': 'no-store, max-age=0' };

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json', ...noStore });
    return res.end(JSON.stringify({ version: version(), addresses: lanAddresses(), port: PORT }));
  }

  if (p === '/qr.svg') {
    const text = (url.searchParams.get('t') || '').slice(0, 300);
    const svg = await QRCode.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', ...noStore });
    return res.end(svg);
  }

  if (p === '/upload' && req.method === 'POST') {
    const code = url.searchParams.get('room') || '';
    const r = rooms.get(code);
    const peer = r?.peers.get(url.searchParams.get('from') || '');
    if (!r || !ROOM_RE.test(code)) { res.writeHead(404); return res.end(); }
    const size = Number(req.headers['content-length'] || 0);
    if (size > MAX_FILE) { res.writeHead(413); return res.end('too large'); }
    const id = crypto.randomBytes(12).toString('hex');
    const name = (url.searchParams.get('name') || 'file').replace(/[\\/\0]/g, '_').slice(0, 200);
    const type = (url.searchParams.get('type') || 'application/octet-stream').slice(0, 100);
    const file = path.join(UPLOADS, id);
    try {
      await pipeline(req, fs.createWriteStream(file));
    } catch {
      fs.rm(file, () => {});
      res.writeHead(499); return res.end();
    }
    const real = fs.statSync(file).size;
    fileIndex.set(id, { room: code, name, type, size: real });
    pushItem(r, { id, kind: 'file', name, type, size: real, did: peer?.did || '', by: peer?.name || 'Device', at: Date.now() });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ id }));
  }

  if (p.startsWith('/f/')) {
    const id = p.slice(3);
    const meta = fileIndex.get(id);
    const file = path.join(UPLOADS, id);
    if (!meta || !/^[a-f0-9]{24}$/.test(id) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    const inline = /^(image\/(png|jpe?g|gif|webp|avif)|video\/|audio\/)/.test(meta.type) && !url.searchParams.has('dl');
    const stat = fs.statSync(file);
    const headers = {
      'Content-Type': meta.type,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(meta.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
      'Accept-Ranges': 'bytes',
      ...noStore,
    };
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range) {
      let start = range[1] === '' ? stat.size - Number(range[2]) : Number(range[1]);
      let end = range[1] === '' || range[2] === '' ? stat.size - 1 : Number(range[2]);
      end = Math.min(end, stat.size - 1);
      if (start > end || start < 0) { res.writeHead(416); return res.end(); }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, 'Content-Length': stat.size });
    return fs.createReadStream(file).pipe(res);
  }

  /* static */
  let rel = p === '/' ? '/index.html' : p;
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('not found');
  }
  const ext = path.extname(file);
  let body = fs.readFileSync(file);
  if (ext === '.html') body = Buffer.from(body.toString().replaceAll('__VERSION__', version()));
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', ...noStore });
  res.end(body);
}

const certDir = path.join(ROOT, 'certs');
const useTls = fs.existsSync(path.join(certDir, 'cert.pem')) && fs.existsSync(path.join(certDir, 'key.pem'));
const onRequest = (req, res) => handle(req, res).catch((e) => { console.error(e); res.headersSent || res.writeHead(500); res.end(); });
const server = useTls
  ? https.createServer({ cert: fs.readFileSync(path.join(certDir, 'cert.pem')), key: fs.readFileSync(path.join(certDir, 'key.pem')) }, onRequest)
  : http.createServer(onRequest);

/* ---------- websocket ---------- */
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 * 1024 });

wss.on('connection', (ws) => {
  let r = null, code = null, me = null;
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));

  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }

    if (m.t === 'join' && !r) {
      if (!ROOM_RE.test(m.room)) return ws.close();
      code = m.room; r = room(code);
      me = crypto.randomBytes(4).toString('hex');
      const name = cleanName(m.name);
      const did = String(m.did || '').replace(/[^a-z0-9]/gi, '').slice(0, 20);
      r.peers.set(me, { ws, name, did });
      send(ws, {
        t: 'hello', version: version(), you: me,
        peers: [...r.peers].map(([id, p]) => ({ id, name: p.name })),
        items: r.items,
      });
      broadcast(r, { t: 'peer+', peer: { id: me, name } }, me);
    } else if (!r) {
      return;
    } else if (m.t === 'text') {
      const text = String(m.text || '').slice(0, 100_000);
      if (!text.trim()) return;
      const p = r.peers.get(me);
      pushItem(r, { id: crypto.randomBytes(8).toString('hex'), kind: 'text', text, did: p.did, by: p.name, at: Date.now() });
    } else if (m.t === 'name') {
      const p = r.peers.get(me);
      p.name = cleanName(m.name);
      broadcast(r, { t: 'peer~', id: me, name: p.name }, me);
    } else if (m.t === 'del') {
      dropItem(r, String(m.id));
    }
  });

  ws.on('close', () => {
    if (!r) return;
    r.peers.delete(me);
    if (!r.peers.size) r.emptyAt = Date.now();
    broadcast(r, { t: 'peer-', id: me });
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 25_000).unref();

server.listen(PORT, '0.0.0.0', () => {
  const proto = useTls ? 'https' : 'http';
  console.log(`\n  drop  ·  v${version()}\n`);
  console.log(`  ამ კომპიუტერზე:  ${proto}://localhost:${PORT}`);
  for (const a of lanAddresses()) console.log(`  ქსელში:          ${proto}://${a}:${PORT}`);
  console.log('');
});
