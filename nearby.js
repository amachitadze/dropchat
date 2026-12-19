// Nearby: computers on the same network find each other and exchange text and big files directly.
//  - Discovery: UDP broadcast "I am here" (only while "show my device" is ON). Listening is always on.
//  - Transport: HTTPS between the two drop servers. Each install has its own self-signed certificate; its
//    fingerprint travels in the announcement and the sender refuses to talk to a server with another fingerprint.
//  - Consent: nobody can send anything before the receiver pressed "Accept" for that device.
//  - Identity: both sides present their certificate (mutual TLS), so every request is tied to the key that was approved,
//    not to a name anybody could write in a header. A 6-digit code derived from both certificates is shown on both screens:
//    if the digits match, nobody sits in between. "Remember" keeps the certificate (trusted.json): next time no question is asked,
//    and a different certificate behind a known name is reported instead of accepted.
//  - The browser only ever talks to its own server on localhost (loopback + a header a web page cannot add).
import dgram from 'node:dgram';
import https from 'node:https';
import tls from 'node:tls';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import selfsigned from 'selfsigned';

const UDP_PORT = Number(process.env.NEARBY_UDP) || 41234;
const TCP_PORT = Number(process.env.NEARBY_TCP) || 41235;
const MAX_FILE = (Number(process.env.NEARBY_MAX_MB) || 2048) * 1024 * 1024;
const PEER_TTL = 9000;
const clean = (s, n = 40) => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
const rnd = (n = 10) => crypto.randomBytes(n).toString('hex');
const isLoop = (a) => /^(::1|127\.|::ffff:127\.)/.test(String(a || ''));

