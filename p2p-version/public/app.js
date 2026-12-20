/* drop — serverless device-to-device transfer.
   Devices pair by exchanging WebRTC offer/answer through QR codes, then talk directly.
   Nothing is stored or relayed by any server; everything lives in memory for the session. */

const $ = (s) => document.querySelector(s);

const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  clip: svg('<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>'),
  send: svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  down: svg('<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>'),
  cam: svg('<path d="M3 9a2 2 0 0 1 2-2h2l1.5-2h7L17 7h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9z"/><circle cx="12" cy="13" r="3.2"/>'),
  qr: svg('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h3v3M20 14v.01M14 20h.01M17 20h3v-3"/>'),
};
Object.assign(I, {
  vol: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  mute: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/>'),
  bell: svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'),
  bellOff: svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0M3 3l18 18"/>'),
});
Object.assign(I, {
  menu: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  panel: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  exit: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
  cam: svg('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'),
  vid: svg('<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4z"/>'),
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
});
$('#icQr').innerHTML = I.qr; $('#chQr').innerHTML = I.qr;
$('#icExit').innerHTML = I.exit; $('#exIc').innerHTML = I.exit; $('#qrX').innerHTML = I.x;
$('#icFile').innerHTML = I.file; $('#icCam').innerHTML = I.cam; $('#icVid').innerHTML = I.vid;
$('#attach').innerHTML = I.clip;
$('#setBtn').innerHTML = I.gear; $('#menuBtn').innerHTML = I.menu; $('#addRoomBtn').innerHTML = I.plus; $('#spClose').innerHTML = I.x;
$('#storeToggle').insertAdjacentHTML('afterbegin', I.panel); $('#storeBack').innerHTML = I.x; $('#icInst').innerHTML = I.down;
$('#send').innerHTML = I.send;

/* ---------------- identity ---------------- */
function deviceName() {
  const u = navigator.userAgent;
  const os = /iPhone|iPad/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '';
  const br = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser';
  return [os, br].filter(Boolean).join(' · ');
}
const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
// per-tab identity: nothing about a session survives the session
let did = sessionStorage.getItem('did');
if (!did) { did = hex(6); sessionStorage.setItem('did', did); }
let myName = localStorage.getItem('name') || deviceName();

/* ---------------- state ---------------- */
let mode = 'hub'; // 'hub' accepts guests, 'guest' is attached to one hub
let up = null; // guest: channel to the hub
const guests = new Set(); // hub: { dc, did, name }
const peersMap = new Map([[did, myName]]);
let items = [];
let pending = 0;
let tab = 'chat';
let stick = true;
const wide = matchMedia('(min-width: 900px)'); // desktop shows chat and storage side by side
const chatVisible = () => wide.matches || tab === 'chat';

/* ---------------- helpers ---------------- */
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const fmtSize = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
const fmtTime = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtDay = (t) => { const d = new Date(t); return d.toDateString() === new Date().toDateString() ? fmtTime(t) : d.toLocaleDateString([], { day: 'numeric', month: 'short' }); };
const who = (it) => (it.did === did ? 'შენ' : it.by || 'მოწყობილობა');
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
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
const download = (it) => { const a = el('a'); a.href = it.url; a.download = it.name; a.click(); };
const isImg = (it) => /^image\/(png|jpe?g|gif|webp|avif)/.test(it.type);
const extOf = (it) => (it.name.includes('.') ? it.name.split('.').pop().slice(0, 4) : 'file');

/* dialogs */
document.addEventListener('click', (e) => {
  const d = e.target.closest('[data-close]'); if (d) d.closest('dialog').close();
  if (e.target instanceof HTMLDialogElement) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { e.target.close(); } }
});
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('close', () => stopScan()));

