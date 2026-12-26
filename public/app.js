import { fmtSize, idb, getDir, dirPermission, saveToDir } from '/common.js';
import * as E from '/e2e.js';

const $ = (s) => document.querySelector(s);
const VERSION = $('meta[name=v]').content;

const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  clip: svg('<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>'),
  send: svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  down: svg('<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>'),
  exit: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
  cam: svg('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'),
  vid: svg('<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4z"/>'),
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  share: svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>'),
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  menu: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  panel: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16"/>'),
  refresh: svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
  qr: svg('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h3v3M20 14v.01M14 20h.01M17 20h3v-3"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
};
$('#icQr').innerHTML = I.qr; $('#chQr').innerHTML = I.qr;
$('#setBtn').innerHTML = I.gear;
$('#menuBtn').innerHTML = I.menu; $('#nextAddr').innerHTML = I.refresh; $('#addRoomBtn').innerHTML = I.plus; $('#spClose').innerHTML = I.x;
$('#storeToggle').insertAdjacentHTML('afterbegin', I.panel); $('#storeBack').innerHTML = I.x;
$('#attach').innerHTML = I.clip;
$('#icRoom').innerHTML = I.gear; $('#icExit').innerHTML = I.exit; $('#exIc').innerHTML = I.exit;
$('#icFile').innerHTML = I.file; $('#icCam').innerHTML = I.cam; $('#icVid').innerHTML = I.vid;
$('#qrX').innerHTML = I.x; $('#copyUrl').innerHTML = I.copy; $('#shareUrl').innerHTML = I.share;
$('#send').innerHTML = I.send;

/* ---------------- identity + room ---------------- */
function deviceName() {
  const u = navigator.userAgent;
  const os = /iPhone|iPad/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '';
  const br = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser';
  return [os, br].filter(Boolean).join(' · ');
}
const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const SECURE = location.pathname.startsWith('/secure');
const mem = SECURE ? sessionStorage : localStorage; // encrypted chat: room list and keys live only as long as this tab (one-shot), nothing is kept on the device // /chat = open chat (no encryption, big files), /secure = end-to-end encrypted chat
const RK = SECURE ? 'rooms.s' : 'rooms', CK = SECURE ? 'room.s' : 'room';
const clean = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
// Encrypted rooms: the invite is "code.secret". The secret stays on the devices (link fragment), the server only learns the code.
const parseInvite = (raw) => { const t = String(raw || '').trim(), h = t.includes('#') ? t.slice(t.lastIndexOf('#') + 1) : t, [c, k] = h.split('.'); return { code: clean(c), secret: E.validSecret(k) ? k : '' }; };
const secureShape = /^s[a-z0-9]{14}$/;
const secretOf = (code) => mem.getItem('sk:' + code) || '';
const hashOf = (code) => code + (secretOf(code) ? '.' + secretOf(code) : '');
const freshCode = () => { if (!SECURE) return rand(6); const c = 's' + rand(14); mem.setItem('sk:' + c, E.newSecret()); return c; };
const labelOf = (code) => (secretOf(code) ? '🔒 ' + code.slice(1, 7) : code);
const inMode = (c) => (SECURE ? !!secretOf(c) : !secretOf(c) && !secureShape.test(c));
if (SECURE) document.title = document.title.replace('drop', 'drop 🔒');
if (!SECURE && parseInvite(location.hash).secret) location.replace('/secure' + location.hash); // an encrypted invite belongs on the encrypted page

// per-tab id, so two tabs of one browser still count as two devices
let did = sessionStorage.getItem('did');
if (!did) { did = rand(10); sessionStorage.setItem('did', did); }
let myName = localStorage.getItem('name') || deviceName();

// Several independent rooms at once: each has its own code, socket, devices and items. S = the one on screen.
const rooms = new Map();
let S;
const ownKey = (code) => { let k = mem.getItem('ok:' + code); if (!k) { k = rand(20); mem.setItem('ok:' + code, k); } return k; };
const mk0 = (code, back = false) => ({ back, stored: back, settings: { autoReturn: true, allowDelete: false, allowJoin: true, approval: false }, asks: [], owner: false, ownerId: null, code, secret: secretOf(code), ctx: null, ready: null, q: Promise.resolve(), ws: null, me: null, peers: new Map(), items: [], retry: 0, timer: null, unread: 0 });
const mk = (code, back = false) => { const rm = mk0(code, back); if (rm.secret) rm.ready = E.open(rm.secret).then((c) => (rm.ctx = c)); return rm; };
const saveRooms = () => mem.setItem(RK, JSON.stringify([...rooms.keys()]));
{
  let codes = [];
  try { codes = JSON.parse(mem.getItem(RK) || '[]').map(clean).filter((c) => c.length >= 4); } catch {}
  const old0 = clean(mem.getItem(CK)), inv = parseInvite(location.hash);
  if (SECURE && inv.secret && inv.code.length >= 4) mem.setItem('sk:' + inv.code, inv.secret);
  codes = codes.filter(inMode);
  const old = inMode(old0) ? old0 : '', hash = inMode(inv.code) ? inv.code : '';
  // Every new session (a freshly opened tab or app window) starts on a brand-new code, so nobody drifts back into an old
  // chat unasked. Only an invitation link (…#code) carries a code over, and then only that one.
  if (old.length >= 4 && !codes.includes(old)) codes.push(old);
  const stored = new Set(codes); // these are the rooms this device was already in: it comes back to them (the owner's setting decides if it may)
  if (hash.length >= 4 && !codes.includes(hash)) codes.push(hash);
  if (!codes.length) codes.push(freshCode());
  codes.forEach((c) => rooms.set(c, mk(c, stored.has(c))));
  S = rooms.get(hash.length >= 4 ? hash : rooms.has(old) ? old : codes[0]);
  saveRooms(); mem.setItem(CK, S.code); history.replaceState(null, '', '#' + hashOf(S.code));
}
let pending = 0;
let tab = 'chat';
let stick = true;
const wide = matchMedia('(min-width: 900px)'); // desktop: chat and storage side by side
const chatVisible = () => wide.matches || tab === 'chat';

/* ---------------- helpers ---------------- */
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const fmtTime = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtDay = (t) => { const d = new Date(t); return d.toDateString() === new Date().toDateString() ? fmtTime(t) : d.toLocaleDateString([], { day: 'numeric', month: 'short' }); };
const who = (it) => (it.did === did ? 'შენ' : it.by || 'მოწყობილობა');
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2000);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = el('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast('დაკოპირდა');
}
function linkify(text) {
  const frag = document.createDocumentFragment();
  text.split(/(https?:\/\/[^\s<>"]+)/g).forEach((part, i) => {
    if (i % 2) { const a = el('a'); a.href = part; a.textContent = part; a.target = '_blank'; a.rel = 'noopener noreferrer'; frag.append(a); }
    else frag.append(part);
  });
  return frag;
}
const actBtn = (icon, label, fn) => { const b = el('button', 'icon', icon); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.onclick = fn; return b; };
function askConfirm(title, text, yes = 'წაშლა') {
  return new Promise((ok) => {
    const d = $('#cfDlg'); $('#cfTitle').textContent = title; $('#cfText').textContent = text; $('#cfYes').textContent = yes;
    const done = (v) => { d.close(); ok(v); };
    $('#cfYes').onclick = () => done(true); $('#cfNo').onclick = () => done(false); d.oncancel = () => ok(false);
    d.showModal();
  });
}
const remove = async (it) => {
  const what = it.kind === 'text' ? 'ეს შეტყობინება' : '„' + it.name + '“';
  if (!(await askConfirm('წავშალო?', what + ' ' + (it.local ? 'წაიშლება ამ მოწყობილობიდან.' : 'ყველა მოწყობილობიდან წაიშლება და ვერ აღდგება.')))) return;
  if (it.local) return delItem(it.id);
  if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify({ t: 'del', id: it.id })); else toast('კავშირი არ არის');
};
const fileSrc = (it) => (it.local ? it.url : `/f/${it.id}`);
const dlSrc = (it) => (it.local ? it.url : `/f/${it.id}?dl=1`);
const download = async (it) => { let u; try { u = it.enc ? await ensureUrl(it) : dlSrc(it); } catch { return toast('ვერ გაიხსნა'); } const a = el('a'); a.href = u; a.download = it.name; a.click(); };
const isVid = (it) => /^video\//.test(it.type) || /\.(mp4|webm|mov|m4v|ogv)$/i.test(it.name);
const isAud = (it) => /^audio\//.test(it.type);
const isPdf = (it) => it.type === 'application/pdf' || /\.pdf$/i.test(it.name);
const canView = (it) => isImg(it) || isVid(it) || isAud(it) || isPdf(it);
const isImg = (it) => /^image\/(png|jpe?g|gif|webp|avif)/.test(it.type);
const extOf = (it) => (it.name.includes('.') ? it.name.split('.').pop().slice(0, 4) : 'file');

