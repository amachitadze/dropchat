// Walkie-talkie page. The group's code stays on the members' devices (and after "#" in an invite link, which browsers
// never send to a server). The server sees only a one-way id made from it and sealed voice frames it cannot open.
import { RATE, FRAME, encode, decode, newState, resampler } from './radio-audio.js';
import * as inbox from './radio-inbox.js';

const $ = (s) => document.querySelector(s);
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alikes (i/l/1, o/0)
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))];
const hex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, '0')).join('');
const pretty = (c) => c.match(/.{4}/g).join('-');

const load = () => { try { return JSON.parse(localStorage.getItem('radioGroups')) || []; } catch { return []; } };
let groups = load();
const store = () => { localStorage.setItem('radioGroups', JSON.stringify(groups)); handOver(); };
const did = localStorage.getItem('radioDid') || hex(crypto.getRandomValues(new Uint8Array(8)));
localStorage.setItem('radioDid', did);
const myName = () => $('#myName').value.trim() || t(/iPad|Tablet/i.test(navigator.userAgent) ? 'r.dev.tablet' : /Mobi|iPhone|Android/i.test(navigator.userAgent) ? 'r.dev.phone' : 'r.dev.computer');

// inside the Android app (window.DropApp) the app is told what to listen to while the page is not on screen
function handOver() {
  if (!window.DropApp || !window.dropReady) return;
  window.DropApp.sync(JSON.stringify({ did, name: myName(), ring: ringFirst, groups: groups.map((g) => ({ code: g.code, name: g.name, ownerKey: g.ownerKey, state: g.state })) }));
}

let toastT;
function toastIn(dlg, text) { $(dlg).append($('#toast')); toast(text); }
function toast(text) { const d = $('#toast'); d.textContent = text; d.hidden = false; if (!d.parentElement.open) document.body.append(d); clearTimeout(toastT); toastT = setTimeout(() => (d.hidden = true), 3500); }

