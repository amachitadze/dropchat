// Walkie-talkie groups: the server only passes sealed voice frames from the one who holds the floor to the others.
// Nothing is written to disk and no audio is kept. A group's settings live in memory; every member's device also keeps a
// copy and hands it back when it joins, so the group survives a server restart.
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';

const ID_RE = /^r[a-f0-9]{24}$/;
export const MAX_MEMBERS = 10; // devices connected to one group at once
const MAX_GROUPS = 300;
const MAX_TALK = 60_000; // one transmission
const SILENT = 4_000;    // the floor is taken back when no sound arrives this long

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const clean = (s) => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 30) || 'Device';
const ids = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && /^[a-z0-9]{8,32}$/.test(x)).slice(0, 100) : []);

export function createRadio({ tooMany, ipOf }) {
  const groups = new Map(); // id -> { peers: Map<did, ws>, state, talker, timers, pending: Map<did, ws> }
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });

  const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  const all = (g, m, except) => { for (const ws of g.peers.values()) if (ws !== except) send(ws, m); };
  const fresh = () => ({ rev: 0, owner: '', locked: false, approval: false, members: [], banned: [] });
  const stateFrom = (s) => (s && Number.isInteger(s.rev) && s.rev >= 0 ? {
    rev: s.rev, owner: /^[a-f0-9]{64}$/.test(s.owner) ? s.owner : '', locked: !!s.locked, approval: !!s.approval, members: ids(s.members), banned: ids(s.banned),
  } : null);
  const isOwner = (g, ws) => !!ws.ownerHash && ws.ownerHash === g.state.owner;
  const roster = (g) => [...g.peers.values()].map((w) => ({ id: w.did, name: w.name, owner: isOwner(g, w) }));
  const sync = (g) => { for (const ws of g.peers.values()) send(ws, { t: 'state', state: g.state, peers: roster(g), owner: isOwner(g, ws) }); };

  function release(g) {
    if (!g.talker) return;
    const did = g.talker.did;
    g.talker = null; clearTimeout(g.max); clearTimeout(g.idle);
    all(g, { t: 'free', id: did });
  }
  const refuse = (ws, why) => { send(ws, { t: 'gone', why }); setTimeout(() => ws.close(), 100); };
  const allowed = (g, ws) => isOwner(g, ws) || (!g.state.banned.includes(ws.did) && (!(g.state.locked || g.state.approval) || g.state.members.includes(ws.did)));
  const expel = (g, ws, why) => { if (g.talker === ws) release(g); g.peers.delete(ws.did); ws.group = null; refuse(ws, why); };

  function enter(id, g, ws) {
    g.pending.delete(ws.did);
    const old = g.peers.get(ws.did);
    if (old && old !== ws) expel(g, old, 'twice'); // the same device opened the group again
    if (g.peers.size >= MAX_MEMBERS) return refuse(ws, 'full');
    if (!g.state.members.includes(ws.did)) { g.state.members.push(ws.did); g.state.rev++; }
    g.peers.set(ws.did, ws); ws.group = g;
    send(ws, { t: 'hello', you: ws.did, talker: g.talker?.did || '' });
    sync(g);
    if (isOwner(g, ws)) for (const [did, p] of g.pending) send(ws, { t: 'ask', id: did, name: p.name });
  }

  function join(ws, m, ip) {
    if (!ID_RE.test(m.group) || !/^[a-z0-9]{8,32}$/.test(m.did) || tooMany(ip)) return ws.close();
    let g = groups.get(m.group);
    if (!g) {
      if (groups.size >= MAX_GROUPS) return refuse(ws, 'full');
      groups.set(m.group, (g = { peers: new Map(), pending: new Map(), state: fresh(), talker: null }));
    }
    if (g.deleted) return refuse(ws, 'deleted');
    ws.gid = m.group; ws.did = m.did; ws.name = clean(m.name);
    ws.beat = m.beat === true; // a phone listening in the background: woken as rarely as possible
    ws.ownerHash = typeof m.ownerKey === 'string' && m.ownerKey.length >= 16 ? sha(m.ownerKey.slice(0, 64)) : '';
    const theirs = stateFrom(m.state);
    if (theirs && theirs.rev > g.state.rev) {
      g.state = theirs;
      for (const w of [...g.peers.values()]) if (!allowed(g, w)) expel(g, w, 'locked'); // whoever slipped in before the settings came back
    }
    if (m.create && ws.ownerHash && !g.state.owner) { g.state.owner = ws.ownerHash; g.state.rev++; }
    if (!isOwner(g, ws)) {
      if (g.state.banned.includes(ws.did)) return refuse(ws, 'banned');
      if (!g.state.members.includes(ws.did)) {
        if (g.state.locked) return refuse(ws, 'locked');
        if (g.state.approval) {
          g.pending.set(ws.did, ws);
          send(ws, { t: 'wait' });
          for (const p of g.peers.values()) if (isOwner(g, p)) send(p, { t: 'ask', id: ws.did, name: ws.name });
          return;
        }
      }
    }
    enter(m.group, g, ws);
  }

  wss.on('connection', (ws, req) => {
    const ip = ipOf(req);
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('message', (raw, binary) => {
      const g = ws.group;
      if (binary) {
        if (!g || g.talker !== ws) return;
        clearTimeout(g.idle); g.idle = setTimeout(() => release(g), SILENT);
        for (const p of g.peers.values()) if (p !== ws && p.readyState === 1 && p.bufferedAmount < 64 * 1024) p.send(raw, { binary: true }); // a slow listener skips sound rather than lagging behind
        return;
      }
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'join' && !ws.gid) return join(ws, m, ip);
      if (m.t === 'ping') return send(ws, { t: 'pong' });
      if (!g) return;
      if (m.t === 'talk') {
        if (g.talker && g.talker !== ws) return send(ws, { t: 'busy' });
        g.talker = ws;
        clearTimeout(g.max); clearTimeout(g.idle);
        g.max = setTimeout(() => release(g), MAX_TALK); g.idle = setTimeout(() => release(g), SILENT);
        send(ws, { t: 'floor' });
        all(g, { t: 'talking', id: ws.did }, ws);
      } else if (m.t === 'heard') { // tells the one talking whether this device plays it aloud
        if (g.talker && g.talker !== ws) send(g.talker, { t: 'heard', id: ws.did, how: m.how === 'loud' || m.how === 'muted' ? m.how : 'quiet' });
      } else if (m.t === 'end') {
        if (g.talker === ws) release(g);
      } else if (m.t === 'name') {
        ws.name = clean(m.name); sync(g);
      } else if (m.t === 'leave') { // leaves the group for good: no longer counted as a member
        g.state.members = g.state.members.filter((x) => x !== ws.did); g.state.rev++;
        if (g.talker === ws) release(g);
        g.peers.delete(ws.did); ws.group = null; sync(g); ws.close();
      } else if (!isOwner(g, ws)) {
        return;
      } else if (m.t === 'set') {
        for (const k of ['locked', 'approval']) if (typeof m[k] === 'boolean') g.state[k] = m[k];
        g.state.rev++; sync(g);
      } else if (m.t === 'allow') {
        const p = g.pending.get(String(m.id)); if (!p) return;
        g.pending.delete(p.did);
        for (const w of g.peers.values()) if (isOwner(g, w)) send(w, { t: 'ask-', id: p.did });
        if (m.ok) enter(ws.gid, g, p); else refuse(p, 'denied');
      } else if (m.t === 'kick') {
        const did = String(m.id); if (did === ws.did || !g.state.members.includes(did)) return;
        g.state.members = g.state.members.filter((x) => x !== did); g.state.banned.push(did); g.state.rev++;
        const p = g.peers.get(did); if (p) expel(g, p, 'banned');
        sync(g);
      } else if (m.t === 'delete') {
        release(g);
        for (const w of [...g.peers.values(), ...g.pending.values()]) refuse(w, 'deleted');
        g.peers.clear(); g.pending.clear(); g.deleted = true;
      }
    });
    ws.on('close', () => {
      const g = groups.get(ws.gid); if (!g) return;
      if (g.pending.get(ws.did) === ws) { g.pending.delete(ws.did); for (const w of g.peers.values()) if (isOwner(g, w)) send(w, { t: 'ask-', id: ws.did }); }
      if (g.peers.get(ws.did) !== ws) return;
      if (g.talker === ws) release(g);
      g.peers.delete(ws.did); g.emptyAt = Date.now(); sync(g);
    });
  });

  // every 20 s; a background phone only every third time (all its groups together), with a sign of life it can see
  let tick = 0;
  setInterval(() => {
    tick++;
    for (const ws of wss.clients) {
      if (ws.beat && tick % 3) continue;
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false; ws.ping();
      if (ws.beat) send(ws, { t: 'beat' });
    }
  }, 20_000).unref();
  // an empty group is forgotten after a day (its members' devices still have it); a deleted one is remembered a week
  setInterval(() => {
    const now = Date.now();
    for (const [id, g] of groups) if (!g.peers.size && !g.pending.size && now - (g.emptyAt || now) > (g.deleted ? 7 : 1) * 864e5) groups.delete(id);
  }, 3600_000).unref();

  return {
    upgrade: (req, socket, head) => wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req)),
  };
}
