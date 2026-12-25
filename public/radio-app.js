// Walkie-talkie page. The group's code stays on the members' devices (and after "#" in an invite link, which browsers
// never send to a server). The server sees only a one-way id made from it and sealed voice frames it cannot open.
import { RATE, FRAME, encode, decode, newState, resampler } from './radio-audio.js';

const $ = (s) => document.querySelector(s);
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alikes (i/l/1, o/0)
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))];
const hex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, '0')).join('');
const pretty = (c) => c.match(/.{4}/g).join('-');

const load = () => { try { return JSON.parse(localStorage.getItem('radioGroups')) || []; } catch { return []; } };
let groups = load();
const store = () => localStorage.setItem('radioGroups', JSON.stringify(groups));
const did = localStorage.getItem('radioDid') || hex(crypto.getRandomValues(new Uint8Array(8)));
localStorage.setItem('radioDid', did);
const myName = () => $('#myName').value.trim() || (/iPad|Tablet/i.test(navigator.userAgent) ? 'პლანშეტი' : /Mobi|iPhone|Android/i.test(navigator.userAgent) ? 'ტელეფონი' : 'კომპიუტერი');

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
function play(pcm) {
  if (!ac) return;
  const buf = ac.createBuffer(1, pcm.length, RATE);
  buf.copyToChannel(pcm, 0);
  const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination);
  const now = ac.currentTime;
  if (playAt < now + 0.02 || playAt > now + 1.5) playAt = now + 0.18; // a small cushion against network jitter; never fall far behind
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

/* ---------- connection to one group ---------- */
let cur = null; // { entry, key, id, ws, online, peers, talker, owner, asks, retry }
let pressed = false, floor = false, asking = false;
let sendChain = Promise.resolve(), recvChain = Promise.resolve();

const tx = (m) => cur?.ws?.readyState === 1 && cur.ws.send(JSON.stringify(m));

