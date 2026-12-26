import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { startNearby } from './nearby.js';
import { createAppControl } from './appctl.js';
import { createRadio } from './radio.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const SITE = path.join(ROOT, 'site'); // optional landing page: when present it is served at '/' and the app moves to '/chat'
const WEB = fs.existsSync(path.join(ROOT, 'web')) ? path.join(ROOT, 'web') : path.join(ROOT, 'p2p-version', 'public'); // serverless (P2P) version, served at /chatweb
const HAS_SITE = fs.existsSync(path.join(SITE, 'index.html'));
const PORT = Number(process.env.PORT) || 3000;
const MAX_FILE = (Number(process.env.MAX_MB) || 2048) * 1024 * 1024;
const TTL = (Number(process.env.TTL_MIN) || 0) * 60 * 1000; // 0 = keep for the whole session
const EMPTY_TTL = (Number(process.env.EMPTY_MIN) || 10) * 60 * 1000; // session ends when nobody has been in the room this long
const MAX_TEXTS = 300;
const SECURE_EMPTY = 10 * 60 * 1000; // an encrypted room is one-shot: gone 10 minutes after the last device leaves
const SECURE_RE = /^s[a-z0-9]{14}$/; // codes of end-to-end encrypted rooms (/secure)
const MAX_SECURE = 51 * 1024 * 1024; // 50 MB of file + a little room for the encryption overhead
// Limits that matter when the server is reachable from the internet (all overridable):
const MAX_ROOM = (Number(process.env.MAX_ROOM_MB) || 300) * 1024 * 1024; // all files of one open room together
const MAX_TOTAL = (Number(process.env.MAX_TOTAL_MB) || 10240) * 1024 * 1024; // all files together
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 500;
const JOINS_PER_MIN = Number(process.env.JOINS_PER_MIN) || 120; // per IP: makes guessing room codes pointless
const TRUST_PROXY = process.env.TRUST_PROXY === '1'; // behind Caddy/Render/nginx: take the client IP from X-Forwarded-For
const ipOf = (req) => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
const hits = new Map(); // ip -> [timestamps]
function tooMany(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  return list.length > JOINS_PER_MIN;
}
setInterval(() => { const now = Date.now(); for (const [ip, l] of hits) if (!l.some((t) => now - t < 60_000)) hits.delete(ip); }, 60_000).unref();
const UPLOADS = path.join(os.tmpdir(), 'drop-uploads');

fs.rmSync(UPLOADS, { recursive: true, force: true });
fs.mkdirSync(UPLOADS, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.json': 'application/json',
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
  const virtual = /vEthernet|virtual|vbox|vmware|hyper-v|wsl|docker|loopback|tailscale|zerotier|hamachi|vpn|tap|tun|bluetooth/i;
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces()))
    for (const i of list || [])
      if (i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')) out.push({ a: i.address, bad: virtual.test(name) || i.address.startsWith('192.168.56.') ? 1 : 0, wifi: /wi-?fi|wlan|wireless|ethernet|eth|en\d/i.test(name) ? 0 : 1 });
  const rank = (a) => (a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a) ? 2 : 3);
  return out.sort((x, y) => x.bad - y.bad || x.wifi - y.wifi || rank(x.a) - rank(y.a)).map((x) => x.a);
}

/* ---------- rooms ---------- */
const rooms = new Map(); // code -> { peers: Map<id, {ws, name, did}>, items: [], emptyAt }
const ROOM_RE = /^[a-z0-9]{4,16}$/;
const room = (code) => {
  if (!rooms.has(code)) rooms.set(code, { peers: new Map(), items: [], emptyAt: Date.now(), ownerKey: null, dids: new Set(), pending: new Map(), settings: { autoReturn: true, allowDelete: false, allowJoin: true, approval: false } });
  return rooms.get(code);
};
const closedRooms = new Map(); // code -> when the owner closed it (remembered a day, so late returners are told why)
const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
const broadcast = (r, msg, exceptId) => {
  for (const [id, p] of r.peers) if (id !== exceptId) send(p.ws, msg);
};
const broadcastOwner = (r, msg) => { for (const p of r.peers.values()) if (p.owner) send(p.ws, msg); };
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
    for (const [c, at] of closedRooms) if (now - at > Math.max(864e5, EMPTY_TTL)) closedRooms.delete(c);
    if (!r.peers.size && now - r.emptyAt > (SECURE_RE.test(code) ? SECURE_EMPTY : EMPTY_TTL)) { for (const it of [...r.items]) dropItem(r, it.id); rooms.delete(code); }
  }
}, 30_000).unref();

const fileIndex = new Map(); // id -> { room, name, type, size }

/* ---------- http ---------- */
const noStore = { 'Cache-Control': 'no-store, max-age=0' };