/* ---------- code -> group id + key ---------- */
function parseInvite(text) {
  let s = String(text || '').trim(), name = '';
  const hash = s.indexOf('#');
  if (hash >= 0) s = s.slice(hash + 1);
  const amp = s.indexOf('&n=');
  if (amp >= 0) { try { name = decodeURIComponent(s.slice(amp + 3)).slice(0, 30); } catch {} s = s.slice(0, amp); }
  const code = s.toLowerCase().replace(/[\s-]/g, '');
  return code.length === 12 && [...code].every((c) => ALPHA.includes(c)) ? { code, name } : null;
}
async function derive(code) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('drop-radio-v1'), iterations: 200_000 }, base, 352));
  return { id: 'r' + hex(bits.subarray(0, 12)), key: await crypto.subtle.importKey('raw', bits.subarray(12), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}

/* ---------- sound ---------- */
let ac = null, playAt = 0, mic = null, micIdle = 0;
function audio() { // must first be called from a tap, otherwise the browser keeps the page silent
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    if (navigator.audioSession) { try { navigator.audioSession.type = 'play-and-record'; } catch {} } // iPhone: talk and hear, silent switch or not
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
  return ac;
}
function beep(freq, ms = 90) {
  if (!ac || ac.state !== 'running') return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = freq; g.gain.value = 0.12; o.connect(g).connect(ac.destination);
  o.start(); o.stop(ac.currentTime + ms / 1000);
}
/* ---------- what was not heard directly (quiet mode, app not open) is kept until it is listened to ---------- */
let muted = window.DropApp?.muted ? window.DropApp.muted() : localStorage.getItem('radioMuted') === '1';
let ringFirst = localStorage.getItem('radioRing') === '1';
const TALK_GAP = 60_000; // within this long after a heard message it is a conversation: no signal first
function hiss() { // the radio's static, ending in a chirp
  if (window.DropApp?.hiss) return window.DropApp.hiss();
  if (!ac || ac.state !== 'running') return;
  const sr = ac.sampleRate, buf = ac.createBuffer(1, Math.round(sr * 1.5), sr), d = buf.getChannelData(0);
  let at = 0;
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < sr * 0.2; i++) d[at++] = (Math.random() * 2 - 1) * 0.55;
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < sr * 0.09; i++) { const v = Math.sin(2 * Math.PI * (1200 + k * 450) * i / sr); d[at++] = Math.sign(v) * 0.7 + v * 0.2; }
      at += Math.round(sr * 0.04);
    }
  }
  const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start();
}
function paintMute() {
  for (const b of document.querySelectorAll('.mutebtn')) {
    b.classList.toggle('on', muted);
    b.hidden = !muted; // in the header only as a reminder, and to switch it off with one tap
    b.title = t(muted ? 'r.muteOn' : 'r.mute');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z"/>' + (muted ? '<path d="m16.5 9.5 5 5m0-5-5 5"/>' : '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>') + '</svg>';
  }
}
function setMuted(on) {
  muted = on; localStorage.setItem('radioMuted', on ? '1' : '0');
  window.DropApp?.setMuted?.(on);
  $('#mutedSw').checked = on; paintMute();
}
let playing = null; // { item, from, ms, src, timer }
const left = (at) => { const min = Math.max(1, Math.round((at + 864e5 - Date.now()) / 60_000)); return min >= 60 ? t('r.hoursLeft', { n: Math.round(min / 60) }) : t('r.minutesLeft', { n: min }); };
function paintInbox() {
  const live = [...conns.values()].filter((c) => c.held);
  for (const [box, only] of [[$('#inboxList'), null], [$('#inboxRoom'), cur]]) {
    const rows = inbox.list().filter((x) => !only || x.code === only.entry.code);
    const now = live.filter((c) => !only || c === only);
    box.hidden = !rows.length && !now.length;
    box.replaceChildren();
    for (const c of now) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rec live';
      b.textContent = t('r.listen', { who: c.held.who, group: c.entry.name });
      b.onclick = () => playLive(c);
      box.append(b);
    }
    for (const x of rows) {
      const b = document.createElement('button'); b.type = 'button';
      const on = playing?.item.key === x.key && playing.item.at === x.at;
      b.className = 'rec' + (on ? ' on' : ''); b.dataset.key = x.key;
      const top = document.createElement('b'); top.textContent = (on ? '■ ' : '▶ ') + x.who + (only ? '' : ' · ' + x.group);
      const sub = document.createElement('span'); sub.className = 'muted';
      sub.textContent = Math.ceil(inbox.seconds(x)) + ' ' + t('r.sec') + ' · ' + left(x.at);
      const bar = document.createElement('i'); bar.style.width = on ? progress() : '0';
      b.append(top, sub, bar);
      b.onclick = () => (on ? stopPlaying() : playItem(x));
      box.append(b);
    }
    if (rows.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = t('r.inboxNote'); box.append(p); }
  }
}
const progress = () => Math.min(100, ((Date.now() - playing.from) / playing.ms) * 100) + '%';
function stopPlaying() {
  if (!playing) return;
  clearInterval(playing.timer);
  try { playing.src?.stop(); } catch {}
  window.DropApp?.quiet?.();
  playing = null; paintInbox();
}
async function playItem(item) {
  audio(); stopPlaying();
  const pcm = await inbox.read(item.key).catch(() => null);
  if (!pcm || playing) return void inbox.refresh().then(paintInbox);
  const me = (playing = { item, from: Date.now(), ms: (pcm.length / RATE) * 1000, src: null, timer: 0 });
  if (window.DropApp?.play) {
    try { play(pcm); } catch { playing = null; return paintInbox(); }
  } else {
    await ac.resume().catch(() => {});
    if (ac.state !== 'running' || playing !== me) { if (playing === me) playing = null; return paintInbox(); }
    const buf = ac.createBuffer(1, pcm.length, RATE); buf.copyToChannel(pcm, 0);
    me.src = ac.createBufferSource(); me.src.buffer = buf; me.src.connect(ac.destination); me.src.start();
    me.from = Date.now();
  }
  me.timer = setInterval(() => {
    for (const bar of document.querySelectorAll('.rec.on i')) bar.style.width = progress();
    if (Date.now() - me.from < me.ms + 250) return;
    clearInterval(me.timer); window.DropApp?.quiet?.(); playing = null; // heard to the end: it goes away
    inbox.remove(item).then(paintInbox);
  }, 100);
  paintInbox();
}
/* "signal first": the message is still coming — hear it from its start and go on with it */
function playLive(c) {
  const rec = c.held; if (!rec) return;
  audio(); stopPlaying();
  c.held = null; c.rec = null; c.lastVoice = Date.now();
  if (window.DropApp?.play) rec.chunks.forEach(play);
  else if (ac) {
    const all = new Float32Array(rec.chunks.reduce((n, x) => n + x.length, 0));
    rec.chunks.reduce((at, x) => (all.set(x, at), at + x.length), 0);
    playAt = 0; play(all);
  }
  c.behind = true; audible = c;
  tx({ t: 'heard', how: 'loud' }, c);
  paintInbox();
}
/* the transmission is over (or cut): what was not heard directly is kept */
function finish(c) {
  const rec = c?.rec; if (!rec) return;
  c.rec = null; c.held = null;
  inbox.save({ code: c.entry.code, group: c.entry.name, from: rec.from, who: rec.who, chunks: rec.chunks }).then(paintInbox);
}