/* ---------------- codec: SDP <-> short base64url ---------------- */
const b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function pack(text) {
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return b64u(new Uint8Array(await new Response(s).arrayBuffer()));
}
async function unpack(code) {
  const s = new Blob([unb64u(code)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(s).text();
}

/* ---------------- QR rendering ---------------- */
function qrSvg(text) {
  const q = qrcode(0, 'L'); q.addData(text, 'Byte'); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!q.isDark(y, x)) continue;
      let w = 1; while (x + w < n && q.isDark(y, x + w)) w++;
      d += `M${x} ${y}h${w}v1h-${w}z`; x += w;
    }
  }
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`;
}

/* ---------------- chat feed ---------------- */
const feed = $('#feed'), scroller = $('#scroll');
const nearBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140;

function card(it) {
  const c = el('article', 'card'); c.id = 'i' + it.id;
  const meta = el('div', 'meta'); meta.append(el('span'));
  meta.firstChild.textContent = `${who(it)} · ${fmtTime(it.at)}`;
  const acts = el('div', 'acts');
  acts.append(it.kind === 'text' ? actBtn(I.copy, 'კოპირება', () => copy(it.text)) : actBtn(I.down, 'გადმოწერა', () => download(it)));
  acts.append(actBtn(I.trash, 'წაშლა', () => removeItem(it)));
  meta.append(acts); c.append(meta);

  if (it.kind === 'text') {
    const p = el('div', 'txt'); p.append(linkify(it.text)); c.append(p);
  } else {
    if (isImg(it)) {
      const a = el('a'); a.href = it.url; a.target = '_blank';
      const img = el('img', 'thumb'); img.src = it.url; img.alt = it.name;
      img.onload = () => { if (stick && chatVisible()) scroller.scrollTop = scroller.scrollHeight; };
      a.append(img); c.append(a);
    }
    const f = el('div', 'file'); f.append(el('div', 'ico')); f.firstChild.textContent = extOf(it);
    const nm = el('div', 'nm', '<b></b><span></span>');
    nm.firstChild.textContent = it.name; nm.lastChild.textContent = fmtSize(it.size);
    f.append(nm); c.append(f);
  }
  return c;
}
function syncEmpty() { $('#pair').hidden = items.length > 0 || pending > 0 || hasLinks(); }
function addItem(it) {
  if (items.some((x) => x.id === it.id)) return;
  stick = nearBottom() || it.did === did;
  items.push(it);
  feed.append(card(it)); syncEmpty(); onItemsChanged();
  if (stick && chatVisible()) requestAnimationFrame(() => (scroller.scrollTop = scroller.scrollHeight));
  if (it.did !== did) incomingAlert(it);
}
function delItem(id) {
  const it = items.find((x) => x.id === id); if (!it) return;
  if (it.url) URL.revokeObjectURL(it.url);
  items = items.filter((x) => x.id !== id);
  document.getElementById('i' + id)?.remove(); syncEmpty(); onItemsChanged();
}
function onItemsChanged() {
  $('#storeCount').textContent = items.filter((x) => x.kind === 'file').length || '';
  renderStore();
}
function progressCard(name, label) {
  const c = el('article', 'card', '<div class="file"><div class="ico"></div><div class="nm"><b></b><span></span></div></div><div class="bar"><i></i></div>');
  c.querySelector('.ico').textContent = label === 'in' ? '↓' : '↑';
  c.querySelector('b').textContent = name;
  c.querySelector('span').textContent = label === 'in' ? 'მიიღება…' : 'იგზავნება…';
  feed.append(c); pending++; syncEmpty();
  if (chatVisible()) scroller.scrollTop = scroller.scrollHeight;
  return {
    set(done, total) {
      c.querySelector('i').style.width = (done / total) * 100 + '%';
      c.querySelector('span').textContent = `${fmtSize(done)} / ${fmtSize(total)}`;
    },
    done() { c.remove(); pending--; syncEmpty(); },
  };
}

/* ---------------- storage view (this session only) ---------------- */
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
function renderStore() {
  const groups = $('#groups'); groups.replaceChildren();
  const files = items.filter((x) => x.kind === 'file' && x.name.toLowerCase().includes(query)).sort((a, b) => b.at - a.at);
  if (!files.length) {
    groups.append(el('div', 'store-empty', query ? 'ვერაფერი მოიძებნა' : 'საცავი ცარიელია.<br>აქ გამოჩნდება ყველა გადმოგზავნილი ფაილი.'));
    return;
  }
  for (const [key, label] of CATS) {
    const list = files.filter((f) => category(f) === key);
    if (!list.length) continue;
    const g = el('section', 'grp'); const h = el('h2'); h.textContent = label; h.append(el('span')); h.lastChild.textContent = list.length; g.append(h);
    if (key === 'image') {
      const grid = el('div', 'grid');
      for (const it of list) {
        const t = el('a', 'tile'); t.href = it.url; t.target = '_blank'; t.title = `${it.name} · ${who(it)}`;
        const img = el('img'); img.src = it.url; img.alt = it.name; t.append(img);
        const a = el('div', 'tact');
        a.append(actBtn(I.down, 'გადმოწერა', (e) => { e.preventDefault(); e.stopPropagation(); download(it); }));
        a.append(actBtn(I.trash, 'წაშლა', (e) => { e.preventDefault(); e.stopPropagation(); removeItem(it); }));
        t.append(a); grid.append(t);
      }
      g.append(grid);
    } else {
      const rows = el('div', 'rows');
      for (const it of list) {
        const r = el('div', 'row'); r.append(el('div', 'ico')); r.firstChild.textContent = extOf(it);
        const nm = el('div', 'nm', '<a></a><span></span>');
        nm.firstChild.textContent = it.name; nm.firstChild.href = it.url; nm.firstChild.target = '_blank';
        nm.lastChild.textContent = `${fmtSize(it.size)} · ${who(it)} · ${fmtDay(it.at)}`;
        const a = el('div', 'acts');
        a.append(actBtn(I.down, 'გადმოწერა', () => download(it)), actBtn(I.trash, 'წაშლა', () => removeItem(it)));
        r.append(nm, a); rows.append(r);
      }
      g.append(rows);
    }
    groups.append(g);
  }
}
function setTab(t) {
  tab = t;
  document.body.classList.toggle('in-store', t === 'store');
  renderStore();
  if (t === 'chat') scroller.scrollTop = scroller.scrollHeight;
}
/* storage column: collapses on desktop, becomes its own screen on a phone */
document.body.classList.toggle('store-off', localStorage.getItem('storeOff') === '1');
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
let storeAuto = false;
function openSettings(hash = '') {
  if (!spFrame.getAttribute('src') || hash) spFrame.src = 'settings.html' + hash;
  if (wide.matches && innerWidth < 1700 && !document.body.classList.contains('store-off')) { document.body.classList.add('store-off'); storeAuto = true; }
  sp.classList.add('open'); sp.setAttribute('aria-hidden', 'false'); document.body.classList.add('sp-open'); closeSide();
}
function closeSettings() { if (storeAuto) { document.body.classList.remove('store-off'); storeAuto = false; renderStore(); } sp.classList.remove('open'); sp.setAttribute('aria-hidden', 'true'); document.body.classList.remove('sp-open'); }
$('#setBtn').onclick = () => (sp.classList.contains('open') ? closeSettings() : openSettings());
$('#meBtn').onclick = () => openSettings('#name');
$('#spClose').onclick = closeSettings;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && sp.classList.contains('open') && !document.querySelector('dialog[open]')) closeSettings(); });
// the settings page runs in the frame and writes to the same localStorage: pick the changes up live
addEventListener('storage', (e) => {
  if (e.key === 'name') { myName = localStorage.getItem('name') || deviceName(); peersMap.set(did, myName); broadcast({ t: 'name', did, name: myName }); renderPeers(); }
  else if (e.key === 'sound') muted = localStorage.getItem('sound') === '0';
});

/* phone: side drawer */
const closeSide = () => document.body.classList.remove('side-open');
$('#menuBtn').onclick = () => document.body.classList.toggle('side-open');
$('#scrim').onclick = closeSide;
$('#q').addEventListener('input', (e) => { query = e.target.value.trim().toLowerCase(); renderStore(); });
$('#upBtn').onclick = () => $('#file').click();

/* ---------------- network: links ---------------- */
const open = (dc) => dc && dc.readyState === 'open';
const links = () => (mode === 'guest' ? [up] : [...guests].map((g) => g.dc)).filter(open);
const hasLinks = () => links().length > 0;
const sendJSON = (dc, obj) => open(dc) && dc.send(JSON.stringify(obj));
const broadcast = (obj, except) => links().forEach((dc) => dc !== except && sendJSON(dc, obj));
const hello = (dc) => sendJSON(dc, { t: 'hello', did, name: myName });
function broadcastPeers() {
  const list = [...peersMap].map(([d, name]) => ({ did: d, name }));
  broadcast({ t: 'peers', list });
}

function onMessage(dc, ev) {
  if (typeof ev.data !== 'string') return onChunk(dc, ev.data);
  let m; try { m = JSON.parse(ev.data); } catch { return; }
  const relay = () => mode === 'hub' && broadcast(m, dc);

  if (m.t === 'hello') {
    if (mode === 'hub') {
      const g = [...guests].find((x) => x.dc === dc); if (!g) return;
      g.did = m.did; g.name = m.name; peersMap.set(m.did, m.name);
      broadcastPeers();
    } else peersMap.set(m.did, m.name);
    renderPeers();
  } else if (m.t === 'peers') {
    peersMap.clear(); m.list.forEach((p) => peersMap.set(p.did, p.name)); renderPeers();
  } else if (m.t === 'name') {
    peersMap.set(m.did, m.name);
    if (mode === 'hub') { const g = [...guests].find((x) => x.dc === dc); if (g) g.name = m.name; broadcastPeers(); }
    renderPeers();
  } else if (m.t === 'text') {
    addItem({ id: m.id, kind: 'text', text: m.text, did: m.did, by: m.by, at: m.at }); relay();
  } else if (m.t === 'file-start') {
    incoming.set(m.id, { meta: m, chunks: [], got: 0, card: progressCard(m.name, 'in') }); relay();
  } else if (m.t === 'file-end') {
    const r = incoming.get(m.id); if (!r) return;
    incoming.delete(m.id); r.card.done();
    const blob = new Blob(r.chunks, { type: r.meta.type });
    addItem({ id: m.id, kind: 'file', name: r.meta.name, type: r.meta.type, size: r.meta.size, did: r.meta.did, by: r.meta.by, at: r.meta.at, url: URL.createObjectURL(blob) });
    relay();
  } else if (m.t === 'del') {
    delItem(m.id); relay();
  }
}
const incoming = new Map();
function onChunk(dc, buf) {
  const id = new DataView(buf).getUint32(0).toString(16).padStart(8, '0');
  const r = incoming.get(id); if (!r) return;
  r.chunks.push(new Uint8Array(buf, 4)); r.got += buf.byteLength - 4;
  r.card.set(Math.min(r.got, r.meta.size), r.meta.size);
  if (mode === 'hub') links().forEach((l) => l !== dc && l.send(buf));
}

function attach(dc, role, g) {
  dc.binaryType = 'arraybuffer';
  dc.bufferedAmountLowThreshold = 1024 * 1024;
  dc.onmessage = (ev) => onMessage(dc, ev);
  dc.onopen = () => {
    if (role === 'host') { guests.add(g); pendingOffer = null; newOffer(); }
    else { mode = 'guest'; up = dc; $('#ansDlg').close(); }
    hello(dc); toast('დაკავშირდა'); tone([660, 990], 0.09); renderAll();
  };
  dc.onclose = () => {
    if (role === 'host') {
      guests.delete(g); if (g.did) peersMap.delete(g.did); broadcastPeers();
    } else if (up === dc) {
      up = null; mode = 'hub'; peersMap.clear(); peersMap.set(did, myName); guestPc = null;
      toast('კავშირი გაწყდა'); if (!pendingOffer) newOffer();
    }
    renderAll();
  };
}

/* ---------------- WebRTC pairing ---------------- */
const newPC = () => {
  const pc = new RTCPeerConnection({ iceServers: [] }); // LAN only: no STUN, no TURN, no third party
  pc.addEventListener('iceconnectionstatechange', () => { if (pc.iceConnectionState === 'failed') toast('ვერ დაუკავშირდა: ორივე მოწყობილობა ერთ Wi-Fi-ზე უნდა იყოს (სტუმრების ქსელი და „AP isolation“ ხელს უშლის)'); });
  return pc;
};
function gathered(pc) {
  return new Promise((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, 3000);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}
// A page opened as "localhost" is unreachable from a phone, so the QR must carry the LAN address.
// (When the app is served from a real host, location.origin is already right.)
let origin = location.origin;
async function resolveOrigin() {
  if (!/^(localhost|127\.|\[::1\])/.test(location.hostname)) return;
  try {
    const i = await (await fetch('lan.json', { cache: 'no-store' })).json();
    if (i.addresses?.[0]) origin = `${location.protocol}//${i.addresses[0]}:${location.port || i.port}`;
  } catch { /* hosted: no lan.json */ }
}
const base = () => origin + location.pathname;