const nearby = (!TRUST_PROXY && process.env.NEARBY !== '0')
  ? await startNearby({ dataDir: process.env.NEARBY_DIR || path.join(os.homedir(), '.drop'), version: version() }).catch((e) => { console.error('  nearby is off:', e.message); return null; })
  : null;

const quit = () => { try { nearby?.stop(); } catch {} setTimeout(() => process.exit(0), 300); };
const appctl = TRUST_PROXY ? null : createAppControl({ root: ROOT, dataDir: process.env.NEARBY_DIR || path.join(os.homedir(), '.drop'), onQuit: quit });

let lastRemote = 0; // when a request last arrived from another device (only the time is kept, never the address)
async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  { const ra = String(req.socket.remoteAddress || ''); if (ra && !/^(::1|127\.|::ffff:127\.)/.test(ra) && p !== '/api/info') lastRemote = Date.now(); }

  // lets start.bat replace an old copy after an update: only from this very computer, only with a header a web page cannot add
  if (p === '/api/quit' && req.method === 'POST' && /^(::1|127\.|::ffff:127\.)/.test(String(req.socket.remoteAddress)) && req.headers['x-drop'] === 'quit') { res.writeHead(200); res.end('bye'); return quit(); }
  if (nearby && await nearby.handleApi(req, res, url)) return;
  if (appctl && await appctl.handle(req, res, url)) return;
  if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }

  if (p === '/api/info') {
    // LAN addresses are only useful (and only shared) when the page is opened on this very computer
    const local = /^(localhost|127\.|\[::1\])/.test(String(req.headers.host || ''));
    res.writeHead(200, { 'Content-Type': 'application/json', ...noStore });
    return res.end(JSON.stringify({ version: version(), addresses: local ? lanAddresses() : [], port: PORT, reachedAgo: local && lastRemote ? Date.now() - lastRemote : null }));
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
    if (!r || !peer || !ROOM_RE.test(code)) { res.writeHead(404); return res.end(); } // only devices that are in the room may upload
    const cap0 = SECURE_RE.test(code) ? MAX_SECURE : MAX_FILE; // encrypted rooms: smaller files (50 MB), the open chat: MAX_MB
    const size = Number(req.headers['content-length'] || 0);
    if (size > cap0) { res.writeHead(413); return res.end('too large'); }
    let used = 0; for (const f of fileIndex.values()) used += f.size;
    let inRoom = 0; for (const f of fileIndex.values()) if (f.room === code) inRoom += f.size;
    if (!SECURE_RE.test(code) && inRoom + size > MAX_ROOM) { res.writeHead(413, { 'X-Drop-Why': 'room-full' }); return res.end('room file total reached'); }
    if (used + size > MAX_TOTAL) { res.writeHead(507); return res.end('server storage is full'); }
    const id = crypto.randomBytes(12).toString('hex');
    const name = (url.searchParams.get('name') || 'file').replace(/[\\/\0]/g, '_').slice(0, 200);
    const type = (url.searchParams.get('type') || 'application/octet-stream').slice(0, 100);
    const file = path.join(UPLOADS, id);
    let got = 0, tooBig = false;
    const cap = new Transform({ transform(chunk, _e, cb) { got += chunk.length; if (got > cap0) { tooBig = true; return cb(new Error('too large')); } cb(null, chunk); } });
    try {
      await pipeline(req, cap, fs.createWriteStream(file)); // the cap also holds when the client sends no Content-Length
    } catch {
      fs.rm(file, () => {});
      res.writeHead(tooBig ? 413 : 499); return res.end();
    }
    const real = fs.statSync(file).size;
    fileIndex.set(id, { room: code, name, type, size: real });
    // encrypted rooms: the real name/type/size travel only inside this opaque, client-sealed blob
    const meta = /^e1:[A-Za-z0-9_-]{10,4000}$/.test(url.searchParams.get('meta') || '') ? url.searchParams.get('meta') : undefined;
    pushItem(r, { id, kind: 'file', name, type, size: real, ...(meta ? { meta } : {}), did: peer?.did || '', by: peer?.name || 'Device', at: Date.now() });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ id }));
  }

  if (p.startsWith('/f/')) {
    const id = p.slice(3);
    const meta = fileIndex.get(id);
    const file = path.join(UPLOADS, id);
    if (!meta || !/^[a-f0-9]{24}$/.test(id) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    const inline = /^(image\/(png|jpe?g|gif|webp|avif)|video\/|audio\/|application\/pdf)/.test(meta.type) && !url.searchParams.has('dl');
    const stat = fs.statSync(file);
    const headers = {
      'Content-Type': meta.type,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(meta.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': meta.type === 'application/pdf' ? "frame-ancestors 'self' http://localhost:* http://127.0.0.1:*" : 'sandbox',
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
  if (p === '/chat/') { res.writeHead(301, { Location: '/chat' + url.search }); return res.end(); }
  if (p === '/chatweb') { res.writeHead(301, { Location: '/chatweb/' + url.search }); return res.end(); }
  if (p === '/chatweb/lan.json' && !TRUST_PROXY) { res.writeHead(200, { 'Content-Type': 'application/json', ...noStore }); return res.end(JSON.stringify({ addresses: lanAddresses(), port: PORT })); }
  if (p.startsWith('/chatweb/') && fs.existsSync(WEB)) {
    let f = path.normalize(path.join(WEB, p.slice(8) === '/' ? '/index.html' : p.slice(8)));
    if (f.startsWith(WEB) && fs.existsSync(f) && fs.statSync(f).isFile()) {
      const x = path.extname(f);
      res.writeHead(200, { 'Content-Type': MIME[x] || 'application/octet-stream', ...noStore, 'X-Content-Type-Options': 'nosniff' });
      return fs.createReadStream(f).pipe(res);
    }
    res.writeHead(404); return res.end('not found');
  }
  const home = HAS_SITE ? SITE : PUBLIC;
  if (p === '/lang.js') { // every language file, Georgian (the fallback) first
    const dir = path.join(PUBLIC, 'lang');
    const names = fs.readdirSync(dir).filter((n) => n.endsWith('.js')).sort((a, b) => (b === 'ka.js') - (a === 'ka.js') || a.localeCompare(b));
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', ...noStore });
    return res.end(names.map((n) => fs.readFileSync(path.join(dir, n), 'utf8')).join('\n'));
  }
  let rel = (p === '/chat' || p === '/secure') ? '/index.html' : p === '/app' ? '/launcher.html' : p === '/hub' ? '/hub.html' : p === '/radio' ? '/radio.html' : p === '/nearby' ? '/nearby.html' : p === '/' ? '/index.html' : p;
  let root = (p === '/chat' || p === '/secure' || p === '/app' || p === '/hub' || p === '/nearby' || p === '/radio') ? PUBLIC : (p === '/' ? home : PUBLIC);
  let file = path.normalize(path.join(root, rel));
  const ok = (f, r) => f.startsWith(r) && fs.existsSync(f) && fs.statSync(f).isFile();
  if (!ok(file, root) && HAS_SITE) { root = SITE; file = path.normalize(path.join(SITE, rel)); } // landing assets: /img/*, /favicon.svg ...
  if (!ok(file, root)) { res.writeHead(404); return res.end('not found'); }
  const ext = path.extname(file);
  let body = fs.readFileSync(file);
  if (ext === '.html') body = Buffer.from(body.toString().replaceAll('__VERSION__', version()));
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream', ...noStore,
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    // the desktop app window shows /chat inside its own page (served from localhost); nobody else may frame it
    ...(p === '/chat' || p === '/secure' || p === '/radio' ? { 'Content-Security-Policy': "frame-ancestors 'self' http://localhost:* http://127.0.0.1:*" } : { 'X-Frame-Options': 'SAMEORIGIN' }),
  });
  res.end(body);
}

const certDir = path.join(ROOT, 'certs');
const useTls = fs.existsSync(path.join(certDir, 'cert.pem')) && fs.existsSync(path.join(certDir, 'key.pem'));
const onRequest = (req, res) => handle(req, res).catch((e) => { console.error(e); res.headersSent || res.writeHead(500); res.end(); });
const server = useTls
  ? https.createServer({ cert: fs.readFileSync(path.join(certDir, 'cert.pem')), key: fs.readFileSync(path.join(certDir, 'key.pem')) }, onRequest)
  : http.createServer(onRequest);

/* ---------- websocket ---------- */
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
const radio = createRadio({ tooMany, ipOf }); // walkie-talkie (/radio), see radio.js
server.on('upgrade', (req, socket, head) => {
  const path = String(req.url || '').split('?')[0];
  if (path === '/ws') return wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  if (path === '/radio-ws') return radio.upgrade(req, socket, head);
  socket.destroy();
});

wss.on('connection', (ws, req) => {
  { const ra = String(req.socket.remoteAddress || ''); if (ra && !/^(::1|127\.|::ffff:127\.)/.test(ra)) lastRemote = Date.now(); }
  let r = null, code = null, me = null, isOwner = false;
  const ip = ipOf(req);
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));

  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }

    if (m.t === 'join' && !r) {
      if (!ROOM_RE.test(m.room) || tooMany(ip)) return ws.close();
      const gone = (why) => { send(ws, { t: 'gone', why }); setTimeout(() => ws.close(), 100); };
      if (closedRooms.has(m.room)) return gone('closed');
      const existed = rooms.has(m.room);
      if (!existed && m.back) return gone('ended'); // a returning device never silently restarts a finished session
      if (!existed && rooms.size >= MAX_ROOMS) return ws.close();
      const key = String(m.key || '').replace(/[^a-z0-9]/gi, '').slice(0, 32);
      const did = String(m.did || '').replace(/[^a-z0-9]/gi, '').slice(0, 20);
      const rr = room(m.room);
      if (!rr.ownerKey && key.length >= 8) rr.ownerKey = key; // whoever opens the room first owns it; the key lets them keep it after a reload
      isOwner = !!key && key === rr.ownerKey;
      if (existed && !isOwner) {
        if (m.back && !rr.settings.autoReturn) return gone('noreturn');
        if (!rr.settings.allowJoin && !rr.dids.has(did)) return gone('locked');
      }
      const name = cleanName(m.name);
      const enter = () => {
        code = m.room; r = rr; const fresh = !r.dids.has(did); r.dids.add(did);
        me = crypto.randomBytes(4).toString('hex');
        r.peers.set(me, { ws, name, did, owner: isOwner });
        send(ws, {
          t: 'hello', version: version(), you: me, owner: isOwner, settings: r.settings,
          peers: [...r.peers].map(([id, p]) => ({ id, name: p.name, owner: p.owner })),
          items: r.items,
          asks: isOwner ? [...r.pending].map(([id, p]) => ({ id, name: p.name })) : [],
        });
        broadcast(r, { t: 'peer+', peer: { id: me, name, owner: isOwner } }, me);
        if (fresh && r.peers.size > 1) pushItem(r, { id: crypto.randomBytes(8).toString('hex'), kind: 'sys', text: name + ' შემოვიდა', did: '', by: name, at: Date.now() });
      };
      if (existed && !isOwner && rr.settings.approval && !rr.dids.has(did)) {
        // the owner must let a new device in; everyone else never sees the request
        const pid = crypto.randomBytes(4).toString('hex');
        const timer = setTimeout(() => { if (rr.pending.delete(pid)) { broadcastOwner(rr, { t: 'ask-', id: pid }); gone('timeout'); } }, 180_000);
        rr.pending.set(pid, { ws, name, enter, deny: () => gone('denied'), timer });
        ws.pendingOf = { rr, pid };
        send(ws, { t: 'wait' });
        broadcastOwner(rr, { t: 'ask', id: pid, name });
        return;
      }
      enter();
    } else if (!r) {
      return;
    } else if (m.t === 'text') {
      const raw = String(m.text || ''), text = raw.startsWith('e1:') ? raw.slice(0, 400_000) : raw.slice(0, 100_000); // e1: = sealed end to end, opaque to the server
      if (!text.trim()) return;
      const p = r.peers.get(me);
      pushItem(r, { id: crypto.randomBytes(8).toString('hex'), kind: 'text', text, did: p.did, by: p.name, at: Date.now() });
    } else if (m.t === 'name') {
      const p = r.peers.get(me);
      p.name = cleanName(m.name);
      broadcast(r, { t: 'peer~', id: me, name: p.name }, me);
    } else if (m.t === 'set') {
      if (!isOwner) return;
      for (const k of ['autoReturn', 'allowDelete', 'allowJoin', 'approval']) if (m.s && typeof m.s[k] === 'boolean') r.settings[k] = m.s[k];
      broadcast(r, { t: 'settings', settings: r.settings, by: r.peers.get(me)?.name || '' });
    } else if (m.t === 'allow') {
      if (!isOwner) return;
      const p = r.pending.get(String(m.id)); if (!p) return;
      r.pending.delete(String(m.id)); clearTimeout(p.timer);
      broadcastOwner(r, { t: 'ask-', id: String(m.id) });
      if (m.ok) p.enter(); else p.deny();
    } else if (m.t === 'close') {
      if (!isOwner) return;
      for (const it of [...r.items]) dropItem(r, it.id);
      broadcast(r, { t: 'gone', why: 'closed' });
      rooms.delete(code); closedRooms.set(code, Date.now());
      for (const p of r.peers.values()) setTimeout(() => p.ws.close(), 100);
    } else if (m.t === 'del') {
      // everyone may delete their own items; deleting someone else's needs the owner (or the owner's 'anyone can' switch)
      const target = r.items.find((x) => x.id === String(m.id));
      if (!target) return;
      if (!isOwner && !r.settings.allowDelete && target.did !== r.peers.get(me)?.did) return;
      dropItem(r, target.id);
    }
  });

  ws.on('close', () => {
    if (ws.pendingOf) { const { rr, pid } = ws.pendingOf; const p = rr.pending.get(pid); if (p) { clearTimeout(p.timer); rr.pending.delete(pid); broadcastOwner(rr, { t: 'ask-', id: pid }); } }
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