/* ---------------- end-to-end decrypt layer ---------------- */
// An item from an encrypted room arrives sealed; whatever cannot be opened with the room secret is dropped, so a stranger who
// reached the room code can neither read nor forge anything.
async function prep(rm, it) {
  if (!rm.secret || it.kind === 'sys') return it;
  try {
    await rm.ready;
    if (it.kind === 'text') it.text = await E.unseal(rm.ctx, it.text);
    else {
      const m = JSON.parse(await E.unseal(rm.ctx, it.meta, 'meta'));
      it.cipher = it.size; it.name = String(m.name || 'file').slice(0, 200); it.type = String(m.type || '').slice(0, 100); it.size = Number(m.size) || 0;
    }
    it.enc = true; it.secure = true; it.room = rm.code; delete it.meta;
    return it;
  } catch { return null; }
}
const encCache = new Map(); // id -> { p: Promise<Blob>, url }
function ensureBlob(it) {
  let c = encCache.get(it.id);
  if (!c) {
    c = { p: (async () => {
      const rm = rooms.get(it.room); if (!rm?.ctx) throw new Error('no key');
      const r = await fetch('/f/' + it.id); if (!r.ok) throw new Error('gone');
      return E.decryptFile(rm.ctx, r, it.type);
    })() };
    encCache.set(it.id, c); c.p.catch(() => encCache.delete(it.id));
  }
  return c.p;
}
async function ensureUrl(it) {
  if (!it.enc) return fileSrc(it);
  const b = await ensureBlob(it), c = encCache.get(it.id);
  return (c.url ||= URL.createObjectURL(b));
}
const setSrc = (node, it, suffix = '') => {
  if (!it.enc) { node.src = fileSrc(it) + suffix; return; }
  ensureUrl(it).then((u) => { node.src = u + suffix; }).catch(() => { node.alt = '⚠'; });
};

document.addEventListener('click', (e) => {
  const d = e.target.closest('[data-close]'); if (d) d.closest('dialog').close();
  if (e.target instanceof HTMLDialogElement) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); } // only a click on the backdrop
});

/* ---------------- this-device store (IndexedDB) ---------------- */
// Off (default): the local copy is wiped the next time the app opens, so it behaves like a session.
// On: received texts and files are also kept in this browser and survive closing it.
let keep = localStorage.getItem('keep') === '1';
let localItems = [];
const savedIds = new Set();
async function loadLocal() {
  try {
    const all = await idb('readonly', (s) => s.getAll()), mine = [];
    for (const r of all) { if (keep && !secureShape.test(r.room)) mine.push(r); else await idb('readwrite', (s) => s.delete(r.id)); } // copies of encrypted rooms are always removed
    mine.forEach((r) => savedIds.add(r.id));
    localItems = mine.map((r) => { const it = { ...r, local: true }; delete it.enc; if (r.blob) it.url = URL.createObjectURL(r.blob); delete it.blob; return it; });
  } catch { /* storage unavailable (private mode): behave as session-only */ }
}
async function persist(it, code = S.code) {
  if (!keep || it.secure || it.local || savedIds.has(it.id)) return; // an encrypted chat is one-shot: nothing of it is saved
  savedIds.add(it.id);
  try {
    const rec = { ...it, room: code }; delete rec.url; delete rec.local; delete rec.enc;
    if (it.kind === 'file') {
      if (it.enc) rec.blob = await ensureBlob(it);
      else { const r = await fetch('/f/' + it.id); if (!r.ok) throw new Error('gone'); rec.blob = await r.blob(); }
    }
    await idb('readwrite', (s) => s.put(rec));
  } catch { savedIds.delete(it.id); }
}
/* ---------------- chat feed ---------------- */
const feed = $('#feed'), scroller = $('#scroll'), pair = $('#pair');
function syncEmpty() { pair.hidden = S.items.length > 0 || pending > 0 || S.peers.size > 1; }
const nearBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140;

function card(it) {
  if (it.kind === 'sys') { const c = el('article', 'card sys'); c.id = 'i' + it.id; const m = el('span', 'sysmsg'); m.append(el('b', null, '👋'), document.createTextNode(it.text)); c.append(m); return c; }
  const mine = it.did === did;
  const c = el('article', 'card ' + (mine ? 'mine' : 'theirs')); c.id = 'i' + it.id;
  if (!mine) { const w = el('div', 'who'); w.textContent = it.by || 'მოწყობილობა'; w.style.setProperty('--h', hue(it.by || '')); c.append(w); }
  const acts = el('div', 'acts');
  acts.append(it.kind === 'text' ? actBtn(I.copy, 'კოპირება', () => copy(it.text)) : actBtn(I.down, 'გადმოწერა', () => download(it)));
  if (canDel(it)) acts.append(actBtn(I.trash, 'წაშლა', () => remove(it)));

  if (it.kind === 'text') {
    const p = el('div', 'txt'); p.append(linkify(it.text)); c.append(p);
  } else {
    if (isVid(it) && !it.enc) {
      const v = el('video', 'thumb'); v.src = fileSrc(it) + '#t=0.1'; v.controls = true; v.preload = 'metadata'; v.playsInline = true;
      c.append(v);
    } else if (isImg(it)) {
      const a = el('a'); a.href = it.enc ? '#' : fileSrc(it); a.target = '_blank'; a.onclick = (e) => { e.preventDefault(); openViewer(it); };
      const img = el('img', 'thumb'); setSrc(img, it); img.loading = 'lazy'; img.alt = it.name;
      img.onload = () => { if (stick && chatVisible()) scroller.scrollTop = scroller.scrollHeight; };
      a.append(img); c.append(a);
    }
    const f = el('div', 'file'); f.append(el('div', 'ico')); f.firstChild.textContent = extOf(it);
    const nm = el('div', 'nm', '<b></b><span></span>');
    nm.firstChild.textContent = it.name; nm.lastChild.textContent = fmtSize(it.size);
    f.append(nm); c.append(f);
    if (canView(it) && !isImg(it)) { f.classList.add('view'); f.title = 'ნახვა'; f.onclick = () => openViewer(it); }
  }
  const foot = el('div', 'foot'), tm = el('span', 'tm'); tm.textContent = fmtTime(it.at); foot.append(acts, tm); c.append(foot);
  return c;
}
function addItem(it, live = true) {
  if (S.items.some((x) => x.id === it.id)) return;
  stick = nearBottom() || it.did === did;
  S.items.push(it);
  const c = card(it); if (!live) c.style.animation = 'none';
  feed.append(c); syncEmpty(); onItemsChanged();
  if (it.kind === 'sys') { if (live && it.at > Date.now() - 15000) playWave(); if (stick && chatVisible()) requestAnimationFrame(() => (scroller.scrollTop = scroller.scrollHeight)); return; }
  if (stick && chatVisible()) requestAnimationFrame(() => (scroller.scrollTop = scroller.scrollHeight));
  if (live && it.did !== did) incomingAlert(it);
  persist(it, S.code); autoSave(it);
}
function setItems(list) {
  const ids = new Set(list.map((i) => i.id));
  const all = [...list, ...localItems.filter((i) => i.room === S.code && !ids.has(i.id))].sort((a, b) => a.at - b.at);
  S.items = []; feed.replaceChildren();
  all.forEach((it) => { S.items.push(it); const c = card(it); c.style.animation = 'none'; feed.append(c); });
  syncEmpty(); onItemsChanged();
  if (chatVisible()) scroller.scrollTop = scroller.scrollHeight;
  list.forEach((x) => { persist(x, S.code); autoSave(x); });
}
function delItem(id) {
  const gone = S.items.find((x) => x.id === id);
  if (gone?.local && gone.url) URL.revokeObjectURL(gone.url);
  localItems = localItems.filter((x) => x.id !== id); savedIds.delete(id);
  { const ec = encCache.get(id); if (ec) { if (ec.url) URL.revokeObjectURL(ec.url); encCache.delete(id); } }
  idb('readwrite', (s) => s.delete(id)).catch(() => {});
  S.items = S.items.filter((x) => x.id !== id);
  document.getElementById('i' + id)?.remove(); syncEmpty(); onItemsChanged();
}
function onItemsChanged() {
  $('#storeCount').textContent = S.items.filter((x) => x.kind === 'file').length || '';
  renderStore();
}