let pendingOffer = null; // { pc, dc, code, url }
let guestPc = null;
async function newOffer() {
  if (pendingOffer) { pendingOffer.pc.close(); pendingOffer = null; }
  const pc = newPC(), dc = pc.createDataChannel('drop');
  const p = (pendingOffer = { pc, dc, code: null, url: null });
  renderPair();
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  if (pendingOffer !== p) return;
  p.code = await pack(pc.localDescription.sdp);
  p.url = `${base()}#o=${p.code}`;
  attach(dc, 'host', { dc, did: null, name: '' });
  renderPair();
}

async function applyAnswer(code) {
  if (!pendingOffer?.code) return toast('ჯერ კოდი მზადდება…');
  try {
    await pendingOffer.pc.setRemoteDescription({ type: 'answer', sdp: await unpack(code) });
    toast('ვუკავშირდებით…');
    $('#dlg').close();
  } catch { toast('კოდი არასწორია'); }
}

async function joinOffer(code) {
  if (guests.size) return toast('ეს მოწყობილობა უკვე ჰოსტია');
  try {
    const sdp = await unpack(code);
    if (pendingOffer) { pendingOffer.pc.close(); pendingOffer = null; }
    if (guestPc) guestPc.close();
    const pc = (guestPc = newPC());
    pc.ondatachannel = (e) => attach(e.channel, 'guest');
    await pc.setRemoteDescription({ type: 'offer', sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    const answer = 'drop1:' + (await pack(pc.localDescription.sdp));
    $('#ansQr').innerHTML = qrSvg(answer);
    $('#ansCopy').onclick = () => copy(answer).then(() => toast('კოპირებულია'));
    $('#ansCode').value = answer; $('#ansCopy').innerHTML = I.copy;
    stopScan(); $('#dlg').close();
    $('#ansDlg').showModal();
    setTimeout(() => { if (!up && guestPc === pc) { toast('ვერ დაუკავშირდა · სცადე თავიდან'); $('#ansDlg').close(); if (!pendingOffer) newOffer(); } }, 90_000);
  } catch (e) { console.error(e); toast('კოდი არასწორია'); if (!pendingOffer) newOffer(); }
}

function handleCode(text) {
  text = String(text).trim();
  const o = text.match(/#o=([\w-]+)/);
  if (o) return joinOffer(o[1]);
  if (text.startsWith('drop1:')) return applyAnswer(text.slice(6));
  toast('ამოუცნობი კოდი');
}

/* ---------------- pair panel ---------------- */
function pairBody(withVideo = true) { // the camera <video> is a single node: only one of the two copies (page / dialog) may hold it
  const showCam = scanning && withVideo;
  const box = el('div', 'pair');
  const qr = el('div', 'qr big' + (pendingOffer?.url ? '' : ' wait') + (showCam ? ' scan' : ' scanable'));
  if (showCam) qr.append(camVideo); else if (pendingOffer?.url) qr.innerHTML = qrSvg(pendingOffer.url); else qr.textContent = 'მზადდება…';
  const h = el('h1'); h.textContent = 'დაამატე მოწყობილობა';
  const steps = el('ol', 'steps', '<li>ტელეფონით დაასკანირე ეს QR, ან დააკოპირე კოდი და გაუგზავნე მეორე მოწყობილობას</li><li>იქ გამოჩნდება პასუხის კოდი: დაასკანირე ან ჩასვი ქვემოთ</li>');
  const code = el('div', 'codebox2');
  code.append(el('label', null, 'შენი კოდი (გაუგზავნე მეორე მოწყობილობას)'));
  const line = el('div', 'codeline');
  const ci = el('input'); ci.readOnly = true; ci.spellcheck = false; ci.value = pendingOffer?.url || 'მზადდება…'; ci.setAttribute('aria-label', 'შენი კოდი'); ci.onfocus = () => ci.select();
  const cp = el('button', 'icon copyi'); cp.type = 'button'; cp.innerHTML = I.copy; cp.title = 'კოდის კოპირება'; cp.setAttribute('aria-label', 'კოდის კოპირება'); cp.disabled = !pendingOffer?.url; cp.onclick = () => copy(pendingOffer.url).then(() => toast('კოპირებულია'));
  line.append(ci, cp); code.append(line);
  const form = el('form', 'codein'); form.autocomplete = 'off';
  const inp = el('input'); inp.placeholder = 'ჩასვი მეორე მოწყობილობის კოდი'; inp.spellcheck = false; inp.setAttribute('aria-label', 'მეორე მოწყობილობის კოდი');
  const go = el('button', 'pill solid'); go.type = 'submit'; go.textContent = 'დაკავშირება';
  form.append(inp, go); form.onsubmit = (e) => { e.preventDefault(); if (inp.value.trim()) handleCode(inp.value); };
  const flip = el('button', 'flipbtn' + (showCam ? ' on' : '')); flip.type = 'button'; flip.innerHTML = I.cam; flip.title = showCam ? 'უკან QR-ზე დაბრუნება' : 'კამერით დასკანირება'; flip.setAttribute('aria-label', flip.title);
  flip.onclick = toggleScan; qr.onclick = () => { if (qr.classList.contains('scanable')) toggleScan(); };
  if (noCam) { flip.hidden = true; qr.classList.remove('scanable'); }
  const card = el('div', 'qrcard'); card.append(qr, flip);
  box.append(card, h, steps, code, form);
  return box;
}
function renderPair() {
  const inDlg = $('#dlg').open;
  $('#pair').replaceChildren(pairBody(!inDlg));
  $('#pairDlg').replaceChildren(pairBody(inDlg));
}
$('#qrBtn').onclick = $('#chQr').onclick = $('#addRoomBtn').onclick = () => { closeSide(); $('#dlg').showModal(); };

/* ---------------- camera scan (inline, in place of the QR) ---------------- */
let scanStream = null, scanRaf = 0, scanning = false;
const camVideo = document.createElement('video'); camVideo.muted = true; camVideo.playsInline = true;
// why the camera did not open: a PC without a webcam gives no permission prompt at all, which looked like "no access"
const camMsg = (e) => {
  const n = e?.name || '';
  if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return 'ამ მოწყობილობაზე კამერა ვერ მოიძებნა. ჩასვი კოდი ველში';
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return 'კამერაზე ნებართვა დაბლოკილია. ჩართე ბრაუზერის (ან პროგრამის) პარამეტრებში, ან ჩასვი კოდი ველში';
  if (n === 'NotReadableError' || n === 'AbortError') return 'კამერა სხვა პროგრამას უკავია. ჩასვი კოდი ველში';
  return 'კამერა ვერ გაიხსნა. ჩასვი კოდი ველში';
};
const getCam = async () => { try { return await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch (e) { if (e?.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia({ video: true, audio: false }); throw e; } };
let noCam = false; // no camera on this device (typical PC): the camera button is not offered
navigator.mediaDevices?.enumerateDevices?.().then((d) => { noCam = !d.some((x) => x.kind === 'videoinput'); if (noCam) renderPair(); }).catch(() => {});
async function toggleScan() {
  if (scanning) return stopScan();
  if (!navigator.mediaDevices?.getUserMedia) return toast(isSecureContext ? 'კამერა მიუწვდომელია · ჩასვი კოდი ველში' : 'კამერას დაცული (https) გვერდი სჭირდება · ჩასვი კოდი ველში');
  try { scanStream = await getCam(); } catch (e) { return toast(camMsg(e)); }
  camVideo.srcObject = scanStream;
  scanning = true; renderPair(); // the video must sit in the page before it plays (iOS)
  await camVideo.play().catch(() => {});
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tick = () => {
    if (!scanStream) return;
    if (camVideo.readyState >= 2 && camVideo.videoWidth) {
      const s = Math.min(1, 720 / camVideo.videoWidth);
      canvas.width = camVideo.videoWidth * s; canvas.height = camVideo.videoHeight * s;
      ctx.drawImage(camVideo, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (hit?.data) { const text = hit.data; stopScan(); return handleCode(text); }
    }
    scanRaf = requestAnimationFrame(tick);
  };
  tick();
}
function stopScan() {
  if (!scanning && !scanStream) return;
  cancelAnimationFrame(scanRaf);
  scanStream?.getTracks().forEach((t) => t.stop()); scanStream = null; camVideo.srcObject = null;
  scanning = false; renderPair();
}

/* ---------------- peers line + rename ---------------- */
const initial = (n) => ([...String(n || '?').trim()][0] || '?').toUpperCase();
const hue = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) % 360; return x; };
function renderPeers() {
  const live = hasLinks(), others = [...peersMap].filter(([d]) => d !== did);
  $('#meName').textContent = myName; $('#meInitial').textContent = initial(myName); $('#meBtn').style.setProperty('--h', hue(myName));
  $('#dot').classList.toggle('on', live);
  $('#meSub').textContent = live ? `დაკავშირებულია · ${peersMap.size} წევრი` : 'ელოდება მოწყობილობებს';
  $('#chTitle').textContent = '# პირდაპირი სესია';
  $('#chSub').textContent = live ? others.map(([, n]) => n).join(', ') : 'ელოდება სხვა მოწყობილობებს';
  const box = $('#roomList'); box.replaceChildren();
  const wrap = el('div', 'room-item on'), btn = el('button', 'room-btn'); btn.type = 'button';
  const hs = el('span', 'hash'); hs.textContent = '#'; const nm = el('span', 'rn'); nm.textContent = 'პირდაპირი სესია'; btn.append(hs, nm);
  const ul = el('ul', 'members');
  for (const [d, n] of [[did, myName], ...others]) {
    const li = el('li', d === did ? 'me' : ''), av = el('span', 'av sm'); av.textContent = initial(n); av.style.setProperty('--h', hue(n));
    const t = el('span', 'mn'); t.textContent = n; li.append(av, t); if (d === did) li.append(el('em', null, 'შენ')); ul.append(li);
  }
  if (!live) ul.append(el('li', 'wait', 'ელოდება სხვა მოწყობილობებს'));
  wrap.append(btn, ul); box.append(wrap);
}
function renderAll() {
  renderPeers(); syncEmpty();
  const full = mode === 'guest' && hasLinks();
  $('#qrBtn').hidden = full; $('#chQr').hidden = full; $('#addRoomBtn').hidden = full;
}

/* ---------------- sending ---------------- */
const input = $('#input'), send = $('#send');
const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 160) + 'px'; send.disabled = !input.value.trim(); };
input.addEventListener('input', grow); grow();
const touch = matchMedia('(pointer: coarse)').matches;
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !touch && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); }
});
$('#composer').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  if (!hasLinks()) return toast('ჯერ დააკავშირე მოწყობილობა');
  const m = { t: 'text', id: hex(8), text, did, by: myName, at: Date.now() };
  addItem({ id: m.id, kind: 'text', text, did, by: myName, at: m.at });
  broadcast(m);
  input.value = ''; grow(); if (!touch) input.focus();
});