function connect() {
  const c = cur;
  if (!c) return;
  clearTimeout(c.retry);
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/radio-ws');
  ws.binaryType = 'arraybuffer';
  c.ws = ws; c.seen = Date.now();
  ws.onopen = () => tx({ t: 'join', group: c.id, did, name: myName(), ownerKey: c.entry.ownerKey, create: !!c.entry.ownerKey, state: c.entry.state });
  ws.onmessage = (e) => {
    if (cur !== c || c.ws !== ws) return;
    c.seen = Date.now();
    if (typeof e.data !== 'string') {
      recvChain = recvChain.then(async () => {
        const u = new Uint8Array(e.data);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, c.key, u.subarray(12));
        if (cur === c) play(decode(new Uint8Array(plain)));
      }).catch(() => {}); // a frame that does not open (someone without the code) is ignored
      return;
    }
    const m = JSON.parse(e.data);
    if (m.t === 'hello') { c.online = true; c.wait = false; c.talker = m.talker; }
    else if (m.t === 'wait') c.wait = true;
    else if (m.t === 'state') {
      c.peers = m.peers; c.owner = m.owner;
      if (!c.entry.state || m.state.rev >= c.entry.state.rev) { c.entry.state = m.state; store(); }
    }
    else if (m.t === 'talking') { c.talker = m.id; playAt = 0; beep(660); navigator.vibrate?.(60); }
    else if (m.t === 'free') {
      if (m.id === did && floor) { floor = false; pressed = false; stopSending(); toast('გადაცემა დასრულდა (ერთ ჯერზე 1 წუთამდე)'); }
      else if (c.talker && m.id !== did) beep(440);
      c.talker = '';
    }
    else if (m.t === 'floor') {
      asking = false;
      if (!pressed) tx({ t: 'end' }); else { floor = true; c.talker = did; beep(880); startSending(); }
    }
    else if (m.t === 'busy') { asking = false; pressed = false; beep(220, 180); toast('სხვა ლაპარაკობს, დაელოდე'); }
    else if (m.t === 'ask') { if (!c.asks.some((a) => a.id === m.id)) c.asks.push(m); beep(990); }
    else if (m.t === 'ask-') c.asks = c.asks.filter((a) => a.id !== m.id);
    else if (m.t === 'gone') return gone(m.why);
    paint();
  };
  ws.onclose = () => {
    if (cur !== c || c.ws !== ws) return;
    c.online = false; c.talker = ''; floor = false; pressed = false; asking = false; stopSending(); paint();
    c.retry = setTimeout(connect, 2000);
  };
}
function gone(why) {
  const entry = cur.entry;
  const text = { locked: 'ჯგუფში ახალი წევრები დაბლოკილია', banned: 'ადმინმა ჯგუფიდან ამოგიღო', denied: 'ადმინმა არ დაგამატა', deleted: 'ჯგუფი წაიშალა', full: 'ჯგუფი სავსეა (10 მოწყობილობა)', twice: 'ჯგუფი სხვა ფანჯარაში გაიხსნა' }[why] || 'კავშირი დასრულდა';
  if (why === 'deleted' || why === 'banned') { groups = groups.filter((g) => g !== entry); store(); }
  leaveRoom(); toast(text);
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
      if (cur === c && c.ws.readyState === 1) c.ws.send(out);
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
  if (cur.talker && cur.talker !== did) { beep(220, 180); return toast('სხვა ლაპარაკობს, დაელოდე'); }
  pressed = true; paint();
  try { await openMic(); }
  catch (e) {
    pressed = false; paint();
    return toast(e?.name === 'NotFoundError' ? 'მიკროფონი ვერ მოიძებნა' : e?.name === 'NotAllowedError' ? 'მიკროფონზე წვდომა დაბლოკილია: ჩართე ბრაუზერის ნებართვებში' : 'მიკროფონი ვერ ჩაირთო');
  }
  if (pressed && !asking && !floor) { asking = true; tx({ t: 'talk' }); }
}
function release() {
  if (!pressed) return;
  pressed = false; asking = false;
  if (floor) {
    floor = false; const c = cur; stopSending();
    c.talker = '';
    sendChain = sendChain.then(() => { if (cur === c) tx({ t: 'end' }); }); // after the last frames have left
  }
  paint();
}

/* ---------- screens ---------- */
let wake = null;
async function keepAwake(on) {
  try {
    if (on && document.visibilityState === 'visible') wake = await navigator.wakeLock?.request('screen');
    else { await wake?.release(); wake = null; }
  } catch {}
}

async function enterRoom(entry) {
  audio(); // inside the tap that opened the group, so incoming voice can play
  const { id, key } = await derive(entry.code);
  cur = { entry, id, key, online: false, peers: [], talker: '', owner: !!entry.ownerKey, asks: [] };
  $('#list').hidden = true; $('#room').hidden = false;
  $('#inviteBox').hidden = true; $('#settings').hidden = true;
  $('#title').textContent = entry.name;
  keepAwake(true); connect(); paint();
}
function leaveRoom() {
  const c = cur;
  release(); cur = null;
  if (c) { clearTimeout(c.retry); c.ws?.close(); }
  closeMic(); keepAwake(false); setDark(false);
  $('#room').hidden = true; $('#list').hidden = false;
  paintList();
}