/* ---------------- storage: three views ---------------- */
const CATS = [['image', 'სურათები'], ['video', 'ვიდეო'], ['audio', 'აუდიო'], ['doc', 'დოკუმენტები'], ['archive', 'არქივები'], ['other', 'სხვა']];
function category(it) {
  const t = it.type || '', e = (it.name.split('.').pop() || '').toLowerCase();
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('audio/')) return 'audio';
  if (/^(pdf|docx?|xlsx?|pptx?|txt|md|csv|rtf|odt|ods|odp|epub|json)$/.test(e) || t === 'application/pdf' || t.startsWith('text/')) return 'doc';
  if (/^(zip|rar|7z|tar|gz|tgz|bz2|xz)$/.test(e)) return 'archive';
  return 'other';
}
let query = '';
let view = ['groups', 'list', 'grid'].includes(localStorage.getItem('view')) ? localStorage.getItem('view') : 'groups';

function tile(it) {
  const t = el('a', 'tile' + (isImg(it) || (isVid(it) && !it.enc) ? '' : ' doc')); t.href = it.enc ? '#' : fileSrc(it); t.target = '_blank'; t.title = `${it.name} · ${who(it)}`;
  if (canView(it)) { t.classList.add('pv'); t.onclick = (e) => { e.preventDefault(); openViewer(it); }; }
  if (isVid(it) && !it.enc) { const v = el('video'); v.src = fileSrc(it) + '#t=0.5'; v.preload = 'metadata'; v.muted = true; v.playsInline = true; t.append(v, el('span', 'play', '▶')); } else if (isImg(it)) { const img = el('img'); setSrc(img, it); img.loading = 'lazy'; img.alt = it.name; t.append(img); }
  else { const i = el('div', 'ico'); i.textContent = extOf(it); const b = el('b'); b.textContent = it.name; t.append(i, b); }
  const a = el('div', 'tact');
  a.append(actBtn(I.down, 'გადმოწერა', (e) => { e.preventDefault(); e.stopPropagation(); download(it); }));
  if (canDel(it)) a.append(actBtn(I.trash, 'წაშლა', (e) => { e.preventDefault(); e.stopPropagation(); remove(it); }));
  if (it.enc && !canView(it)) t.onclick = (e) => { e.preventDefault(); download(it); };
  t.append(a); return t;
}
function row(it) {
  const r = el('div', 'row'); const ico = el('div', 'ico');
  if (isImg(it)) { const img = el('img'); setSrc(img, it); img.loading = 'lazy'; img.alt = ''; ico.append(img); } else ico.textContent = extOf(it);
  r.append(ico);
  const nm = el('div', 'nm', '<a></a><span></span>');
  nm.firstChild.textContent = it.name; nm.firstChild.href = it.enc ? '#' : fileSrc(it); nm.firstChild.target = '_blank';
  if (canView(it)) nm.firstChild.onclick = (e) => { e.preventDefault(); openViewer(it); };
  else if (it.enc) nm.firstChild.onclick = (e) => { e.preventDefault(); download(it); };
  nm.lastChild.textContent = `${fmtSize(it.size)} · ${who(it)} · ${fmtDay(it.at)}`;
  const a = el('div', 'acts');
  a.append(actBtn(I.down, 'გადმოწერა', () => download(it)), !canDel(it) ? el('span') : actBtn(I.trash, 'წაშლა', () => remove(it)));
  r.append(nm, a); return r;
}
function renderStore() {
  document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  const out = $('#groups'); out.replaceChildren();
  const files = S.items.filter((x) => x.kind === 'file' && x.name.toLowerCase().includes(query)).sort((a, b) => b.at - a.at);
  if (!files.length) {
    out.append(el('div', 'store-empty', query ? 'ვერაფერი მოიძებნა' : 'საცავი ცარიელია.<br>აქ გამოჩნდება ყველა გადმოგზავნილი ფაილი.'));
    return;
  }
  if (view === 'list') {
    const rows = el('div', 'rows'); files.forEach((it) => rows.append(row(it))); out.append(rows);
  } else if (view === 'grid') {
    const grid = el('div', 'grid'); files.forEach((it) => grid.append(tile(it))); out.append(grid);
  } else {
    for (const [key, label] of CATS) {
      const list = files.filter((f) => category(f) === key);
      if (!list.length) continue;
      const g = el('section', 'grp'); const h = el('h2'); h.textContent = label; h.append(el('span')); h.lastChild.textContent = list.length; g.append(h);
      if (key === 'image') { const grid = el('div', 'grid'); list.forEach((it) => grid.append(tile(it))); g.append(grid); }
      else { const rows = el('div', 'rows'); list.forEach((it) => rows.append(row(it))); g.append(rows); }
      out.append(g);
    }
  }
}
$('#views').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  view = b.dataset.view; localStorage.setItem('view', view); renderStore();
});
function setTab(t) {
  tab = t;
  document.body.classList.toggle('in-store', t === 'store');
  renderStore();
  if (t === 'chat') scroller.scrollTop = scroller.scrollHeight;
}
/* storage column: collapses on desktop, becomes its own screen on a phone */
const storeOff = () => localStorage.getItem('storeOff') === '1';
document.body.classList.toggle('store-off', storeOff());
function toggleStore() {
  if (wide.matches) {
    const off = !document.body.classList.contains('store-off');
    document.body.classList.toggle('store-off', off); localStorage.setItem('storeOff', off ? '1' : '0');
    if (!off) renderStore();
  } else setTab(tab === 'store' ? 'chat' : 'store');
}
$('#storeToggle').onclick = $('#storeBack').onclick = toggleStore;
wide.addEventListener('change', () => { if (wide.matches) { document.body.classList.remove('in-store'); tab = 'chat'; } });

/* settings: slides in from the right as a fourth column and disappears completely when closed */
const sp = $('#settingsPanel'), spFrame = $('#spFrame');
function openSettings(hash = '') {
  if (!spFrame.getAttribute('src') || hash) spFrame.src = '/settings.html' + hash;
  // on a mid-size screen the storage column steps aside while settings are open, so the chat keeps its room
  if (wide.matches && innerWidth < 1700 && !document.body.classList.contains('store-off')) { document.body.classList.add('store-off'); storeAuto = true; }
  sp.classList.add('open'); sp.setAttribute('aria-hidden', 'false'); document.body.classList.add('sp-open'); closeSide();
}
let storeAuto = false;
function closeSettings() { if (storeAuto) { document.body.classList.remove('store-off'); storeAuto = false; renderStore(); } sp.classList.remove('open'); sp.setAttribute('aria-hidden', 'true'); document.body.classList.remove('sp-open'); }
$('#setBtn').onclick = () => (sp.classList.contains('open') ? closeSettings() : openSettings());
$('#meBtn').onclick = () => openSettings('#name');
$('#spClose').onclick = closeSettings;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && sp.classList.contains('open') && !document.querySelector('dialog[open]')) closeSettings(); });
// the settings page runs in the frame and writes to the same localStorage: pick the changes up live
addEventListener('storage', (e) => {
  if (e.key === 'name') {
    myName = localStorage.getItem('name') || deviceName(); paintMe();
    rooms.forEach((rm) => { if (rm.me) rm.peers.set(rm.me, myName); if (rm.ws?.readyState === 1) rm.ws.send(JSON.stringify({ t: 'name', name: myName })); });
    renderPeers();
  } else if (e.key === 'sound') soundOn = pref('sound', '1');
  else if (e.key === 'notify') notifyPref = pref('notify', '1');
});

/* phone: rooms drawer */
const closeSide = () => document.body.classList.remove('side-open');
$('#menuBtn').onclick = () => document.body.classList.toggle('side-open');
$('#scrim').onclick = closeSide;
$('#q').addEventListener('input', (e) => { query = e.target.value.trim().toLowerCase(); renderStore(); });
$('#upBtn').onclick = () => $('#file').click();