const CHUNK = 64 * 1024;
// back-pressure: wait until the channel's send buffer has drained. Safe for several waiters at once; the timer also covers a missed event
const HIGH_WATER = 4 * 1024 * 1024, LOW_WATER = 1024 * 1024;
function drain(dc) {
  if (dc.bufferedAmount < HIGH_WATER) return;
  return new Promise((res) => {
    const done = () => { clearInterval(t); dc.removeEventListener('bufferedamountlow', done); res(); };
    const t = setInterval(() => { if (dc.readyState !== 'open' || dc.bufferedAmount < LOW_WATER) done(); }, 250);
    dc.addEventListener('bufferedamountlow', done);
  });
}
let wake = null;
async function sendFile(file) {
  const targets = links();
  if (!targets.length) return toast('ჯერ დააკავშირე მოწყობილობა');
  try { wake = await navigator.wakeLock?.request('screen'); } catch { /* optional: keeps the phone screen on while sending */ }
  const id = hex(4), idNum = parseInt(id, 16);
  const name = file.name || 'image.png', type = file.type || 'application/octet-stream';
  const at = Date.now();
  const card = progressCard(name, 'out');
  broadcast({ t: 'file-start', id, name, type, size: file.size, did, by: myName, at });
  try {
    for (let off = 0; off < file.size; off += CHUNK) {
      const data = await file.slice(off, off + CHUNK).arrayBuffer();
      const frame = new Uint8Array(4 + data.byteLength);
      new DataView(frame.buffer).setUint32(0, idNum); frame.set(new Uint8Array(data), 4);
      for (const dc of links()) { await drain(dc); dc.send(frame); }
      card.set(Math.min(off + CHUNK, file.size), file.size);
    }
    broadcast({ t: 'file-end', id });
    addItem({ id, kind: 'file', name, type, size: file.size, did, by: myName, at, url: URL.createObjectURL(file) });
  } catch { toast('ვერ გაიგზავნა'); }
  card.done(); wake?.release().catch(() => {}); wake = null;
}
let sendChain = Promise.resolve(); // files go one after another: several at once would fight over the same channel
const sendAll = (files) => [...files].forEach((f) => { sendChain = sendChain.then(() => sendFile(f)).catch(() => {}); });
function removeItem(it) { delItem(it.id); broadcast({ t: 'del', id: it.id }); }