function play(pcm) {
  if (window.DropApp?.play) { // the Android app plays it itself
    const out = new Int16Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(pcm[i] * 32768)));
    const bytes = new Uint8Array(out.buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return window.DropApp.play(btoa(text));
  }
  if (!ac || ac.state !== 'running') return;
  const buf = ac.createBuffer(1, pcm.length, RATE);
  buf.copyToChannel(pcm, 0);
  const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination);
  const now = ac.currentTime;
  if (playAt < now + 0.02 || (playAt > now + 1.5 && !audible?.behind)) playAt = now + 0.18; // a small cushion against network jitter; never fall far behind
  src.start(playAt); playAt += buf.duration;
}
async function openMic() {
  clearTimeout(micIdle);
  if (mic?.stream.getAudioTracks()[0]?.readyState === 'live') return mic;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  const ctx = audio();
  if (!ctx.tapReady) { await ctx.audioWorklet.addModule('/radio-worklet.js'); ctx.tapReady = true; }
  const source = ctx.createMediaStreamSource(stream), tap = new AudioWorkletNode(ctx, 'mic-tap'), mute = ctx.createGain();
  mute.gain.value = 0; source.connect(tap).connect(mute).connect(ctx.destination);
  return (mic = { stream, tap, source });
}
function closeMic() {
  clearTimeout(micIdle);
  if (!mic) return;
  mic.source.disconnect(); mic.tap.port.onmessage = null;
  mic.stream.getTracks().forEach((t) => t.stop());
  mic = null;
}

/* ---------- connections: every saved group stays connected; `cur` is the one on screen ---------- */
const MAX_LISTEN = 8;
const conns = new Map(); // code -> { entry, key, id, ws, online, wait, peers, talker, owner, asks, retry }
let cur = null, audible = null; // audible: the group whose voice is playing now (one at a time)
let pressed = false, floor = false, asking = false;
let sendChain = Promise.resolve(), recvChain = Promise.resolve();

const embedded = parent !== window;
let shown = !embedded; // inside the hub the page also lives hidden, listening while another screen is used
const looking = () => shown && document.visibilityState === 'visible';
const tx = (m, c = cur) => c?.ws?.readyState === 1 && c.ws.send(JSON.stringify(m));
const nameOf = (c, id) => c.peers.find((p) => p.id === id)?.name || '';