/* ---------------- sound + notifications ---------------- */
let ac = null;
const unlock = () => { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); };
['pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, unlock, { passive: true }));
const pref = (k, d) => (localStorage.getItem(k) ?? d) === '1';
let soundOn = pref('sound', '1');
let notifyPref = pref('notify', '1'); // user's wish; the browser permission is separate
const canNotify = 'Notification' in window;
const notifyOn = () => canNotify && Notification.permission === 'granted' && notifyPref;

function tone(freqs, vol = 0.16) {
  if (!soundOn || !ac || ac.state !== 'running') return;
  const t = ac.currentTime;
  freqs.forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), at = t + i * 0.12;
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.45);
  });
}
let unread = 0;
const baseTitle = document.title;
const clearUnread = () => { unread = 0; document.title = baseTitle; };
addEventListener('focus', clearUnread);
document.addEventListener('visibilitychange', () => { if (!document.hidden) clearUnread(); });
function incomingAlert(it, rm = S) {
  tone([880, 1318.5]);
  if (document.hasFocus() && !document.hidden) return;
  document.title = `(${++unread}) ${baseTitle}`;
  if (!notifyOn()) return;
  const opts = { body: it.kind === 'text' ? it.text.slice(0, 140) : '📎 ' + it.name, tag: 'drop', renotify: true, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' };
  const title = (it.by || 'drop') + (rooms.size > 1 ? ' · ' + labelOf(rm.code) : '');
  navigator.serviceWorker?.ready.then((r) => r.showNotification(title, opts)).catch(() => { try { new Notification(title, opts); } catch {} });
}

/* ---------------- auto-save: chosen folder, or the browser's Downloads ---------------- */
// Settings page decides: 'auto' on/off and the folder. Only files from OTHER devices that arrived
// after auto-save was switched on are saved, once each.
const autoOn = () => localStorage.getItem('auto') === '1';
const autoSince = () => Number(localStorage.getItem('autoSince') || 0);
const savedAuto = new Set(JSON.parse(localStorage.getItem('autoSaved') || '[]'));
const markSaved = (id) => { savedAuto.add(id); localStorage.setItem('autoSaved', JSON.stringify([...savedAuto].slice(-400))); };
let dirH = null; const waiting = [];
const dirReady = getDir().then((h) => (dirH = h || null)).catch(() => {});
const permBar = $('#permBar');

async function writeToDir(it) {
  try { toast('შენახულია: ' + await saveToDir(dirH, it, it.enc ? await ensureBlob(it) : undefined)); }
  catch { savedAuto.delete(it.id); toast('ვერ შეინახა: ' + it.name); }
}
async function autoSave(it) {
  if (!autoOn() || it.kind !== 'file' || it.local || it.did === did || savedAuto.has(it.id) || it.at < autoSince()) return;
  markSaved(it.id);
  await dirReady;
  if (!dirH) { const a = el('a'); a.href = it.enc ? await ensureUrl(it) : dlSrc(it); a.download = it.name; a.click(); return; }
  if (await dirPermission(dirH) === 'granted') return writeToDir(it);
  waiting.push(it); // the browser wants one tap before it lets us write again
  permBar.textContent = `საქაღალდეში შესანახად დააჭირე (${waiting.length})`; permBar.hidden = false;
}
permBar.onclick = async () => {
  if (await dirPermission(dirH, true) !== 'granted') return toast('წვდომა არ დადასტურდა');
  permBar.hidden = true;
  for (const it of waiting.splice(0)) await writeToDir(it);
};

/* ---------------- rooms list (left) with members under the open room ---------------- */
const initial = (n) => ([...String(n || '?').trim()][0] || '?').toUpperCase();
const hue = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) % 360; return x; };
const avatar = (n, cls = '') => { const a = el('span', 'av ' + cls); a.textContent = initial(n); a.style.setProperty('--h', hue(n)); return a; };
function paintMe() {
  $('#meName').textContent = myName; $('#meInitial').textContent = initial(myName);
  $('#meBtn').style.setProperty('--h', hue(myName));
}
function renderRooms() {
  const box = $('#roomList'); box.replaceChildren();
  const live = !!S.ws && S.ws.readyState === 1;
  for (const rm of rooms.values()) {
    const on = rm === S, wrap = el('div', 'room-item' + (on ? ' on' : ''));
    const b = el('button', 'room-btn'); b.type = 'button';
    const hash = el('span', 'hash'); hash.textContent = '#';
    const nm = el('span', 'rn'); nm.textContent = labelOf(rm.code);
    b.append(hash, nm);
    if (rm.unread) { const u = el('i', 'badge'); u.textContent = rm.unread; b.append(u); }
    b.onclick = () => { activate(rm.code); closeSide(); };
    wrap.append(b);
    if (on) {
      const ul = el('ul', 'members');
      const who = [...rm.peers].map(([id, n]) => ({ id, n, me: id === rm.me }));
      if (!who.some((p) => p.me)) who.unshift({ id: 'me', n: myName, me: true });
      who.sort((x, y) => (y.me ? 1 : 0) - (x.me ? 1 : 0));
      for (const p of who) {
        const li = el('li', p.me ? 'me' : ''); li.append(avatar(p.n, 'sm'));
        const t = el('span', 'mn'); t.textContent = p.me ? myName : p.n; li.append(t);
        if (p.me) li.append(el('em', null, 'შენ'));
        ul.append(li);
      }
      if (rm.peers.size <= 1) ul.append(el('li', 'wait', live ? 'ელოდება სხვა მოწყობილობებს' : 'კავშირი არ არის · ვცდილობთ თავიდან…'));
      wrap.append(ul);
    }
    box.append(wrap);
  }
}
function renderPeers() {
  const live = !!S.ws && S.ws.readyState === 1, n = S.peers.size;
  pair.classList.toggle('connected', n > 1);
  pairTick();
  $('#dot').classList.toggle('on', live && n > 1);
  if (n > 1 && !(S.lastN > 1)) { tone([523, 659, 988], 0.1); if (typeof stopInlineScan === 'function') stopInlineScan(); }
  else if (n > (S.lastN || 0) && n > 1) tone([660, 990], 0.08);
  S.lastN = n; syncEmpty();
  $('#meSub').textContent = !live ? 'კავშირი არ არის' : n > 1 ? `ონლაინ · ${n} წევრი` : 'ონლაინ';
  $('#chTitle').textContent = '# ' + labelOf(S.code);
  $('#chSub').textContent = !live ? ('კავშირი არ არის · ვცდილობთ თავიდან…' + (S.failAt && Date.now() - S.failAt > 8000 ? ' სერვერამდე ვერ აღწევს: შეამოწმე, რომ ორივე მოწყობილობა ერთ Wi-Fi-ზეა' : '')) : n > 1 ? [...S.peers].filter(([id]) => id !== S.me).map(([, x]) => x).join(', ') : 'ელოდება სხვა მოწყობილობებს';
  renderRooms();
}
function activate(code) {
  const rm = rooms.get(code); if (!rm) return;
  S = rm; rm.unread = 0;
  mem.setItem(CK, code); history.replaceState(null, '', '#' + hashOf(code));
  stick = true; setItems(S.items.filter((i) => !i.local));
  renderRooms(); renderPeers(); drawQR(); clearUnread(); applySettings();
}
function addRoom(code, secret = '') {
  code = clean(code); if (code.length < 4) return toast('კოდი მოკლეა');
  if (secret) mem.setItem('sk:' + code, secret);
  if (!rooms.has(code)) { const rm = mk(code); rooms.set(code, rm); saveRooms(); connect(rm); }
  activate(code);
}
async function leaveRoom(code, { wipe = true, all = false, delMine = false } = {}) {
  const rm = rooms.get(code); if (!rm) return;
  const kill = all ? (i) => !i.local : delMine ? (i) => !i.local && i.did === did : null;
  if (kill && rm.ws?.readyState === 1) rm.items.filter(kill).forEach((i) => rm.ws.send(JSON.stringify({ t: 'del', id: i.id })));
  if (kill) await new Promise((r) => setTimeout(r, 250)); // let the delete messages leave before the socket closes
  rm.gone = true; clearTimeout(rm.timer); try { rm.ws?.close(); } catch {}
  rooms.delete(code);
  if (wipe) mem.removeItem('sk:' + code);
  const mine = wipe ? localItems.filter((i) => i.room === code) : [];
  if (wipe) localItems = localItems.filter((i) => i.room !== code);
  for (const i of mine) { savedIds.delete(i.id); if (i.url) URL.revokeObjectURL(i.url); await idb('readwrite', (st) => st.delete(i.id)).catch(() => {}); }
  if (!rooms.size) { const n = freshCode(), nr = mk(n); rooms.set(n, nr); connect(nr); }
  saveRooms();
  if (S === rm) activate(rooms.keys().next().value); else renderRooms();
}