const aMenu = $('#aMenu');
if (!matchMedia('(pointer: coarse)').matches) aMenu.querySelectorAll('.cam').forEach((b) => (b.hidden = true)); // phone camera app only makes sense on a phone
const closeMenu = () => { aMenu.hidden = true; $('#attach').setAttribute('aria-expanded', 'false'); };
$('#attach').setAttribute('aria-haspopup', 'menu');
$('#attach').onclick = () => {
  if (!aMenu.querySelector('.cam:not([hidden])')) return $('#file').click();
  const o = aMenu.hidden; aMenu.hidden = !o; $('#attach').setAttribute('aria-expanded', String(o));
};
aMenu.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (!b) return; closeMenu(); $('#' + b.dataset.pick).click(); });
addEventListener('click', (e) => { if (!aMenu.hidden && !e.target.closest('#aMenu, #attach')) closeMenu(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
$('#file').onchange = (e) => { sendAll(e.target.files); e.target.value = ''; };
const shot = (kind) => (e) => {
  sendAll([...e.target.files].map((f) => new File([f], `${kind}-${stamp()}.${(f.name.split('.').pop() || (kind === 'foto' ? 'jpg' : 'mp4')).toLowerCase()}`, { type: f.type })));
  e.target.value = '';
};
$('#photo').onchange = shot('foto'); $('#video').onchange = shot('video');

/* close session: drop every link, optionally erase copies here and on the other devices */
$('#exitBtn').onclick = () => { $('#exWipe').checked = true; $('#exAll').checked = false; $('#exitDlg').showModal(); };
$('#exAll').onchange = (e) => { if (e.target.checked) $('#exWipe').checked = true; };
$('#exWipe').onchange = (e) => { if (!e.target.checked) $('#exAll').checked = false; };
$('#exOk').onclick = async () => {
  const wipe = $('#exWipe').checked, all = $('#exAll').checked;
  $('#exitDlg').close();
  if (all) { items.forEach((it) => broadcast({ t: 'del', id: it.id })); await new Promise((r) => setTimeout(r, 300)); }
  for (const dc of links()) try { dc.close(); } catch {}
  guests.clear(); up = null; mode = 'hub'; peersMap.clear(); peersMap.set(did, myName); pendingOffer = null;
  if (wipe) [...items].forEach((it) => delItem(it.id));
  newOffer(); renderAll();
  toast(all ? 'სესია დაიხურა, ყველაფერი წაიშალა' : wipe ? 'სესია დაიხურა, ასლები წაიშალა' : 'სესია დაიხურა');
};
addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); sendAll(files); }
});
let depth = 0; const drop = $('#drop');
addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { depth++; drop.classList.add('on'); } });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; drop.classList.remove('on'); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); depth = 0; drop.classList.remove('on'); if (e.dataTransfer?.files.length) sendAll(e.dataTransfer.files); });

