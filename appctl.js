// The installed program's own housekeeping (loopback only): is the window still open, is there a newer version, quit.
// Not loaded on the hosted server.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const RAW = 'https://raw.githubusercontent.com/amachitadze/dropchat/main/changelog.json';
const GONE_AFTER_CLOSE = 12_000;   // window closed (and not just reloaded) -> quit after this long
const GONE_NO_PING = 300_000;      // a window that went silent (crash, sleep) -> quit after this long

const cmp = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
};
const isLoop = (a) => /^(::1|127\.|::ffff:127\.)/.test(String(a || ''));

export function createAppControl({ root, dataDir, onQuit }) {
  const stateFile = path.join(dataDir, 'app.json');
  let st = {};
  try { st = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch {}
  const save = () => { try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify(st)); } catch {} };
  const readLog = (f) => { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return Array.isArray(j) ? j.filter((e) => e && e.v) : []; } catch { return []; } };

  const log = readLog(path.join(root, 'changelog.json')).sort((a, b) => cmp(b.v, a.v));
  const current = log[0]?.v || '0.0.0';
  // first run of an installed copy: nothing to announce, except when upgrading from the very first desktop version (it had no changelog)
  if (!st.seen) { st.seen = fs.existsSync(path.join(dataDir, 'nearby.json')) ? '1.1.0' : current; save(); }
  const whatsNew = () => (cmp(current, st.seen) > 0 ? log.filter((e) => cmp(e.v, st.seen) > 0 && cmp(e.v, current) <= 0) : []);

  const token = crypto.randomBytes(12).toString('hex'); // only this program's own page learns it (needed for the "window closed" beacon)
  let remote = null, checkedAt = 0, updating = false;
  let aliveAt = 0, byeAt = 0, everAlive = false;

  async function check() {
    try {
      const r = await fetch(process.env.DROP_UPDATE_URL || RAW, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      const newer = (Array.isArray(j) ? j : []).filter((e) => e && e.v && cmp(e.v, current) > 0).sort((a, b) => cmp(b.v, a.v));
      remote = newer.length ? { v: newer[0].v, entries: newer } : null;
      checkedAt = Date.now();
    } catch { /* offline: try again later */ }
  }
  setTimeout(check, 15_000).unref();
  setInterval(check, 3 * 3600_000).unref();

  // quit when the program's window is gone
  setInterval(() => {
    if (!everAlive) return;
    const now = Date.now();
    if ((byeAt && aliveAt < byeAt && now - byeAt > GONE_AFTER_CLOSE) || now - aliveAt > GONE_NO_PING) onQuit();
  }, 3000).unref();

  const runUpdate = () => new Promise((resolve) => {
    if (process.env.DROP_TEST_UPDATE) return resolve(10);
    if (process.platform !== 'win32') return resolve(-1);
    const c = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'update.ps1')], { stdio: 'ignore', windowsHide: true, cwd: root });
    const t = setTimeout(() => { try { c.kill(); } catch {} resolve(-1); }, 300_000);
    c.on('exit', (code) => { clearTimeout(t); resolve(code); });
    c.on('error', () => { clearTimeout(t); resolve(-1); });
  });
  const restart = () => {
    // drop.vbs -> start.bat "updated": it asks this (old) copy to quit, starts the new one, and the page reloads itself. No second window is opened.
    setTimeout(() => { updating = false; }, 90_000).unref(); // if the restart never happened, allow another try
    spawn('wscript.exe', ['//nologo', path.join(root, 'drop.vbs'), 'updated'], { cwd: root, detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, DROP_NOOPEN: '1' } }).unref();
  };

  const reply = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
  const body = (req) => new Promise((resolve) => { let s = ''; req.on('data', (c) => { if (s.length < 200) s += c; }); req.on('end', () => resolve(s)); req.on('error', () => resolve('')); });
  const publicState = () => ({ version: current, token, update: remote, whatsNew: whatsNew(), updating, checkedAt });

  async function handle(req, res, url) {
    if (!url.pathname.startsWith('/api/app/')) return false;
    const host = String(req.headers.host || '').split(':')[0].replace(/^\[|\]$/g, '');
    if (!isLoop(req.socket.remoteAddress) || !/^(localhost|127\.0\.0\.1|::1)$/.test(host)) { reply(res, 403, { error: 'local only' }); return true; }
    const p = url.pathname.slice(9);
    if (p === 'state' && req.method === 'GET') { reply(res, 200, publicState()); return true; }
    if (req.method !== 'POST') { reply(res, 405, {}); return true; }

    if (p === 'bye') { // sent by the page while it closes (a beacon cannot add headers, so it proves itself with the token)
      if ((await body(req)).trim() === token) byeAt = Date.now();
      res.writeHead(204); res.end(); return true;
    }
    if (req.headers['x-drop-ui'] !== '1') { reply(res, 403, { error: 'header' }); return true; }

    if (p === 'alive') { aliveAt = Date.now(); everAlive = true; reply(res, 200, { ok: true }); return true; }
    if (p === 'seen') { st.seen = current; save(); reply(res, 200, { ok: true }); return true; }
    if (p === 'check') { await check(); reply(res, 200, publicState()); return true; }
    if (p === 'quit') { reply(res, 200, { ok: true }); onQuit(); return true; }
    if (p === 'update') {
      if (updating) { reply(res, 200, { state: 'busy' }); return true; }
      updating = true;
      const code = await runUpdate();
      if (code === 10) { reply(res, 200, { state: 'restarting' }); restart(); return true; }
      updating = false;
      reply(res, 200, { state: code === 0 ? 'same' : 'failed' }); return true;
    }
    reply(res, 404, {}); return true;
  }
  return { handle, current };
}