/* ---------------- websocket (one per room) ---------------- */
function connect(rm) {
  clearTimeout(rm.timer);
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const w = (rm.ws = new WebSocket(`${proto}://${location.host}/ws`));
  w.onopen = () => { rm.retry = 0; rm.failAt = 0; w.send(JSON.stringify({ t: 'join', room: rm.code, did, name: myName, key: ownKey(rm.code), back: rm.back })); };
  const handle = async (m) => {
    const live = rm === S;
    if (m.t === 'hello') {
      if (m.version !== VERSION && reloadForUpdate()) return;
      m.items = (await Promise.all(m.items.map((x) => prep(rm, x)))).filter(Boolean);
      rm.me = m.you; rm.peers = new Map(m.peers.map((p) => [p.id, p.name])); rm.back = true;
      rm.asks = m.asks || []; if (rm === S) drawAsks(); closeWaitNote();
      rm.owner = !!m.owner; rm.settings = m.settings || rm.settings; rm.ownerId = (m.peers.find((p) => p.owner) || {}).id || null;
      if (rm === S) applySettings();
      if (live) { setItems(m.items); renderPeers(); } else rm.items = m.items;
      m.items.forEach((x) => { if (!live) { persist(x, rm.code); autoSave(x); } });
      askOnce(rm);
    } else if (m.t === 'gone') {
      const why = { closed: ['ოთახი დახურულია', 'მფლობელმა ეს ოთახი ყველასთვის დახურა. ახალ ოთახში გადაგიყვანთ.'], ended: ['სესია დასრულდა', 'ამ ოთახში აღარავინ დარჩა და დრო გავიდა, ამიტომ ის წაიშალა. შეიქმნა ახალი ოთახი.'], denied: ['შესვლა არ დაგიდასტურდა', 'ოთახის მფლობელმა შენი შესვლა არ დაადასტურა.'], timeout: ['პასუხი არ მოვიდა', 'მფლობელმა დროულად არ უპასუხა. სცადე ხელახლა.'], noreturn: ['დაბრუნება გამორთულია', 'ოთახის მფლობელმა გამორთო ავტომატური დაბრუნება. შესასვლელად ახალი მოწვევა გჭირდება.'], locked: ['ოთახი ახალ მოწყობილობებს არ იღებს', 'მფლობელმა ახალი მოწყობილობების შემოსვლა გამორთო.'] }[m.why] || ['ოთახი მიუწვდომელია', ''];
      // an "ended" room this device never used (nothing was ever seen in it) is dropped quietly: there is no session to report as over
      const unused = m.why === 'ended' && !rm.items.length && !localItems.some((i) => i.room === rm.code);
      leaveRoom(rm.code, { wipe: false }); if (!unused) notice(why[0], why[1]);
    } else if (m.t === 'wait') { notice('ელოდები დადასტურებას', 'ოთახის მფლობელმა უნდა დაადასტუროს შენი შესვლა. ფანჯარა თავისით დაიხურება, როცა შეგიშვებენ.'); $('#ntOk').hidden = true;
    } else if (m.t === 'ask') { rm.asks.push({ id: m.id, name: m.name }); if (rm === S) drawAsks(); tone([440, 660], 0.1);
    } else if (m.t === 'ask-') { rm.asks = rm.asks.filter((a) => a.id !== m.id); if (rm === S) drawAsks();
    } else if (m.t === 'settings') {
      const old = rm.settings; rm.settings = m.settings;
      if (rm === S) { applySettings(); const L = { autoReturn: ['ავტომატური დაბრუნება', 'ჩართო', 'გამორთო'], allowDelete: ['სხვის შეტყობინებებს წაშლა', 'ჩართო', 'გამორთო'], allowJoin: ['ახალი მოწყობილობების შემოსვლა', 'ჩართო', 'გამორთო'], approval: ['ახალი წევრის დადასტურება', 'ჩართო', 'გამორთო'] }; for (const k in L) if (old[k] !== m.settings[k]) sysNote(`${m.by || 'მფლობელმა'}: ${L[k][0]} ${m.settings[k] ? L[k][1] : L[k][2]}`); }
    } else if (m.t === 'peer+') { rm.peers.set(m.peer.id, m.peer.name); if (m.peer.owner) rm.ownerId = m.peer.id; if (live) renderPeers(); }
    else if (m.t === 'peer~') { rm.peers.set(m.id, m.name); if (live) renderPeers(); }
    else if (m.t === 'peer-') { rm.peers.delete(m.id); if (rm.ownerId === m.id) rm.ownerId = null; if (live) renderPeers(); }
    else if (m.t === 'item') {
      m.item = await prep(rm, m.item); if (!m.item) return;
      if (rm === S) return addItem(m.item);
      if (rm.items.some((x) => x.id === m.item.id)) return;
      rm.items.push(m.item); persist(m.item, rm.code); autoSave(m.item);
      if (m.item.did !== did) { rm.unread++; renderRooms(); incomingAlert(m.item, rm); }
    }
    else if (m.t === 'del') { if (live) delItem(m.id); else rm.items = rm.items.filter((x) => x.id !== m.id); }
  };
  w.onmessage = (e) => { rm.q = rm.q.then(() => handle(JSON.parse(e.data))).catch(() => {}); };
  w.onclose = () => {
    rm.failAt ||= Date.now();
    if (rm.gone || rm.ws !== w) return;
    if (rm === S) renderPeers();
    rm.timer = setTimeout(() => connect(rm), Math.min(4000, 400 * 2 ** rm.retry++));
  };
  w.onerror = () => w.close();
  if (rm === S) renderPeers();
}
const reviveAll = () => rooms.forEach((rm) => { if (!rm.ws || rm.ws.readyState > 1) { rm.retry = 0; connect(rm); } });
function reloadForUpdate() {
  const last = Number(sessionStorage.getItem('upd') || 0);
  if (Date.now() - last < 15000) return false;
  sessionStorage.setItem('upd', Date.now());
  location.reload();
  return true;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  navigator.serviceWorker?.getRegistration().then((r) => r?.update());
  reviveAll();
});
addEventListener('online', reviveAll);
addEventListener('hashchange', () => { const v = parseInvite(location.hash); if (!SECURE && v.secret) return void location.replace('/secure' + location.hash); if (v.code.length >= 4 && v.code !== S.code && (SECURE ? !!v.secret : true)) addRoom(v.code, v.secret); });

/* ---------------- new session: offer to clean up ---------------- */
// A browser can't show its own question while a tab is closing, so we ask when the next session opens.
const freshSession = !sessionStorage.getItem('alive');
sessionStorage.setItem('alive', '1');
const returning = localStorage.getItem('seen') === '1';
localStorage.setItem('seen', '1');
let asked = false;
function askOnce(rm) {
  if (asked) return; asked = true;
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (!rm || !rm.stored || (nav && nav.type === 'reload')) return;
  setTimeout(() => {
    if (rm !== S) return;
    const n = rm.peers.size, files = rm.items.filter((x) => x.kind === 'file').length, msgs = rm.items.filter((x) => x.kind === 'text').length;
    $('#backText').textContent = '#' + labelOf(rm.code) + ' · ' + (n > 1 ? n + ' წევრი ოთახშია' : 'ოთახში ახლა მარტო ხარ') + (msgs + files ? ' · ' + msgs + ' შეტყობინება, ' + files + ' ფაილი' : '');
    $('#wipeDlg').showModal();
  }, 500);
}
async function wipeEverywhere() { // delete for all devices in my rooms, plus my local copies
  for (const rm of rooms.values()) if (rm.ws?.readyState === 1) rm.items.filter((i) => !i.local).forEach((i) => rm.ws.send(JSON.stringify({ t: 'del', id: i.id })));
  await idb('readwrite', (st) => st.clear()).catch(() => {});
  localItems.forEach((i) => i.url && URL.revokeObjectURL(i.url)); localItems = []; savedIds.clear();
  setItems(S.items.filter((i) => !i.local));
}
async function startOver() { // leave every old room, start on a fresh code; other devices keep their copy
  await idb('readwrite', (st) => st.clear()).catch(() => {});
  const n = freshCode(), nr = mk(n); rooms.set(n, nr); connect(nr);
  for (const code of [...rooms.keys()]) if (code !== n) await leaveRoom(code);
  localItems = []; savedIds.clear(); activate(n);
}
$('#backGo').onclick = () => $('#wipeDlg').close();
$('#backLeave').onclick = () => { $('#wipeDlg').close(); $('#exitBtn').click(); };