/* ---------------- sound + notifications ---------------- */
let ac = null;
const unlock = () => { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); };
['pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, unlock, { passive: true }));
let muted = localStorage.getItem('sound') === '0';
function tone(freqs, vol = 0.16) {
  if (muted || !ac || ac.state !== 'running') return;
  const t = ac.currentTime;
  freqs.forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), at = t + i * 0.12;
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.45);
  });
}
const notifyOn = () => 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('notify') !== '0';
const paintSettings = () => {};
let unread = 0;
const baseTitle = document.title;
function clearUnread() { unread = 0; document.title = baseTitle; }
addEventListener('focus', clearUnread);
document.addEventListener('visibilitychange', () => { if (!document.hidden) clearUnread(); });
function incomingAlert(it) {
  tone([880, 1318.5]);
  if (document.hasFocus() && !document.hidden) return;
  document.title = `(${++unread}) ${baseTitle}`;
  if (!notifyOn()) return;
  const opts = { body: it.kind === 'text' ? it.text.slice(0, 140) : '📎 ' + it.name, tag: 'drop', renotify: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' };
  const title = it.by || 'drop';
  navigator.serviceWorker?.ready.then((r) => r.showNotification(title, opts)).catch(() => { try { new Notification(title, opts); } catch {} });
}
paintSettings();

/* ---------------- install (one tap, native prompt) ---------------- */
let deferred = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
const installBtn = $('#install'), offer = $('#offer');
async function doInstall() {
  if (deferred) { const p = deferred; deferred = null; installBtn.hidden = true; offer.hidden = true; p.prompt(); await p.userChoice; return; }
  if (ios) { $('#instDlg').showModal(); }
}
// installing is offered only on the hub page (/hub)
addEventListener('appinstalled', () => { deferred = null; installBtn.hidden = true; offer.hidden = true; toast('დაყენდა'); });
// (no install button here) // iOS has no install API; Safari's share sheet is the only way
installBtn.onclick = doInstall;
$('#offerYes').onclick = doInstall;
$('#offerNo').onclick = () => { offer.hidden = true; localStorage.setItem('offerSnooze', Date.now() + 7 * 864e5); };

/* ---------------- PWA ---------------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') navigator.serviceWorker?.getRegistration().then((r) => r?.update());
});

/* ---------------- boot ---------------- */
setTab('chat');
renderAll();
const hashOffer = location.hash.match(/^#o=([\w-]+)/);
if (hashOffer) {
  history.replaceState(null, '', location.pathname + location.search); // a reload must not reuse a spent offer
  joinOffer(hashOffer[1]);
} else resolveOrigin().then(newOffer);
addEventListener('hashchange', () => {
  const m = location.hash.match(/^#o=([\w-]+)/);
  if (m) { history.replaceState(null, '', location.pathname + location.search); joinOffer(m[1]); }
});

/* inside the hub (/hub?…): the hub's own bar is hidden on phones, so the way back to the cards lives in this menu */
if (new URLSearchParams(location.search).has('hub') && parent !== window) {
  const hb = document.querySelector('#hubBack');
  hb.hidden = false; hb.onclick = () => parent.postMessage({ drop: 'home' }, location.origin);
}