function ensureConn(entry) {
  let c = conns.get(entry.code);
  if (c) return c;
  c = { entry, rec: null, sent: 0, online: false, wait: false, peers: [], talker: '', heard: new Map(), held: null, behind: false, lastVoice: 0, owner: !!entry.ownerKey, asks: [], paused: false };
  conns.set(entry.code, c);
  derive(entry.code).then((k) => { if (conns.get(entry.code) === c) { c.id = k.id; c.key = k.key; connect(c); } });
  return c;
}
function dropConn(c) {
  conns.delete(c.entry.code); clearTimeout(c.retry); c.ws?.close(); c.ws = null;
  if (audible === c) { audible = null; signal(null); }
  finish(c);
}
let away = false; // the Android app took over the listening
function connect(c) {
  if (away || !c.id || conns.get(c.entry.code) !== c) return;
  clearTimeout(c.retry); c.paused = false;
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/radio-ws');
  ws.binaryType = 'arraybuffer';
  c.ws = ws; c.seen = Date.now(); c.pinged = 0;
  ws.onopen = () => tx({ t: 'join', group: c.id, did, name: myName(), ownerKey: c.entry.ownerKey, create: !!c.entry.ownerKey, state: c.entry.state }, c);
  ws.onmessage = (e) => {
    if (c.ws !== ws) return;
    c.seen = Date.now();
    if (typeof e.data !== 'string') {
      recvChain = recvChain.then(async () => {
        if ((audible !== c && !c.rec) || !c.key) return;
        if (audible === c && (floor || pressed)) return;
        const u = new Uint8Array(e.data);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, c.key, u.subarray(12));
        const pcm = decode(new Uint8Array(plain));
        if (c.rec && c.rec.chunks.length < 1600) c.rec.chunks.push(pcm);
        if (audible === c && !c.held) play(pcm);
      }).catch(() => {}); // a frame that does not open (someone without the code) is ignored
      return;
    }
    const m = JSON.parse(e.data);
    if (m.t === 'hello') { c.online = true; c.wait = false; c.talker = m.talker; }
    else if (m.t === 'wait') c.wait = true;
    else if (m.t === 'state') {
      c.peers = m.peers; c.owner = m.owner;
      const names = (c.entry.names ||= {}), fresh = m.peers.filter((p) => names[p.id] !== p.name);
      for (const p of fresh) names[p.id] = p.name; // to name the members who are offline
      if (!c.entry.state || m.state.rev >= c.entry.state.rev) { c.entry.state = m.state; store(); } else if (fresh.length) store();
    }
    else if (m.t === 'talking') { c.talker = m.id; recvChain = recvChain.then(() => incoming(c, m.id)); }
    else if (m.t === 'free') {
      if (m.id === did && floor && cur === c) { floor = false; pressed = false; stopSending(); toast(t('r.ended')); }
      c.talker = '';
      // queued behind the last frames, so that they are still counted to this message
      recvChain = recvChain.then(() => {
        const kept = !!c.held;
        finish(c);
        if (audible !== c || c.talker) return;
        audible = null; c.behind = false; signal(null);
        if (kept) return;
        c.lastVoice = Date.now(); window.DropApp?.quiet?.(); beep(440);
      });
    }
    else if (m.t === 'floor') {
      asking = false;
      if (!pressed || cur !== c) tx({ t: 'end' }, c); else { c.sent = 0; floor = true; c.heard.clear(); c.lastVoice = Date.now(); c.talker = did; beep(880); startSending(); }
    }
    else if (m.t === 'busy') { asking = false; pressed = false; beep(220, 180); toast(t('r.busy')); }
    else if (m.t === 'heard') { if (floor && cur === c) c.heard.set(m.id, m.how); }
    else if (m.t === 'ask') { if (!c.asks.some((a) => a.id === m.id)) c.asks.push(m); beep(990); if (cur !== c) toast(c.entry.name + ': ' + t('r.asks', { name: m.name })); }
    else if (m.t === 'ask-') c.asks = c.asks.filter((a) => a.id !== m.id);
    else if (m.t === 'gone') return gone(c, m.why);
    paint();
  };
  ws.onclose = () => {
    if (c.ws !== ws || conns.get(c.entry.code) !== c) return;
    c.online = false; c.talker = '';
    if (audible === c) { audible = null; signal(null); }
    finish(c);
    if (cur === c) { floor = false; pressed = false; asking = false; stopSending(); }
    paint();
    if (!c.paused) c.retry = setTimeout(() => connect(c), 2000);
  };
}
function incoming(c, from) {
  const free = !audible || !audible.talker || audible === c;
  if (free) audible = c;
  // listening directly means: this app is open, the sound can be played and is not switched off
  const direct = free && !muted && document.visibilityState === 'visible' && (!!window.DropApp || ac?.state === 'running');
  const hold = !free || muted;
  const ring = !hold && ringFirst && Date.now() - c.lastVoice > TALK_GAP; // the signal, and the voice right after it
  const who = nameOf(c, from);
  c.behind = false;
  c.rec = hold || !direct ? { from, who, chunks: [] } : null;
  c.held = hold ? c.rec : null;
  if (ring) { hiss(); c.behind = true; playAt = ac ? ac.currentTime + 1.3 : 0; } // the voice waits for the signal to end
  else if (!hold) { playAt = 0; beep(660); }
  if (!muted) navigator.vibrate?.(ring ? [200, 100, 200] : 60);
  tx({ t: 'heard', how: muted ? 'muted' : direct && !hold ? 'loud' : 'quiet' }, c);
  paintInbox();
  if (!free) return;
  signal(c);
  window.DropApp?.notifyTalk?.(c.entry.name, who);
}
/* "someone is speaking" when the group is not what the user is looking at: a strip here, in the hub, or a notification */
let note = null, noteT;
function signal(c) {
  const msg = c && { drop: 'radio', code: c.entry.code, group: c.entry.name, who: nameOf(c, c.talker), muted: !ac || ac.state !== 'running' };
  if (embedded) parent.postMessage(msg || { drop: 'radio', quiet: true }, '*'); // only our own hub / program can frame this page
  clearTimeout(noteT);
  if (!c) { noteT = setTimeout(() => { $('#signal').hidden = true; note?.close(); note = null; }, 2500); return; }
  const elsewhere = shown && cur !== c;
  $('#signal').hidden = !elsewhere;
  if (elsewhere) { $('#signal').textContent = '🔊 ' + msg.group + ': ' + t('r.speaking', { who: msg.who }); $('#signal').onclick = () => { $('#signal').hidden = true; openRoom(c.entry); }; }
  if (!looking() && window.Notification?.permission === 'granted') {
    const title = t('r.noteTitle', { group: msg.group }), opt = { body: t('r.speaking', { who: msg.who }), tag: 'drop-radio', renotify: true, silent: muted, icon: '/icons/icon-192.png', data: { url: '/radio' } };
    navigator.serviceWorker?.ready.then((reg) => reg.showNotification(title, opt)).catch(() => {});
  }
}
const askNotify = () => { try { if (window.Notification?.permission === 'default') Notification.requestPermission(); } catch {} };
function gone(c, why) {
  const entry = c.entry;
  if (why === 'twice') { c.paused = true; c.online = false; return paint(); } // open in another window: that one listens
  const text = t('r.g.' + (['locked', 'banned', 'denied', 'deleted', 'full'].includes(why) ? why : 'other'));
  if (why === 'deleted' || why === 'banned') { groups = groups.filter((g) => g !== entry); store(); }
  if (cur === c) leaveRoom();
  dropConn(c); paintList(); toast(entry.name + ': ' + text);
}