/* ---------------- sending ---------------- */
const input = $('#input'), send = $('#send');
const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 160) + 'px'; send.disabled = !input.value.trim(); };
input.addEventListener('input', grow); grow();
const touch = matchMedia('(pointer: coarse)').matches;
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !touch && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); }
});
$('#composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim(), rm = S;
  if (!text) return;
  if (!rm.ws || rm.ws.readyState !== 1) return toast('კავშირი არ არის · ტექსტი შენახულია');
  let payload = text;
  if (rm.secret) {
    if (new TextEncoder().encode(text).length > 70000) return toast('ტექსტი ძალიან გრძელია');
    try { await rm.ready; payload = await E.seal(rm.ctx, text); } catch { return toast('ვერ დაიშიფრა'); }
  }
  rm.ws.send(JSON.stringify({ t: 'text', text: payload }));
  input.value = ''; grow(); if (!touch) input.focus();
});

async function upload(file) {
  const rm = S;
  if (rm.secret && file.size > 50 * 1024 * 1024) return toast('დაშიფრულ ონლაინ ჩატში ფაილი 50 MB-მდეა. დიდისთვის გამოიყენე ონლაინ ჩატი');
  if (!rm.ws || rm.ws.readyState !== 1) return toast('კავშირი არ არის');
  const c = el('article', 'card mine', '<div class="file"><div class="ico">↑</div><div class="nm"><b></b><span>იგზავნება…</span></div></div><div class="bar"><i></i></div>');
  c.querySelector('b').textContent = file.name || 'image';
  feed.append(c); pending++; syncEmpty();
  if (chatVisible()) scroller.scrollTop = scroller.scrollHeight;
  const q = new URLSearchParams({ room: rm.code, from: rm.me, name: file.name || 'image.png', type: file.type || 'application/octet-stream' });
  let body = file;
  if (rm.secret) { // sealed here: the server gets opaque bytes and an opaque name/type/size
    try {
      await rm.ready; c.querySelector('span').textContent = 'იშიფრება…';
      body = await E.encryptFile(rm.ctx, file, (p) => { c.querySelector('i').style.width = p * 100 + '%'; });
      q.set('name', 'enc'); q.set('type', 'application/octet-stream');
      q.set('meta', await E.seal(rm.ctx, JSON.stringify({ name: file.name || 'image.png', type: file.type || 'application/octet-stream', size: file.size }), 'meta'));
    } catch { c.remove(); pending--; syncEmpty(); return toast('ვერ დაიშიფრა'); }
  }
  const x = new XMLHttpRequest();
  x.open('POST', '/upload?' + q);
  x.upload.onprogress = (e) => {
    if (!e.lengthComputable) return;
    c.querySelector('i').style.width = (e.loaded / e.total) * 100 + '%';
    c.querySelector('span').textContent = `${fmtSize(e.loaded)} / ${fmtSize(e.total)}`;
  };
  x.onloadend = () => { c.remove(); pending--; syncEmpty(); if (x.status !== 200) toast(x.status === 413 ? (x.getResponseHeader('X-Drop-Why') === 'room-full' ? 'ოთახში ფაილების ჯამი 300 MB-ს მიაღწია' : 'ფაილი ძალიან დიდია') : 'ვერ გაიგზავნა'); };
  x.send(body);
}
const uploadAll = (files) => [...files].forEach(upload);

const aMenu = $('#aMenu');
if (!matchMedia('(pointer: coarse)').matches) aMenu.querySelectorAll('.cam').forEach((b) => (b.hidden = true)); // phone camera app only makes sense on a phone
const closeMenu = () => { aMenu.hidden = true; $('#attach').setAttribute('aria-expanded', 'false'); };
$('#attach').setAttribute('aria-haspopup', 'menu');
$('#attach').onclick = () => {
  if (!aMenu.querySelector('.cam:not([hidden])')) return $('#file').click(); // desktop: straight to the file picker
  const open = aMenu.hidden; aMenu.hidden = !open; $('#attach').setAttribute('aria-expanded', String(open));
};
aMenu.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (!b) return; closeMenu(); $('#' + b.dataset.pick).click(); });
addEventListener('click', (e) => { if (!aMenu.hidden && !e.target.closest('#aMenu, #attach')) closeMenu(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
$('#file').onchange = (e) => { uploadAll(e.target.files); e.target.value = ''; };
const shot = (kind) => (e) => { // camera files all arrive as "image.jpg": give them a readable, unique name
  uploadAll([...e.target.files].map((f) => new File([f], `${kind}-${stamp()}.${(f.name.split('.').pop() || (kind === 'foto' ? 'jpg' : 'mp4')).toLowerCase()}`, { type: f.type })));
  e.target.value = '';
};
$('#photo').onchange = shot('foto'); $('#video').onchange = shot('video');
addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); uploadAll(files); }
});
let depth = 0; const drop = $('#drop');
addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { depth++; drop.classList.add('on'); } });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; drop.classList.remove('on'); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); depth = 0; drop.classList.remove('on'); if (e.dataTransfer?.files.length) uploadAll(e.dataTransfer.files); });

/* ---------------- QR / pairing ---------------- */
let lanList = null, lanIdx = 0;
async function shareUrl() {
  let base = location.origin;
  if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) {
    try {
      if (!lanList) { const info = await (await fetch('/api/info', { cache: 'no-store' })).json(); lanList = { a: info.addresses, port: location.port || info.port }; }
      if (lanList.a.length) base = `${location.protocol}//${lanList.a[lanIdx % lanList.a.length]}:${lanList.port}`;
      $('#nextAddr').hidden = lanList.a.length < 2;
    } catch {}
  }
  return `${base}/chat#${hashOf(S.code)}`;
}
$('#nextAddr').onclick = () => { lanIdx++; drawQR(); toast('ბმული შეიცვალა: სცადე ეს მისამართი ტელეფონზე'); };
// New code on demand: leave this room (copies stay) and start a fresh one, so the old code no longer leads to this chat
$('#renewBtn').onclick = $('#renewInline').onclick = async () => {
  if ($('#dlg').open) $('#dlg').close();
  const old = S.code, n = freshCode(), nr = mk(n); rooms.set(n, nr); connect(nr);
  await leaveRoom(old, { wipe: false }); activate(n);
  toast('ახალი კოდი: ' + n);
};
async function drawQR() {
  const url = await shareUrl();
  const svgText = await window.DropQR.svg(url); // drawn here: the invite's secret never goes to the server
  if (!scanning) $('#qrInline').innerHTML = svgText; $('#qrDlg').innerHTML = svgText;
  const short = url.replace(/^https?:\/\//, '');
  $('#bigUrl').textContent = short; $('#bigUrl').onclick = () => copy(url).then(() => toast('მისამართი დაკოპირდა'));
  const chips = $('#addrChips'); chips.replaceChildren();
  if (lanList && lanList.a.length > 1) lanList.a.forEach((a, i) => { const b = el('button', i === lanIdx % lanList.a.length ? 'on' : ''); b.type = 'button'; b.textContent = a; b.onclick = () => { lanIdx = i; drawQR(); }; chips.append(b); });
  $('#urlBtn').textContent = short; $('#urlBtn').onclick = $('#copyUrl').onclick = () => copy(url);
  const sec = !!S.secret, shown = sec ? '🔒' + S.code.slice(1, 7) : S.code;
  $('#code').replaceChildren(...[...shown].map((ch) => el('b', null, ch)));
  $('#codeBtn').onclick = $('#codeInlineBtn').onclick = () => (sec ? copy(url).then(() => toast('ბმული გასაღებთან ერთად დაკოპირდა')) : copy(S.code));
  $('#codeInline').replaceChildren(...[...shown].map((ch) => el('b', null, ch)));
  $('#encNote').hidden = !sec; $('#openNote').hidden = sec;
  if (navigator.share) { $('#shareUrl').hidden = false; $('#shareUrl').onclick = () => navigator.share({ title: 'drop', url }).catch(() => {}); }
}
$('#qrBtn').onclick = $('#chQr').onclick = () => { closeSide(); $('#dlg').showModal(); };
$('#addRoomBtn').onclick = () => { closeSide(); const d = $('#dlg'); d.querySelector('.more').open = true; d.showModal(); $('#joinInput').focus(); };
for (const [form, field] of [['#join', '#joinInput'], ['#join2', '#joinInput2']]) $(form).addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = $(field).value.trim();
  // a whole link (http://192.168.x.x:3000/chat#code) works too: it opens the computer that owns the room
  if (/^https?:\/\//i.test(raw)) { try { const u = new URL(raw); if (u.origin !== location.origin) return void (location.href = u.href); } catch {} }
  const inv = parseInvite(raw), code = inv.code;
  if (!SECURE && inv.secret) return void (location.href = '/secure#' + code + '.' + inv.secret);
  if (SECURE && !inv.secret) return toast('დაშიფრულ ონლაინ ჩატში ოთახში შესასვლელად სრული ბმული ან QR გჭირდება');
  if (code.length < 4) return toast('კოდი მოკლეა');
  $(field).value = ''; if ($('#dlg').open) $('#dlg').close();
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname)) toast('ოთახი შეიქმნა მხოლოდ ამ კომპიუტერზე. მეორე მოწყობილობაზე გახსენი ზემოთ ნაჩვენები მისამართი');
  addRoom(code, inv.secret);
});
$('#newRoom').onclick = () => { $('#dlg').close(); addRoom(freshCode()); };
// close-session dialog
$('#exitBtn').onclick = () => { $('#exCode').textContent = labelOf(S.code); $('#exWipe').checked = true; $('#exAll').checked = false; $('#exMine').checked = false; $('#exitDlg').showModal(); };
$('#exAll').onchange = (e) => { if (e.target.checked) { $('#exWipe').checked = true; $('#exMine').checked = true; } };
$('#exWipe').onchange = (e) => { if (!e.target.checked) $('#exAll').checked = false; };
$('#exOk').onclick = async () => {
  const wipe = $('#exWipe').checked, all = $('#exAll').checked, mine = $('#exMine').checked;
  $('#exitDlg').close(); await leaveRoom(S.code, { wipe, all, delMine: mine });
  toast(all ? 'სესია დაიხურა, ყველაფერი წაიშალა' : mine ? 'სესია დაიხურა, შენი შეტყობინებები წაიშალა' : wipe ? 'სესია დაიხურა, ასლები წაიშალა' : 'სესია დაიხურა');
};