export async function startNearby({ dataDir, version = '' }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const downloads = process.env.NEARBY_DL || path.join(os.homedir(), 'Downloads', 'drop');

  /* ---------- identity ---------- */
  const idFile = path.join(dataDir, 'nearby.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(idFile, 'utf8')); } catch {}
  cfg.id ||= rnd(8);
  cfg.name ||= clean(os.hostname(), 30) || 'Computer';
  cfg.visible = cfg.visible === true; // off by default: nobody sees this computer until the owner turns it on
  const saveCfg = () => fs.writeFileSync(idFile, JSON.stringify(cfg));
  saveCfg();

  const certFile = path.join(dataDir, 'nearby-cert.json');
  let pem = null;
  try { pem = JSON.parse(fs.readFileSync(certFile, 'utf8')); } catch {}
  if (!pem?.cert || !pem?.private) {
    const g = await selfsigned.generate([{ name: 'commonName', value: 'drop-' + cfg.id }], { days: 3650, keySize: 2048, algorithm: 'sha256' });
    pem = { cert: g.cert, private: g.private };
    fs.writeFileSync(certFile, JSON.stringify(pem), { mode: 0o600 });
  }
  const fp = new crypto.X509Certificate(pem.cert).fingerprint256;

  const trustFile = path.join(dataDir, 'trusted.json');
  let trusted = {}; // peer id -> { name, fp, at }: computers that were verified once and chosen to be remembered
  try { trusted = JSON.parse(fs.readFileSync(trustFile, 'utf8')); } catch {}
  const saveTrust = () => fs.writeFileSync(trustFile, JSON.stringify(trusted), { mode: 0o600 });
  // both computers compute the same digits from the two certificates they actually saw; a man in the middle makes them differ
  const sas = (a, b) => {
    const [x, y] = [a, b].sort();
    const s = String(crypto.createHash('sha256').update('drop-sas|' + x + '|' + y).digest().readUInt32BE(0) % 1000000).padStart(6, '0');
    return s.slice(0, 3) + ' ' + s.slice(3);
  };

  /* ---------- state ---------- */
  const peers = new Map();      // id -> { id, name, os, ip, port, fp, seen }
  const approved = new Map();   // peers we may exchange data with (this session): id -> the certificate fingerprint that was approved
  const unread = new Map();     // peer id -> messages/files not looked at yet
  const chats = new Map();      // peerId -> [items]
  const pending = new Map();    // rid -> { rid, id, name, ip, at, decide(bool) }
  const files = new Map();      // item id -> absolute path (received files)
  const sse = new Set();
  const push = (e) => { const s = `data: ${JSON.stringify(e)}\n\n`; for (const r of sse) r.write(s); };
  const changed = (why) => push({ t: 'changed', why });
  const chat = (id) => { if (!chats.has(id)) chats.set(id, []); return chats.get(id); };
  const dropChat = (id) => { unread.delete(id); for (const it of chats.get(id) || []) if (it.kind === 'file') files.delete(it.id); chats.delete(id); approved.delete(id); };
  const addItem = (id, it) => { const c = chat(id); c.push(it); if (c.length > 500) c.shift(); changed('item'); return it; };

  /* ---------- discovery (UDP) ---------- */
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  let tcpPort = TCP_PORT;
  const hello = (extra = {}) => Buffer.from(JSON.stringify({ app: 'drop', v: 1, id: cfg.id, name: cfg.name, os: os.platform(), port: tcpPort, fp, ...extra }));
  function targets() {
    const out = new Set(['255.255.255.255']);
    for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      const ip = a.address.split('.').map(Number), mk = a.netmask.split('.').map(Number);
      out.add(ip.map((b, i) => (b & mk[i]) | (~mk[i] & 255)).join('.'));
    }
    return [...out];
  }
  const announce = (extra) => { if (!cfg.visible && !extra?.bye) return; const b = hello(extra); for (const t of targets()) sock.send(b, UDP_PORT, t, () => {}); };
  sock.on('error', (e) => console.error('  nearby (UDP):', e.message));
  sock.on('message', (msg, rinfo) => {
    let m; try { m = JSON.parse(msg); } catch { return; }
    if (m?.app !== 'drop' || m.v !== 1 || typeof m.id !== 'string' || m.id === cfg.id) return;
    if (m.bye) { if (peers.delete(m.id)) changed('peers'); return; }
    if (!/^[0-9A-F:]{95}$/i.test(String(m.fp)) || !(m.port > 0 && m.port < 65536)) return;
    const isNew = !peers.has(m.id);
    const prev = peers.get(m.id);
    peers.set(m.id, { id: m.id, name: clean(m.name) || 'Computer', os: clean(m.os, 12), ip: rinfo.address, port: m.port, fp: m.fp, seen: Date.now() });
    if (isNew || prev.name !== clean(m.name) || prev.ip !== rinfo.address) changed('peers');
  });
  await new Promise((res) => sock.bind(UDP_PORT, () => { try { sock.setBroadcast(true); } catch {} res(); }));
  setInterval(() => announce(), 2500).unref();
  setInterval(() => { const now = Date.now(); let d = false; for (const [id, p] of peers) if (now - p.seen > PEER_TTL) { peers.delete(id); d = true; } if (d) changed('peers'); }, 2000).unref();

  /* ---------- talking to another computer (pinned TLS) ---------- */
  class PinAgent extends https.Agent {
    constructor(pin) { super({ keepAlive: false }); this.pin = pin; }
    createConnection(opts, cb) {
      const s = tls.connect({ host: opts.host, port: opts.port, rejectUnauthorized: false, key: pem.private, cert: pem.cert });
      s.once('secureConnect', () => {
        if (s.getPeerCertificate()?.fingerprint256 !== this.pin) { s.destroy(); return cb(new Error('certificate does not match the announced device')); }
        cb(null, s);
      });
      s.once('error', cb);
    }
  }
  function ask(peer, pathName, { headers = {}, body, timeout = 30000 } = {}) {
    return new Promise((resolve, reject) => {
      const req = https.request({ host: peer.ip, port: peer.port, path: pathName, method: 'POST', agent: new PinAgent(peer.fp), headers, timeout }, (res) => {
        const parts = []; res.on('data', (c) => parts.push(c));
        res.on('end', () => { let j = {}; try { j = JSON.parse(Buffer.concat(parts).toString() || '{}'); } catch {} resolve({ status: res.statusCode, json: j }); });
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
      if (body && typeof body.pipe === 'function') body.pipe(req); else req.end(body);
    });
  }
  const jsonBody = (o) => { const b = JSON.stringify(o); return { body: b, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } }; };

  /* ---------- the other computer talks to us (HTTPS) ---------- */
  const readJson = (req, max = 65536) => new Promise((resolve, reject) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { reject(new Error('big')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString() || '{}')); } catch { reject(new Error('json')); } });
    req.on('error', reject);
  });
  const reply = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
  const uniqueName = (dir, name) => {
    const ext = path.extname(name), base = path.basename(name, ext); let f = name, i = 1;
    while (fs.existsSync(path.join(dir, f))) f = `${base} (${i++})${ext}`;
    return f;
  };
  const safeName = (s) => clean(decodeURIComponent(String(s || '')), 120).replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '') || 'file';

  const peerServer = https.createServer({ key: pem.private, cert: pem.cert, requestCert: true, rejectUnauthorized: false }, async (req, res) => {
    try {
      if (!cfg.visible) return reply(res, 403, { error: 'hidden' }); // "show my device" is off: this computer does not answer
      if (req.method !== 'POST') return reply(res, 405, {});
      const url = new URL(req.url, 'http://x');
      const from = String(req.headers['x-drop-from'] || '');

      const cf = req.socket.getPeerCertificate?.()?.fingerprint256 || '';
      if (!cf) return reply(res, 426, { error: 'old-version' }); // this version needs the other side to show its certificate too

      if (url.pathname === '/p/hello') {
        const b = await readJson(req);
        const id = clean(b.id, 40), name = clean(b.name) || 'Computer';
        if (!id || id === cfg.id) return reply(res, 400, {});
        if (approved.get(id) === cf) return reply(res, 200, { state: 'accepted', name: cfg.name });
        approved.delete(id);
        const known = trusted[id];
        if (known && known.fp === cf) { // met before and it proves it with the same certificate: no question
          approved.set(id, cf); known.name = name; saveTrust();
          push({ t: 'connected', id, name, auto: true }); changed('peers');
          return reply(res, 200, { state: 'accepted', name: cfg.name, trusted: true });
        }
        if (pending.size >= 5) return reply(res, 429, { error: 'busy' });
        const rid = rnd(6); let remember = false;
        const decision = await new Promise((resolve) => {
          const timer = setTimeout(() => done('timeout'), 60000);
          const done = (v) => { clearTimeout(timer); pending.delete(rid); changed('request'); resolve(v); };
          pending.set(rid, { rid, id, name, ip: req.socket.remoteAddress.replace('::ffff:', ''), at: Date.now(), code: sas(fp, cf), changed: !!known, decide: (ok, rem) => { remember = !!rem; done(ok ? 'accepted' : 'declined'); } });
          req.on('close', () => { if (pending.has(rid)) done('gone'); });
          push({ t: 'request', rid, name }); changed('request');
        });
        if (decision === 'accepted') {
          approved.set(id, cf);
          if (remember) { trusted[id] = { name, fp: cf, at: Date.now() }; saveTrust(); }
          push({ t: 'connected', id, name }); changed('peers');
          return reply(res, 200, { state: 'accepted', name: cfg.name });
        }
        return reply(res, decision === 'timeout' ? 408 : 403, { state: decision });
      }

      if (approved.get(from) !== cf) return reply(res, 403, { error: 'not-approved' }); // the id in the header must come with the approved certificate
      const who = peers.get(from);

      if (url.pathname === '/p/bye') { // the other side ended the chat: it disappears here too
        dropChat(from); push({ t: 'ended', id: from, name: who?.name || 'Computer' }); changed('peers');
        return reply(res, 200, { ok: true });
      }

      if (url.pathname === '/p/msg') {
        const b = await readJson(req);
        const text = String(b.text || '').slice(0, 20000);
        if (!text) return reply(res, 400, {});
        addItem(from, { id: rnd(6), dir: 'in', kind: 'text', text, at: Date.now() });
        unread.set(from, (unread.get(from) || 0) + 1); changed('unread');
        push({ t: 'msg', id: from, name: who?.name || 'Computer' });
        return reply(res, 200, { ok: true });
      }

      if (url.pathname === '/p/file') {
        const name = safeName(req.headers['x-drop-name']), size = Number(req.headers['x-drop-size']) || 0;
        if (size > MAX_FILE) return reply(res, 413, { error: 'too-big' });
        fs.mkdirSync(downloads, { recursive: true });
        const fname = uniqueName(downloads, name), target = path.join(downloads, fname), part = target + '.part';
        const item = { id: rnd(6), dir: 'in', kind: 'file', name: fname, size, got: 0, state: 'receiving', at: Date.now() };
        addItem(from, item);
        let got = 0, last = 0;
        const counter = new Transform({ transform(c, _e, cb) { got += c.length; if (got > MAX_FILE) return cb(new Error('too-big')); if (Date.now() - last > 200) { last = Date.now(); item.got = got; push({ t: 'progress', id: item.id, got, size }); } cb(null, c); } });
        try {
          await pipeline(req, counter, fs.createWriteStream(part));
          fs.renameSync(part, target);
          Object.assign(item, { got, size: got, state: 'done' }); files.set(item.id, target);
          push({ t: 'progress', id: item.id, got, size: got }); changed('item');
          unread.set(from, (unread.get(from) || 0) + 1); changed('unread');
          push({ t: 'file', id: from, name: fname, size: got, from: who?.name || 'Computer' });
          return reply(res, 200, { ok: true });
        } catch (e) {
          fs.rmSync(part, { force: true }); item.state = 'failed'; changed('item');
          return reply(res, 500, { error: String(e.message) });
        }
      }
      reply(res, 404, {});
    } catch (e) { if (!res.headersSent) reply(res, 400, { error: String(e.message) }); }
  });
  await new Promise((resolve, reject) => {
    const go = (p) => { peerServer.once('error', (e) => { if (e.code === 'EADDRINUSE' && p < TCP_PORT + 9) go(p + 1); else reject(e); }); peerServer.listen(p, '0.0.0.0', () => { tcpPort = p; resolve(); }); };
    go(TCP_PORT);
  });

  /* ---------- the local page (loopback only) ---------- */
  const stateOf = () => ({
    me: { id: cfg.id, name: cfg.name, visible: cfg.visible, downloads, version },
    peers: [...peers.values()].map((p) => {
      const t = trusted[p.id], c = chats.get(p.id) || [], l = c[c.length - 1];
      return { id: p.id, name: p.name, os: p.os, ip: p.ip, approved: approved.get(p.id) === p.fp, trusted: !!t, changed: !!(t && t.fp !== p.fp), code: sas(fp, p.fp), unread: unread.get(p.id) || 0,
        last: l ? { dir: l.dir, text: l.kind === 'text' ? l.text.slice(0, 80) : '', file: l.kind === 'file' ? l.name : '', at: l.at } : null };
    }),
    trusted: Object.entries(trusted).map(([id, t]) => ({ id, name: t.name, at: t.at, online: peers.has(id) })),
    chats: Object.fromEntries([...chats].map(([k, v]) => [k, v])),
    requests: [...pending.values()].map((r) => ({ rid: r.rid, id: r.id, name: r.name, ip: r.ip, code: r.code, changed: r.changed })),
  });
  const sameOriginOnly = (req) => {
    const host = String(req.headers.host || '').split(':')[0].replace(/^\[|\]$/g, '');
    return isLoop(req.socket.remoteAddress) && /^(localhost|127\.0\.0\.1|::1)$/.test(host);
  };
  const reveal = (file) => {
    const [cmd, args] = process.platform === 'win32' ? ['explorer.exe', ['/select,', file]] : process.platform === 'darwin' ? ['open', ['-R', file]] : ['xdg-open', [path.dirname(file)]];
    try { spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref(); } catch {}
  };

  async function handleApi(req, res, url) {
    if (!url.pathname.startsWith('/api/nearby/')) return false;
    if (!sameOriginOnly(req)) { reply(res, 403, { error: 'local only' }); return true; }
    const p = url.pathname.slice(12);
    if (req.method === 'POST' && req.headers['x-drop-ui'] !== '1') { reply(res, 403, { error: 'header' }); return true; }

    if (p === 'state' && req.method === 'GET') { reply(res, 200, stateOf()); return true; }
    if (p === 'events' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 1500\n\n'); sse.add(res); req.on('close', () => sse.delete(res));
      return true;
    }
    if (p === 'dl' && req.method === 'GET') {
      const f = files.get(url.searchParams.get('id') || '');
      if (!f || !fs.existsSync(f)) { reply(res, 404, {}); return true; }
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(f))}` });
      fs.createReadStream(f).pipe(res); return true;
    }
    if (req.method !== 'POST') { reply(res, 405, {}); return true; }

    if (p === 'settings') {
      const b = await readJson(req);
      if (typeof b.visible === 'boolean' && b.visible !== cfg.visible) {
        cfg.visible = b.visible;
        if (cfg.visible) announce(); else { announce({ bye: true }); approved.clear(); for (const r of [...pending.values()]) r.decide(false); }
      }
      if (typeof b.name === 'string' && clean(b.name, 30)) { cfg.name = clean(b.name, 30); if (cfg.visible) announce(); }
      saveCfg(); changed('settings'); reply(res, 200, stateOf().me); return true;
    }
    if (p === 'respond') {
      const b = await readJson(req); const r = pending.get(String(b.rid));
      if (r) r.decide(b.accept === true, b.remember === true && !r.changed);
      reply(res, 200, { ok: !!r }); return true;
    }
    if (p === 'connect') {
      const b = await readJson(req); const peer = peers.get(String(b.id));
      if (!peer) { reply(res, 404, { error: 'gone' }); return true; }
      const known = trusted[peer.id];
      if (known && known.fp !== peer.fp && b.force !== true) { reply(res, 200, { state: 'identity-changed' }); return true; } // same name, different certificate
      try {
        const h = jsonBody({ id: cfg.id, name: cfg.name });
        const r = await ask(peer, '/p/hello', { ...h, timeout: 70000 });
        if (r.status === 200 && r.json.state === 'accepted') {
          approved.set(peer.id, peer.fp);
          if (b.remember === true || (known && known.fp === peer.fp)) { trusted[peer.id] = { name: peer.name, fp: peer.fp, at: Date.now() }; saveTrust(); }
          push({ t: 'connected', id: peer.id, name: peer.name }); changed('peers'); reply(res, 200, { state: 'accepted' });
        } else if (r.status === 426) reply(res, 200, { state: 'old-version' });
        else reply(res, 200, { state: r.json.state || (r.json.error === 'hidden' ? 'hidden' : 'declined') });
      } catch (e) { reply(res, 200, { state: 'unreachable', detail: String(e.message) }); }
      return true;
    }
    if (p === 'send') {
      const b = await readJson(req, 100000); const peer = peers.get(String(b.id)); const text = String(b.text || '').slice(0, 20000);
      if (!peer || !text) { reply(res, 400, {}); return true; }
      try {
        const h = jsonBody({ text }); h.headers['X-Drop-From'] = cfg.id;
        let r = await ask(peer, '/p/msg', h);
        if (r.status === 403 && trusted[peer.id]?.fp === peer.fp) { // the other side restarted: a remembered computer is reconnected silently
          const hr = await ask(peer, '/p/hello', { ...jsonBody({ id: cfg.id, name: cfg.name }), timeout: 70000 });
          if (hr.status === 200 && hr.json.state === 'accepted') { approved.set(peer.id, peer.fp); r = await ask(peer, '/p/msg', h); }
        }
        if (r.status === 403) { approved.delete(peer.id); changed('peers'); return reply(res, 200, { state: 'not-approved' }), true; }
        if (r.status !== 200) return reply(res, 200, { state: 'failed' }), true;
        addItem(peer.id, { id: rnd(6), dir: 'out', kind: 'text', text, at: Date.now() });
        reply(res, 200, { state: 'ok' });
      } catch (e) { reply(res, 200, { state: 'unreachable', detail: String(e.message) }); }
      return true;
    }
    if (p === 'sendfile') {
      const peer = peers.get(String(url.searchParams.get('id'))); const name = safeName(url.searchParams.get('name')); const size = Number(url.searchParams.get('size')) || 0;
      if (!peer || size > MAX_FILE) { req.resume(); reply(res, 400, { error: size > MAX_FILE ? 'too-big' : 'gone' }); return true; }
      const item = addItem(peer.id, { id: rnd(6), dir: 'out', kind: 'file', name, size, got: 0, state: 'sending', at: Date.now() });
      let sent = 0, last = 0;
      const counter = new Transform({ transform(c, _e, cb) { sent += c.length; if (Date.now() - last > 200) { last = Date.now(); item.got = sent; push({ t: 'progress', id: item.id, got: sent, size }); } cb(null, c); } });
      try {
        const r = await ask(peer, '/p/file', { headers: { 'X-Drop-From': cfg.id, 'X-Drop-Name': encodeURIComponent(name), 'X-Drop-Size': String(size), 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) }, body: req.pipe(counter), timeout: 0 });
        if (r.status === 403) approved.delete(peer.id);
        item.state = r.status === 200 ? 'done' : 'failed'; item.got = item.state === 'done' ? size : item.got;
        push({ t: 'progress', id: item.id, got: item.got, size }); changed('item');
        reply(res, 200, { state: item.state });
      } catch (e) { item.state = 'failed'; changed('item'); reply(res, 200, { state: 'failed', detail: String(e.message) }); }
      return true;
    }
    if (p === 'end') { // finish the chat: messages and the approval are deleted here and on the other computer (received files stay in the folder)
      const b = await readJson(req); const id = String(b.id), peer = peers.get(id);
      if (peer && approved.has(id)) { try { const h = jsonBody({}); h.headers['X-Drop-From'] = cfg.id; await ask(peer, '/p/bye', { ...h, timeout: 4000 }); } catch {} }
      dropChat(id); changed('peers'); reply(res, 200, { ok: true }); return true;
    }
    if (p === 'read') { const b = await readJson(req); if (unread.delete(String(b.id))) changed('read'); reply(res, 200, { ok: true }); return true; }
    if (p === 'forget') { const b = await readJson(req), id = String(b.id); delete trusted[id]; saveTrust(); approved.delete(id); changed('peers'); reply(res, 200, { ok: true }); return true; }
    if (p === 'reveal') {
      const b = await readJson(req); const f = files.get(String(b.id));
      if (f && fs.existsSync(f)) reveal(f);
      reply(res, 200, { ok: !!f }); return true;
    }
    reply(res, 404, {}); return true;
  }

  console.log(`  nearby:          ${cfg.name} · ${cfg.visible ? 'ჩანს ქსელში' : 'არ ჩანს ქსელში'} (UDP ${UDP_PORT}, TCP ${tcpPort})`);
  return { handleApi, stop() { try { announce({ bye: true }); } catch {} sock.close(); peerServer.close(); }, id: cfg.id };
}