/* ---------- talking ---------- */
function startSending() {
  const c = cur, state = newState();
  const feed = resampler(ac.sampleRate, (frame) => {
    const packed = encode(frame, state);
    sendChain = sendChain.then(async () => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, c.key, packed));
      const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
      if (cur === c && c.ws?.readyState === 1) c.ws.send(out);
    }).catch(() => {});
  });
  const from = ac.currentTime + 0.1; // leave the "you're on" beep out of the recording
  mic.tap.port.onmessage = (e) => { if (ac.currentTime >= from) feed(e.data); };
}
function stopSending() {
  if (mic) mic.tap.port.onmessage = null;
  clearTimeout(micIdle); micIdle = setTimeout(closeMic, 45_000); // the microphone is let go after a quiet while
}
async function press() {
  if (pressed || !cur?.online) return;
  audio();
  if (cur.talker && cur.talker !== did) { beep(220, 180); return toast(t('r.busy')); }
  if (audible) finish(audible);
  pressed = true; audible = null; stopPlaying(); signal(null); paint();
  try { await openMic(); }
  catch (e) {
    pressed = false; paint();
    return toast(t(e?.name === 'NotFoundError' ? 'r.noMic' : e?.name === 'NotAllowedError' ? 'r.micBlocked' : 'r.micFail'));
  }
  if (pressed && !asking && !floor) { asking = true; tx({ t: 'talk' }); }
}
function release() {
  if (!pressed) return;
  pressed = false; asking = false;
  if (floor) {
    floor = false; const c = cur; stopSending();
    c.talker = ''; c.sent = Date.now(); setTimeout(paint, 8100);
    sendChain = sendChain.then(() => { tx({ t: 'end' }, c); }); // after the last frames have left
  }
  paint();
}

/* ---------- screens ---------- */
let wake = null;
let eco = localStorage.getItem('radioEco') === '1', touched = Date.now();
async function keepAwake(on) {
  touched = Date.now();
  window.DropApp?.keepScreen?.(on && looking()); // the Android app: the page's own request is not honoured there
  try {
    if (on && looking()) wake = await navigator.wakeLock?.request('screen');
    else { await wake?.release(); wake = null; }
  } catch {}
}

function openRoom(entry) {
  audio(); // inside the tap that opened the group, so incoming voice can play
  if (cur && cur.entry !== entry) release();
  const c = ensureConn(entry);
  cur = c;
  if (c.paused) connect(c);
  document.body.classList.add('in');
  $('#list').hidden = true; $('#room').hidden = false;
  $('#inviteBox').hidden = true; $('#settings').hidden = true; $('#signal').hidden = true;
  $('#title').textContent = entry.name;
  keepAwake(true); paint(); paintInbox();
}
const enterRoom = async (entry) => openRoom(entry);
function leaveRoom() {
  release(); stopPlaying(); cur = null;
  closeMic(); keepAwake(false); setDark(false);
  document.body.classList.remove('in');
  $('#room').hidden = true; $('#list').hidden = false;
  paintList(); paintInbox();
}

function paintList() {
  const box = $('#groups'); box.replaceChildren();
  $('#empty').hidden = !!groups.length;
  for (const g of groups) {
    const c = conns.get(g.code), talking = c?.talker && c.talker !== did;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'group' + (talking ? ' talk' : '') + (cur?.entry === g ? ' sel' : '');
    const n = document.createElement('b'); n.textContent = g.name;
    const s = document.createElement('span'); s.className = 'muted';
    s.textContent = talking ? '🔊 ' + nameOf(c, c.talker) : c?.online ? t('r.online', { n: Math.max(0, c.peers.length - 1) }) : g.ownerKey ? t('r.admin') : '';
    b.append(n, s); b.onclick = () => openRoom(g); box.append(b);
  }
}
function paint() {
  paintList();
  const c = cur; if (!c) return;
  const talker = c.peers.find((p) => p.id === c.talker);
  const listening = !!c.talker && c.talker !== did;
  const names = (how) => c.peers.filter((p) => c.heard.get(p.id) === how).map((p) => p.name);
  const line = (key, list) => list.length && t(list.length > 1 ? key + 'N' : key, { names: list.join(', ') });
  const away = (c.entry.state?.members || []).filter((id) => id !== did && !c.peers.some((p) => p.id === id)).map((id) => c.entry.names?.[id]).filter(Boolean);
  const loud = names('loud');
  $('#hearers').textContent = floor || Date.now() - c.sent < 8000
    ? [loud.length && t('r.hears', { names: loud.join(', ') }), line('r.notHear', names('quiet')), line('r.muted', names('muted')), line('r.offline', away)].filter(Boolean).join(' · ') : '';
  const text = c.wait ? t('r.waitAdmin') : !c.online ? t('r.connecting') : floor ? t('r.talking') : listening ? '🔊 ' + t('r.speaking', { who: talker?.name || '' }) : t(c.peers.length < 2 ? 'r.alone' : 'r.ptt');
  const waiting = inbox.list().length;
  $('#status').textContent = text; $('#darkStatus').textContent = waiting ? text + ' · ' + t('r.waiting', { n: waiting }) : text;
  $('#status').className = 'status' + (floor ? ' me' : listening ? ' live' : '');
  $('#ptt').className = 'ptt' + (floor || pressed ? ' on' : listening ? ' listen' : !c.online ? ' off' : '');

  const people = $('#people'); people.replaceChildren();
  for (const p of c.peers) {
    const kickable = c.owner && p.id !== did;
    const x = document.createElement(kickable ? 'button' : 'span');
    x.textContent = p.name + (p.id === did ? ' ' + t('r.you') : '') + (p.owner ? ' ★' : '');
    if (p.id === c.talker) x.className = p.id === did ? 'talk mine' : 'talk';
    if (kickable) { x.type = 'button'; x.title = t('r.kickTitle'); x.onclick = () => { if (confirm(t('r.kickAsk', { name: p.name }))) tx({ t: 'kick', id: p.id }); }; }
    people.append(x);
  }

  const asks = $('#asks'); asks.replaceChildren();
  for (const a of c.asks) {
    const row = document.createElement('div'); row.className = 'box ask';
    const n = document.createElement('b'); n.textContent = t('r.asks', { name: a.name });
    row.append(n);
    for (const [label, ok, cls] of [[t('r.no'), false, 'pill'], [t('r.let'), true, 'pill solid']]) {
      const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label;
      b.onclick = () => { tx({ t: 'allow', id: a.id, ok }); c.asks = c.asks.filter((z) => z !== a); paint(); };
      row.append(b);
    }
    asks.append(row);
  }

  $('#ownerSet').hidden = !c.owner; $('#leave').hidden = c.owner;
  $('#locked').checked = !!c.entry.state?.locked; $('#approval').checked = !!c.entry.state?.approval;
}