function paintList() {
  const box = $('#groups'); box.replaceChildren();
  $('#empty').hidden = !!groups.length;
  for (const g of groups) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'group';
    const n = document.createElement('b'); n.textContent = g.name;
    const s = document.createElement('span'); s.className = 'muted'; s.textContent = g.ownerKey ? 'ადმინი ›' : '›';
    b.append(n, s); b.onclick = () => enterRoom(g); box.append(b);
  }
}
function paint() {
  const c = cur; if (!c) return;
  const talker = c.peers.find((p) => p.id === c.talker);
  const listening = !!c.talker && c.talker !== did;
  const text = c.wait ? 'ელოდება ადმინის დადასტურებას…' : !c.online ? 'უკავშირდება…' : floor ? 'ლაპარაკობ' : listening ? 'ლაპარაკობს ' + (talker?.name || '') : c.peers.length < 2 ? 'ჯგუფში ჯერ მარტო ხარ' : 'დააჭირე და ილაპარაკე';
  $('#status').textContent = text; $('#darkStatus').textContent = text;
  $('#ptt').className = 'ptt' + (floor || pressed ? ' on' : listening ? ' listen' : !c.online ? ' off' : '');

  const people = $('#people'); people.replaceChildren();
  for (const p of c.peers) {
    const kickable = c.owner && p.id !== did;
    const x = document.createElement(kickable ? 'button' : 'span');
    x.textContent = p.name + (p.id === did ? ' (შენ)' : '') + (p.owner ? ' ★' : '');
    if (p.id === c.talker) x.className = 'talk';
    if (kickable) { x.type = 'button'; x.title = 'ჯგუფიდან ამოღება'; x.onclick = () => { if (confirm(p.name + ' ამოვიღოთ ჯგუფიდან?')) tx({ t: 'kick', id: p.id }); }; }
    people.append(x);
  }

  const asks = $('#asks'); asks.replaceChildren();
  for (const a of c.asks) {
    const row = document.createElement('div'); row.className = 'box ask';
    const n = document.createElement('b'); n.textContent = a.name + ' ითხოვს შემოსვლას';
    row.append(n);
    for (const [label, ok, cls] of [['უარი', false, 'pill'], ['შემოუშვი', true, 'pill solid']]) {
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
    g = { code, name: name || 'ჯგუფი ' + code.slice(0, 4) };
    if (owner) g.ownerKey = hex(crypto.getRandomValues(new Uint8Array(16)));
    groups.push(g); store(); paintList();
  }
  return g;
}

/* ---------- wiring ---------- */
/* ----- name, new group, joining (by QR or by code) ----- */
const savedName = () => (localStorage.getItem('radioName') || localStorage.getItem('name') || '').trim();
const paintMe = () => { $('#meBtn').textContent = '👤 ' + myName(); };
const setName = (v) => { if (v.trim()) localStorage.setItem('radioName', v.trim()); else localStorage.removeItem('radioName'); $('#myName').value = savedName(); paintMe(); };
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
$('#meBtn').onclick = () => { $('#myName').value = savedName(); openDlg('#meDlg'); };
$('#meForm').onsubmit = (e) => { e.preventDefault(); setName($('#myName').value); $('#meDlg').close(); };
$('#openNew').onclick = () => { $('#newName').value = ''; openDlg('#newDlg'); };
$('#newForm').onsubmit = (e) => {
  e.preventDefault(); takeName($('#newDlg')); $('#newDlg').close();
  const code = rnd(12).map((b) => ALPHA[b % ALPHA.length]).join('');
  enterRoom(addGroup(code, $('#newName').value.trim(), true)).then(showInvite);
};
function joinWith(inv) {
  takeName($('#joinDlg')); $('#joinDlg').close();
  enterRoom(addGroup(inv.code, inv.name));
}
$('#openJoin').onclick = () => { $('#joinCode').value = ''; openDlg('#joinDlg'); };
$('#joinForm').onsubmit = (e) => {
  e.preventDefault();
  const inv = parseInvite($('#joinCode').value);
  if (!inv) return toastIn('#joinDlg', 'კოდი 12 სიმბოლოა, მაგალითად abcd-efgh-jkmn');
  joinWith(inv);
};

let scan = null; // { stream, raf }
function stopScan() {
  if (!scan) return;
  cancelAnimationFrame(scan.raf); scan.stream?.getTracks().forEach((t) => t.stop()); scan = null;
  $('#cam').hidden = true; $('#cam').srcObject = null; $('#scanBtn').textContent = 'QR კოდის დასკანერება';
}
const loadJsQR = () => (window.jsQR ? Promise.resolve() : new Promise((ok, no) => { const el = document.createElement('script'); el.src = '/vendor/jsqr.js'; el.onload = ok; el.onerror = no; document.head.append(el); }));
const camMsg = (e) => (e?.name === 'NotFoundError' ? 'ამ მოწყობილობაზე კამერა ვერ მოიძებნა. ჩაწერე კოდი'
  : e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'კამერაზე ნებართვა დაბლოკილია. ჩართე ბრაუზერის პარამეტრებში, ან ჩაწერე კოდი'
    : 'კამერა ვერ გაიხსნა. ჩაწერე კოდი');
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
  video.srcObject = mine.stream; video.hidden = false; $('#scanBtn').textContent = 'კამერის გამორთვა';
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
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') stopScan(); });
// a device without a camera is not offered scanning
navigator.mediaDevices?.enumerateDevices?.().then((d) => { if (!d.some((x) => x.kind === 'videoinput')) $('#scanBtn').hidden = true; }).catch(() => {});
if (!navigator.mediaDevices?.getUserMedia) $('#scanBtn').hidden = true;

$('#back').onclick = leaveRoom;
$('#invite').onclick = showInvite;
$('#menu').onclick = () => { $('#settings').hidden = !$('#settings').hidden; $('#inviteBox').hidden = true; if (!$('#settings').hidden) $('#settings').scrollIntoView({ behavior: 'smooth' }); };
$('#copyLink').onclick = () => navigator.clipboard.writeText(inviteLink()).then(() => toast('ბმული დაკოპირდა'), () => toast('ვერ დაკოპირდა: მონიშნე კოდი და ხელით დააკოპირე'));
$('#share').onclick = () => navigator.share({ title: 'რაცია: ' + cur.entry.name, url: inviteLink() }).catch(() => {});
$('#locked').onchange = (e) => tx({ t: 'set', locked: e.target.checked });
$('#approval').onchange = (e) => tx({ t: 'set', approval: e.target.checked });
const forget = (message) => { const entry = cur.entry; tx({ t: message }); groups = groups.filter((g) => g !== entry); store(); leaveRoom(); };
$('#leave').onclick = () => { if (confirm('გახვიდე ჯგუფიდან? ჯგუფი ამ მოწყობილობიდან წაიშლება.')) forget('leave'); };
$('#del').onclick = () => {
  if (!cur.online) return toast('ჯერ კავშირს დაელოდე');
  if (confirm('წაიშალოს ჯგუფი ყველასთვის?')) forget('delete');
};
$('#darkBtn').onclick = () => setDark(true);
$('#darkOff').onclick = () => setDark(false);

const ptt = $('#ptt');
ptt.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); try { ptt.setPointerCapture(e.pointerId); } catch {} press(); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) ptt.addEventListener(ev, release);
ptt.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { if (e.code === 'Space' && cur && !/INPUT/.test(e.target.tagName)) { e.preventDefault(); if (!e.repeat) press(); } });
addEventListener('keyup', (e) => { if (e.code === 'Space' && cur && !/INPUT/.test(e.target.tagName)) { e.preventDefault(); release(); } });
addEventListener('blur', release);
addEventListener('pointerdown', () => { if (ac) audio(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return release();
  if (!cur) return;
  audio(); keepAwake(true);
  if (!cur.ws || cur.ws.readyState > 1) connect();
});
setInterval(() => { // a silently dead connection (changed network) is noticed and replaced
  if (!cur?.ws || cur.ws.readyState !== 1) return;
  if (Date.now() - cur.seen > 35_000) cur.ws.close(); else tx({ t: 'ping' });
}, 15_000);

if (new URLSearchParams(location.search).get('hub') === '1' && parent !== window) {
  $('#home').hidden = false; $('#home').onclick = () => parent.postMessage({ drop: 'home' }, location.origin);
}
paintList();
// opened from an invite link: the code is taken out of the address bar and the group is kept on this device
const invited = parseInvite(location.hash);
if (invited) {
  history.replaceState(null, '', location.pathname + location.search);
  const g = addGroup(invited.code, invited.name);
  toast('ჯგუფი დაემატა: ' + g.name + '. შესასვლელად დააჭირე');
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