/* ---------------- install offer (native prompt; Safari gets instructions) ---------------- */
let deferred = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const offer = $('#offer'), snoozed = () => Number(localStorage.getItem('offerSnooze') || 0) > Date.now();
const snooze = () => { offer.hidden = true; localStorage.setItem('offerSnooze', Date.now() + 7 * 864e5); };
// Installing a shortcut to a server that runs on this very computer (localhost / home network) makes no sense:
// the shortcut would open an empty page whenever the server is not running.
const isLocalHost = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\]|.*\.local$)/.test(location.hostname);
// installing is offered only on the hub page (/hub): no install prompt here
addEventListener('appinstalled', () => { deferred = null; offer.hidden = true; toast('დაყენდა'); });
if (false) {
  $('#offerSub').textContent = 'Safari: გაზიარება → „საწყის ეკრანზე დამატება“';
  $('#offerYes').textContent = 'გასაგებია'; $('#offerNo').hidden = true;
  setTimeout(() => (offer.hidden = false), 4000);
}
$('#offerYes').onclick = async () => {
  if (deferred) { const p = deferred; deferred = null; offer.hidden = true; p.prompt(); await p.userChoice; } else snooze();
};
$('#offerNo').onclick = snooze;

/* ---------------- PWA: always run the freshest code ---------------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}

paintMe(); setTab('chat');
drawQR();
renderRooms();
Promise.race([loadLocal().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]).then(() => { setItems([]); rooms.forEach(connect); });
setInterval(() => { if (!(S.ws && S.ws.readyState === 1)) renderPeers(); }, 4000);

/* ---------------- host: live pairing status ---------------- */
var onLanHost = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(location.hostname);
if (onLanHost) $('#joinHint').hidden = false;
var pairStart = Date.now();
var reachedAgo = null;
function pairTick() {
  const st = $('#pairStat'), tr = $('#trouble'); if (!st) return;
  const others = [...S.peers].filter(([id]) => id !== S.me).map(([, n]) => n);
  if (others.length) { st.dataset.s = 'ok'; $('#pairStatTxt').textContent = '✓ დაკავშირდა: ' + others.join(', '); tr.hidden = true; return; }
  if (reachedAgo != null && reachedAgo < 25000) { st.dataset.s = 'amber'; $('#pairStatTxt').textContent = 'მეორე მოწყობილობამ სერვერს მიაღწია, მაგრამ ოთახში ჯერ არ შესულა. გახსენი ზუსტად ზემოთ ნაჩვენები მისამართი'; tr.hidden = true; return; }
  st.dataset.s = 'wait'; $('#pairStatTxt').textContent = 'ელოდება მეორე მოწყობილობას';
  tr.hidden = !(onLanHost && Date.now() - pairStart > 30000);
}
if (onLanHost) setInterval(async () => {
  if (pair.hidden || document.hidden) return;
  try { reachedAgo = (await (await fetch('/api/info', { cache: 'no-store' })).json()).reachedAgo; } catch {}
  pairTick();
}, 2500);

/* ---------------- hosted version: no address, just QR + code ---------------- */
if (!onLanHost) {
  document.querySelector('#pair .lead').textContent = 'ან ჩაწერე ეს კოდი მეორე მოწყობილობაზე.';
  $('#bigUrl').hidden = true; $('#addrChips').hidden = true; $('#joinHint').hidden = true;
  document.querySelector('#pair .codewrap .muted').textContent = 'ოთახის კოდი';
}

/* ---------------- tap the QR: it flips into a camera that reads the other device's code ---------------- */
var scanning = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/vendor/jsqr.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
}
function stopInlineScan() {
  if (!scanning) return;
  const sc = scanning; scanning = null;
  cancelAnimationFrame(sc.raf); sc.stream.getTracks().forEach((t) => t.stop());
  const box = $('#qrInline'); box.classList.remove('scan'); drawQR(); box.classList.remove('flip'); void box.offsetWidth; box.classList.add('flip');
  $('#flipBtn').classList.remove('on'); $('#flipBtn').title = 'კამერით დასკანირება';
}
async function toggleInlineScan() {
  if (scanning) return stopInlineScan();
  if (!navigator.mediaDevices?.getUserMedia) return toast('კამერა ამ მისამართზე მიუწვდომელია. ჩაწერე კოდი ხელით');
  let stream;
  try { stream = await getCam(); }
  catch (e) { return toast(camMsg(e)); }
  try { await loadJsQR(); } catch { stream.getTracks().forEach((t) => t.stop()); return toast('სკანერი ვერ ჩაიტვირთა'); }
  const box = $('#qrInline'), video = el('video'); video.muted = true; video.playsInline = true; video.srcObject = stream;
  box.replaceChildren(video); box.classList.remove('flip'); void box.offsetWidth; box.classList.add('flip', 'scan');
  await video.play().catch(() => {});
  $('#flipBtn').classList.add('on'); $('#flipBtn').title = 'უკან QR-ზე დაბრუნება';
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  scanning = { stream, raf: 0 };
  const tick = () => {
    if (!scanning) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const k = Math.min(1, 640 / video.videoWidth);
      canvas.width = video.videoWidth * k; canvas.height = video.videoHeight * k;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (hit && hit.data) { const text = hit.data; stopInlineScan(); $('#joinInput2').value = text; return $('#join2').requestSubmit(); }
    }
    scanning.raf = requestAnimationFrame(tick);
  };
  tick();
}
// why the camera did not open: a PC without a webcam gives no permission prompt at all, which looked like "no access"
const camMsg = (e) => {
  const n = e?.name || '';
  if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return 'ამ მოწყობილობაზე კამერა ვერ მოიძებნა. ჩაწერე კოდი ხელით';
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return 'კამერაზე ნებართვა დაბლოკილია. ჩართე ბრაუზერის (ან პროგრამის) პარამეტრებში, ან ჩაწერე კოდი ხელით';
  if (n === 'NotReadableError' || n === 'AbortError') return 'კამერა სხვა პროგრამას უკავია. ჩაწერე კოდი ხელით';
  return 'კამერა ვერ გაიხსნა. ჩაწერე კოდი ხელით';
};
const getCam = async () => { try { return await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch (e) { if (e?.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia({ video: true, audio: false }); throw e; } };
// no camera on this device (typical PC): do not offer scanning at all
navigator.mediaDevices?.enumerateDevices?.().then((d) => { if (!d.some((x) => x.kind === 'videoinput')) { $('#flipBtn').hidden = true; $('#qrInline').classList.remove('scanable'); $('#qrInline').removeAttribute('role'); $('#qrInline').title = ''; } }).catch(() => {});
$('#qrInline').onclick = $('#flipBtn').onclick = toggleInlineScan;
$('#qrInline').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleInlineScan(); } };