const inviteLink = () => location.origin + '/radio#' + pretty(cur.entry.code) + '&n=' + encodeURIComponent(cur.entry.name);
async function showInvite() {
  const box = $('#inviteBox'); box.hidden = !box.hidden; $('#settings').hidden = true;
  if (box.hidden) return;
  $('#codeText').textContent = pretty(cur.entry.code);
  $('#share').hidden = !navigator.share;
  $('#qr').innerHTML = await window.DropQR.svg(inviteLink()); // drawn here: the code never goes to the server
  box.scrollIntoView({ behavior: 'smooth' });
}

function setDark(on) {
  $('#dark').hidden = !on;
  if (on) $('#darkSlot').append($('#ptt')); else $('#stage').insertBefore($('#ptt'), $('#darkBtn'));
}

function addGroup(code, name, owner) {
  let g = groups.find((x) => x.code === code);
  if (!g) {
    g = { code, name: name || t('r.group') + ' ' + code.slice(0, 4) };
    if (owner) g.ownerKey = hex(crypto.getRandomValues(new Uint8Array(16)));
    groups.push(g); store(); paintList(); window.DropNudge?.();
  }
  return g;
}

/* ---------- wiring ---------- */
/* ----- name, new group, joining (by QR or by code) ----- */
const savedName = () => (localStorage.getItem('radioName') || localStorage.getItem('name') || '').trim();
const paintMe = () => { $('#meBtn .muted').textContent = myName(); };
const setName = (v) => { if (v.trim()) localStorage.setItem('radioName', v.trim()); else localStorage.removeItem('radioName'); $('#myName').value = savedName(); paintMe(); for (const c of conns.values()) tx({ t: 'name', name: myName() }, c); handOver(); };
function openDlg(id) {
  const d = $(id), who = d.querySelector('.who');
  if (who) { who.value = ''; who.hidden = !!savedName(); } // the name is asked here only until there is one
  d.showModal();
}
const takeName = (d) => { const who = d.querySelector('.who'); if (!who.hidden && who.value.trim()) setName(who.value); };
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
$('#myName').placeholder = myName();
setName(savedName());
/* ----- the three dots ----- */
const menu = $('#menuPop');
for (const b of document.querySelectorAll('.dots')) b.onclick = (e) => {
  e.stopPropagation();
  if (!menu.hidden) return void (menu.hidden = true);
  const room = !!b.closest('#room'), box = b.getBoundingClientRect();
  for (const x of menu.querySelectorAll('[data-room]')) x.hidden = !room;
  for (const x of menu.querySelectorAll('[data-list]:not([data-info])')) x.hidden = room;
  menu.querySelector('[data-info]').hidden = room || !window.DropInfo;
  menu.style.top = box.bottom + 6 + 'px';
  menu.style.left = Math.max(12, box.right - Math.min(290, innerWidth - 24)) + 'px';
  menu.hidden = false;
};
addEventListener('click', (e) => { // a tap outside, or on an action, closes it; a switch or the theme stays open
  if (!menu.contains(e.target) || e.target.closest('button.mi')) menu.hidden = true;
});
$('#meBtn').onclick = () => { $('#myName').value = savedName(); openDlg('#meDlg'); };
$('#meForm').onsubmit = (e) => { e.preventDefault(); setName($('#myName').value); $('#meDlg').close(); };
$('#openNew').onclick = () => { $('#newName').value = ''; openDlg('#newDlg'); };
$('#newForm').onsubmit = (e) => {
  e.preventDefault(); takeName($('#newDlg')); $('#newDlg').close();
  const code = rnd(12).map((b) => ALPHA[b % ALPHA.length]).join('');
  askNotify(); enterRoom(addGroup(code, $('#newName').value.trim(), true)).then(showInvite);
};
function joinWith(inv) {
  takeName($('#joinDlg')); $('#joinDlg').close(); askNotify();
  enterRoom(addGroup(inv.code, inv.name));
}
$('#openJoin').onclick = () => { $('#joinCode').value = ''; openDlg('#joinDlg'); };
$('#joinForm').onsubmit = (e) => {
  e.preventDefault();
  const inv = parseInvite($('#joinCode').value);
  if (!inv) return toastIn('#joinDlg', t('r.badCode'));
  joinWith(inv);
};

let scan = null; // { stream, raf }
function stopScan() {
  if (!scan) return;
  cancelAnimationFrame(scan.raf); scan.stream?.getTracks().forEach((t) => t.stop()); scan = null;
  $('#cam').hidden = true; $('#cam').srcObject = null; $('#scanBtn').textContent = t('r.scan');
}
const loadJsQR = () => (window.jsQR ? Promise.resolve() : new Promise((ok, no) => { const el = document.createElement('script'); el.src = '/vendor/jsqr.js'; el.onload = ok; el.onerror = no; document.head.append(el); }));
const camMsg = (e) => t(e?.name === 'NotFoundError' ? 'r.camNone' : e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'r.camBlocked' : 'r.camFail');
async function toggleScan() {
  if (scan) return stopScan();
  const mine = (scan = { stream: null, raf: 0 });
  try {
    await loadJsQR();
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    if (scan !== mine) return stream.getTracks().forEach((t) => t.stop()); // closed while the camera was opening
    mine.stream = stream;
  } catch (e) { if (scan === mine) { scan = null; toastIn('#joinDlg', camMsg(e)); } return; }
  const video = $('#cam'), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  video.srcObject = mine.stream; video.hidden = false; $('#scanBtn').textContent = t('r.scanOff');
  video.play().catch(() => {});
  const tick = () => {
    if (scan !== mine) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const k = Math.min(1, 640 / video.videoWidth);
      canvas.width = video.videoWidth * k; canvas.height = video.videoHeight * k;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const hit = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      const inv = hit?.data && /\/radio#/.test(hit.data) ? parseInvite(hit.data) : null;
      if (inv) { stopScan(); audio(); return joinWith(inv); }
    }
    mine.raf = requestAnimationFrame(tick);
  };
  tick();
}
$('#scanBtn').onclick = () => { audio(); toggleScan(); }; // the tap also lets incoming voice play later
$('#joinDlg').addEventListener('close', stopScan);
window.dropBackground = (on) => {
  away = on;
  if (!on) return void wakeUp(true);
  release(); stopPlaying(); stopScan(); for (const c of conns.values()) finish(c); closeMic(); handOver();
  for (const c of conns.values()) { c.paused = true; c.online = false; c.talker = ''; clearTimeout(c.retry); c.ws?.close(); c.ws = null; }
  audible = null; paint();
};
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') stopScan(); });
// a device without a camera is not offered scanning
navigator.mediaDevices?.enumerateDevices?.().then((d) => { if (!d.some((x) => x.kind === 'videoinput')) $('#scanBtn').hidden = true; }).catch(() => {});
if (!navigator.mediaDevices?.getUserMedia) $('#scanBtn').hidden = true;

for (const b of document.querySelectorAll('.mutebtn')) b.onclick = () => { setMuted(!muted); toast(t(muted ? 'r.quietToast' : 'r.soundToast')); };
$('#mutedSw').checked = muted; $('#mutedSw').onchange = (e) => setMuted(e.target.checked);
$('#ecoSw').checked = eco;
$('#ecoSw').onchange = (e) => {
  eco = e.target.checked; localStorage.setItem('radioEco', eco ? '1' : '0'); window.dropTheme?.();
};
for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => { touched = Date.now(); }, true);
setInterval(() => { // left alone in a group the screen goes black but stays on, so nothing needs unlocking
  if (cur && !floor && !pressed && looking() && $('#dark').hidden && $('#menuPop').hidden && !document.querySelector('dialog[open]') && Date.now() - touched > 30000) setDark(true);
}, 5000);
$('#ringSw').checked = ringFirst;
$('#ringSw').onchange = (e) => { ringFirst = e.target.checked; localStorage.setItem('radioRing', ringFirst ? '1' : '0'); handOver(); if (ringFirst) { audio(); hiss(); } };
paintMute();
let shownList = '';
const reload = () => inbox.refresh().then((l) => {
  const now = l.map((x) => x.key + x.at).join();
  if (now !== shownList && !playing) { shownList = now; paintInbox(); paint(); }
});
reload();
setInterval(() => { if (document.visibilityState === 'visible') reload(); }, 5000); // the phone app may have added one
$('#back').onclick = () => { menu.hidden = true; leaveRoom(); };
$('#invite').onclick = showInvite;
$('#menu').onclick = () => { $('#settings').hidden = !$('#settings').hidden; $('#inviteBox').hidden = true; if (!$('#settings').hidden) $('#settings').scrollIntoView({ behavior: 'smooth' }); };
$('#copyLink').onclick = () => navigator.clipboard.writeText(inviteLink()).then(() => toast(t('r.copied')), () => toast(t('r.copyFail')));
$('#share').onclick = () => navigator.share({ title: t('r.shareTitle', { name: cur.entry.name }), url: inviteLink() }).catch(() => {});
$('#locked').onchange = (e) => tx({ t: 'set', locked: e.target.checked });
$('#approval').onchange = (e) => tx({ t: 'set', approval: e.target.checked });
const forget = (message) => { const c = cur; tx({ t: message }, c); groups = groups.filter((g) => g !== c.entry); store(); leaveRoom(); dropConn(c); paintList(); };
$('#leave').onclick = () => { if (confirm(t('r.leaveAsk'))) forget('leave'); };
$('#del').onclick = () => {
  if (!cur.online) return toast(t('r.waitNet'));
  if (confirm(t('r.delAsk'))) forget('delete');
};
$('#darkBtn').onclick = () => setDark(true);
$('#darkOff').onclick = () => setDark(false);