/* ---------------- viewer: video, PDF, audio, image ---------------- */
const viewer = $('#viewer');
async function openViewer(it) {
  const appPdf = window.DropApp && isPdf(it); // the app's page view cannot show PDFs: Android draws the pages
  if (appPdf && !window.DropApp.pdfBegin) return download(it); // an older app
  let src;
  try { src = it.enc ? await ensureUrl(it) : fileSrc(it); } catch { return toast('ვერ გაიხსნა'); }
  const body = $('#vBody'); body.replaceChildren();
  let node;
  if (isImg(it)) { node = el('img'); node.src = src; node.alt = it.name; }
  else if (isVid(it)) { node = el('video'); node.src = src; node.controls = true; node.autoplay = true; node.playsInline = true; }
  else if (isAud(it)) { node = el('audio'); node.src = src; node.controls = true; node.autoplay = true; }
  else if (appPdf) node = el('div', 'pages', 'იხსნება…');
  else { node = el('iframe'); node.src = src; node.title = it.name; }
  body.classList.remove('zoom');
  if (isImg(it)) node.onclick = () => body.classList.toggle('zoom'); // a tall picture: tap to see it full width and scroll
  body.append(node);
  $('#vOpen').hidden = !!window.DropApp; // the app has no tabs
  $('#vName').textContent = it.name; $('#vOpen').href = src; $('#vDl').onclick = () => download(it);
  if (!viewer.open) viewer.showModal();
  if (appPdf) drawPdf(src, node);
}
async function drawPdf(src, box) {
  const app = window.DropApp, fail = () => { box.textContent = 'PDF ვერ გაიხსნა. ჩამოტვირთე და სხვა აპით ნახე.'; };
  try {
    const blob = await (await fetch(src)).blob();
    if (!app.pdfBegin()) return fail();
    for (let at = 0; at < blob.size; at += 192 * 1024) {
      const bytes = new Uint8Array(await blob.slice(at, at + 192 * 1024).arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      if (!box.isConnected || !app.pdfChunk(btoa(text))) return;
    }
    const pages = app.pdfOpen();
    if (!pages) return fail();
    box.textContent = '';
    const width = Math.round(innerWidth * devicePixelRatio);
    for (let i = 0; i < Math.min(pages, 40) && box.isConnected; i++) {
      const img = el('img'); img.src = 'data:image/jpeg;base64,' + app.pdfPage(i, width); img.alt = (i + 1) + ' / ' + pages; box.append(img);
      await new Promise((r) => setTimeout(r, 30)); // lets the screen draw between pages
    }
    if (pages > 40) box.append(el('p', '', 'ნაჩვენებია პირველი 40 გვერდი ' + pages + '-დან'));
  } catch { fail(); }
}
function closeViewer() { $('#vBody').replaceChildren(); if (viewer.open) viewer.close(); }
$('#vX').onclick = closeViewer;
viewer.addEventListener('close', () => $('#vBody').replaceChildren());
viewer.addEventListener('click', (e) => { if (e.target === viewer) closeViewer(); });

/* ---------------- room settings: everyone sees them, only the owner changes them ---------------- */
function canDel(it) { return S.owner || S.settings.allowDelete || (it && it.did === did); }
function notice(title, text) { $('#ntTitle').textContent = title; $('#ntText').textContent = text; if (!$('#noteDlg').open) $('#noteDlg').showModal(); }
function sysNote(text) {
  const d = el('div', 'sysnote'); d.textContent = text; $('#feed').append(d);
  if (nearBottom()) scroller.scrollTop = scroller.scrollHeight; toast(text);
}
function applySettings() {
  const s = S.settings, own = S.owner;
  $('#rsReturn').checked = s.autoReturn; $('#rsDelete').checked = s.allowDelete; $('#rsJoin').checked = s.allowJoin; $('#rsApprove').checked = !!s.approval;
  for (const id of ['#rsReturn', '#rsDelete', '#rsJoin', '#rsApprove']) $(id).disabled = !own;
  const on = S.ownerId && S.peers.get(S.ownerId);
  $('#rdCode').textContent = labelOf(S.code); $('#rdRole').classList.toggle('own', own);
  $('#rdOwner').textContent = own ? 'შენ ხარ მფლობელი: პარამეტრებს შენ ცვლი' : 'მფლობელი: ' + (on || 'ახლა ოთახში არ არის') + '. პარამეტრებს მხოლოდ ის ცვლის';
  $('#rdNote').textContent = own ? 'ცვლილება მყისიერად ყველას ეცნობება.' : 'პარამეტრებს ხედავ, მაგრამ ვერ ცვლი.';
  $('#rdClose').hidden = !own;
  const ex = $('#exAll'); if (ex) ex.closest('label').hidden = !(S.owner || S.settings.allowDelete);
  setItems(S.items.filter((i) => !i.local)); renderStore();
}
const rp = $('#roomDlg');
function openRoomPanel() { applySettings(); closeSide(); rp.classList.add('open'); rp.setAttribute('aria-hidden', 'false'); document.body.classList.add('rp-open'); }
function closeRoomPanel() { rp.classList.remove('open'); rp.setAttribute('aria-hidden', 'true'); document.body.classList.remove('rp-open'); }
$('#roomBtn').onclick = openRoomPanel;
$('#rdX').onclick = $('#rdDone').onclick = $('#rpScrim').onclick = closeRoomPanel;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && rp.classList.contains('open')) closeRoomPanel(); });
const pushSettings = () => S.ws?.readyState === 1 && S.ws.send(JSON.stringify({ t: 'set', s: { autoReturn: $('#rsReturn').checked, allowDelete: $('#rsDelete').checked, allowJoin: $('#rsJoin').checked, approval: $('#rsApprove').checked } }));
['#rsReturn', '#rsDelete', '#rsJoin', '#rsApprove'].forEach((id) => ($(id).onchange = pushSettings));
$('#rdClose').onclick = async () => { if (await askConfirm('დავხურო ოთახი ყველასთვის?', 'ყველა მოწყობილობა გამოვა ოთახიდან და ფაილები სერვერიდან წაიშლება. ამის გაუქმება შეუძლებელია.', 'დახურვა')) { closeRoomPanel(); S.ws?.send(JSON.stringify({ t: 'close' })); } };

/* ---------------- a new member: waving hand ---------------- */
function playWave() {
  const w = $('#wave'); w.hidden = false; const s = w.firstElementChild; s.style.animation = 'none'; void s.offsetWidth; s.style.animation = '';
  clearTimeout(playWave.t); playWave.t = setTimeout(() => (w.hidden = true), 1750);
}
/* ---------------- owner: approve a new device ---------------- */
function drawAsks() {
  const bar = $('#askBar'); bar.replaceChildren();
  for (const a of S.asks || []) {
    const d = el('div', 'ask'), t = el('span'); t.append(el('b', null, ''), document.createTextNode(' ითხოვს ოთახში შესვლას')); t.firstChild.textContent = a.name;
    const no = el('button', null, 'უარი'), yes = el('button', 'yes', 'დაშვება');
    no.onclick = () => answerAsk(a.id, false); yes.onclick = () => answerAsk(a.id, true);
    d.append(t, no, yes); bar.append(d);
  }
  bar.hidden = !bar.children.length;
}
function answerAsk(id, ok) { S.ws?.send(JSON.stringify({ t: 'allow', id, ok })); S.asks = S.asks.filter((a) => a.id !== id); drawAsks(); }
function closeWaitNote() { if ($('#noteDlg').open && $('#ntOk').hidden) $('#noteDlg').close(); $('#ntOk').hidden = false; }

/* ---------------- phones: keep the composer on screen when the keyboard opens or the browser bar moves ---------------- */
(function () {
  const vv = window.visualViewport; if (!vv) return;
  const sync = () => { document.documentElement.style.setProperty('--vvh', Math.round(vv.height) + 'px'); if (vv.offsetTop) scrollTo(0, 0); };
  vv.addEventListener('resize', sync); vv.addEventListener('scroll', sync);
  addEventListener('pageshow', sync); addEventListener('orientationchange', () => setTimeout(sync, 250));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  document.addEventListener('focusin', () => setTimeout(sync, 300));
  sync();
})();

/* inside the hub (/hub?…): the hub's own bar is hidden on phones, so the way back to the cards lives in this menu */
if (new URLSearchParams(location.search).has('hub') && parent !== window) {
  const hb = document.querySelector('#hubBack');
  hb.hidden = false; hb.onclick = () => parent.postMessage({ drop: 'home' }, location.origin);
}