const ptt = $('#ptt');
ptt.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); try { ptt.setPointerCapture(e.pointerId); } catch {} press(); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) ptt.addEventListener(ev, release);
ptt.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { if (e.code === 'Space' && cur && !document.querySelector('dialog[open]') && !/INPUT/.test(e.target.tagName)) { e.preventDefault(); if (!e.repeat) press(); } });
addEventListener('keyup', (e) => { if (e.code === 'Space' && cur && !/INPUT/.test(e.target.tagName)) { e.preventDefault(); release(); } });
addEventListener('blur', release);
addEventListener('pointerdown', () => { audio(); }); // any tap lets voice from all groups play
function wakeUp(force) { // back on screen: reconnect whatever dropped
  if (force !== true && !looking()) return;
  if (window.DropApp?.muted) muted = window.DropApp.muted(); // may have been changed from the notification
  $('#mutedSw').checked = muted; paintMute(); reload(); setTimeout(reload, 1500);
  if (ac) audio();
  note?.close();
  if (cur) keepAwake(true);
  for (const c of conns.values()) if (c.id && (!c.ws || c.ws.readyState > 1)) connect(c);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') release(); else wakeUp(); });
addEventListener('message', (e) => { // the hub / program says whether this page is on screen
  if (e.source !== parent || !embedded || !e.data) return;
  if (e.data.drop === 'tap') return void audio(); // the user touched the page around us: voice may play
  if (e.data.drop !== 'view') return;
  shown = !!e.data.on;
  if (!shown) { release(); stopScan(); keepAwake(false); for (const d of document.querySelectorAll('dialog[open]')) d.close(); return; }
  wakeUp();
  if (e.data.code) { const g = groups.find((x) => x.code === e.data.code); if (g) openRoom(g); }
});
setInterval(() => { // a silently dead connection (changed network) is noticed: the last ping got no answer
  for (const c of conns.values()) {
    if (c.ws?.readyState !== 1) continue;
    if (c.pinged && c.seen < c.pinged) { c.ws.close(); continue; }
    c.pinged = Date.now(); tx({ t: 'ping' }, c);
  }
}, 15_000);
// another window of this device added or removed a group
addEventListener('storage', (e) => {
  if (e.key !== 'radioGroups') return;
  const next = load();
  for (const c of [...conns.values()]) { const g = next.find((x) => x.code === c.entry.code); if (g) c.entry = g; else { if (cur === c) leaveRoom(); dropConn(c); } }
  groups = next.map((g) => conns.get(g.code)?.entry || g);
  groups.slice(0, MAX_LISTEN).forEach(ensureConn); paintList();
  if (groups.length) window.DropNudge?.();
});

if (new URLSearchParams(location.search).get('hub') === '1' && parent !== window) {
  $('#home').hidden = false; $('#home').onclick = () => parent.postMessage({ drop: 'home' }, '*');
}
groups.slice(0, MAX_LISTEN).forEach(ensureConn);
paintList();
window.dropReady = true; handOver();
if (window.DropApp) $('#foot').dataset.i18n = 'r.footApp';
/* ----- language ----- */
const paintLang = () => {
  $('#myName').placeholder = t(/iPad|Tablet/i.test(navigator.userAgent) ? 'r.dev.tablet' : /Mobi|iPhone|Android/i.test(navigator.userAgent) ? 'r.dev.phone' : 'r.dev.computer');
  paintMe(); paintMute(); paintList(); paint(); paintInbox();
};
addEventListener('drop-lang', paintLang);
applyI18n();
if (embedded) parent.postMessage({ drop: 'radio', ready: true }, '*');
// opened from an invite link: the code is taken out of the address bar and the group is kept on this device
const invited = parseInvite(location.hash);
if (invited) {
  history.replaceState(null, '', location.pathname + location.search);
  const g = addGroup(invited.code, invited.name);
  ensureConn(g); paintList();
  toast(t('r.added', { name: g.name }));
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
