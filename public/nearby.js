const $ = (s) => document.querySelector(s);
const H = { 'X-Drop-UI': '1', 'Content-Type': 'application/json' };
const api = (p, body) => fetch('/api/nearby/' + p, body === undefined ? {} : { method: 'POST', headers: H, body: JSON.stringify(body) }).then((r) => r.json());
let S = { me: {}, peers: [], chats: {}, requests: [] };
let sel = null;           // selected device id
const connecting = new Set();
const notes = {};         // per-device local hints (declined, unreachable...)

const fmt = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB');
const hm = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let tt; const toast = (t) => { const x = $('#toast'); x.textContent = t; x.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => x.classList.remove('on'), 3200); };
const osName = (o) => ({ win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[o] || o || '');

async function copyText(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); try { document.execCommand('copy'); } catch {} a.remove(); }
  toast('დაკოპირდა');
}
async function load() { S = await api('state'); render(); }
let lt; const reload = () => { clearTimeout(lt); lt = setTimeout(load, 80); };

function render() {
  if (!$('#sheet').hidden) paintTrusted();
  $('#meLine').textContent = S.me.visible ? `${S.me.name} · ჩანს ქსელში` : `${S.me.name} · არ ჩანს ქსელში`;
  $('#off').hidden = S.me.visible;
  $('#empty').hidden = S.peers.length > 0;
  // incoming requests
  const rq = $('#reqs'); rq.replaceChildren();
  for (const r of S.requests) {
    const d = el('div', 'req');
    d.append(el('b', '', r.changed ? `⚠ ${r.name}: ვინაობა შეიცვალა` : `${r.name} გთხოვს დაკავშირებას`));
    d.append(el('small', '', r.changed ? 'ეს სახელი ადრე იყო ნაცნობი, მაგრამ ახლა სხვა სერტიფიკატით მოდის: ან drop თავიდან დააყენეს, ან სხვა კომპიუტერი თავს ასე ასაღებს. დაუშვი მხოლოდ თუ დარწმუნებული ხარ.' : `${r.ip} · დაშვების შემდეგ შეძლებს შეტყობინებისა და ფაილის გამოგზავნას`));
    const cd = el('div', 'code'); cd.append(el('span', '', 'კოდი'), el('b', '', r.code), el('span', '', 'მეორე კომპიუტერზეც იგივე უნდა ეწეროს')); d.append(cd);
    let rem = null;
    if (!r.changed) { const l = el('label', 'chk'); rem = document.createElement('input'); rem.type = 'checkbox'; l.append(rem, document.createTextNode(' დაიმახსოვრე, შემდეგში კითხვის გარეშე')); d.append(l); }
    const bt = el('div'); const no = el('button', 'pill', 'უარი'), yes = el('button', 'pill solid', r.changed ? 'მაინც დაშვება' : 'დაშვება');
    no.onclick = () => api('respond', { rid: r.rid, accept: false }).then(load);
    yes.onclick = () => api('respond', { rid: r.rid, accept: true, remember: !!rem?.checked }).then(load);
    bt.append(no, yes); d.append(bt); rq.append(d);
  }
  // device list
  const list = $('#list'); list.replaceChildren();
  for (const p of S.peers) {
    const b = el('button', 'dev' + (p.id === sel ? ' sel' : '') + (p.unread ? ' unr' : ''));
    const av = el('div', 'av', (p.name[0] || '?').toUpperCase());
    const t = el('div', 't');
    const sub = p.last ? (p.last.dir === 'out' ? 'შენ: ' : '') + (p.last.text || '📎 ' + p.last.file) : `${osName(p.os)} · ${p.ip}`;
    t.append(el('b', '', p.name), el('span', '', sub));
    b.append(av, t);
    if (p.unread) b.append(el('span', 'cnt', p.unread > 99 ? '99+' : String(p.unread)));
    else b.append(el('span', 'badge' + (p.changed ? ' bad' : p.approved ? '' : ' new'), p.changed ? 'ვინაობა შეიცვალა' : p.approved ? 'დაკავშირებულია' : p.trusted ? 'ნაცნობი' : 'ახალი'));
    b.onclick = () => {
      sel = p.id; $('#app').dataset.view = 'chat'; render();
      if (p.trusted && !p.changed && !p.approved && !connecting.has(p.id)) $('#cnBtn').click(); // known computer: reconnect right away
    };
    list.append(b);
  }
  renderChat();
}

function renderChat() {
  const p = S.peers.find((x) => x.id === sel);
  $('#welcome').hidden = !!p; $('#chat').hidden = !p;
  if (!p) { if (sel) { sel = null; $('#app').dataset.view = 'list'; $('#welcome').hidden = false; } return; }
  $('#chAv').textContent = (p.name[0] || '?').toUpperCase(); $('#chName').textContent = p.name;
  $('#chSub').textContent = p.approved ? ` ${osName(p.os)} · ${p.ip} · დაშიფრული კავშირი · კოდი ${p.code}` : ` ${osName(p.os)} · ${p.ip}`;
  if (p.approved && p.unread && document.visibilityState === 'visible') api('read', { id: p.id }).then(reload);
  const cn = $('#connect'), comp = $('#composer');
  cn.hidden = p.approved; comp.classList.toggle('off', !p.approved); $('#endChat').hidden = !p.approved;
  if (!p.approved) {
    const n = notes[p.id], busy = connecting.has(p.id);
    $('#cnTitle').textContent = busy ? 'ველოდებით დადასტურებას…' : (n?.title || (p.changed ? '⚠ ვინაობა შეიცვალა' : p.trusted ? 'ნაცნობი კომპიუტერი' : 'ჯერ დაუკავშირდი'));
    $('#cnText').textContent = busy ? `${p.name}-ის ეკრანზე გამოჩნდა მოთხოვნა. როცა „დაშვებას“ დააჭირებს, აქ ჩატი გაიხსნება.` : (n?.text || (p.changed ? 'ეს სახელი ადრე იყო ნაცნობი, ახლა კი სხვა სერტიფიკატით ჩანს. შესაძლოა drop თავიდან დააყენეს, შესაძლოა სხვა კომპიუტერი თავს ასე ასაღებს. დაკავშირება მხოლოდ მაშინ, თუ დარწმუნებული ხარ.' : `${p.name}-ს დაუდასტურებლად ვერაფერს გაუგზავნი. მოთხოვნას ის თავის ეკრანზე დაინახავს.`));
    $('#cnCode').hidden = !(busy || !p.trusted || p.changed); $('#cnCodeVal').textContent = p.code;
    $('#cnRemWrap').hidden = p.trusted && !p.changed;
    $('#cnBtn').textContent = busy ? 'მიმდინარეობს…' : (p.changed ? 'მაინც დაკავშირება' : n ? 'სცადე ისევ' : 'დაკავშირება'); $('#cnBtn').disabled = busy;
  }
  const box = $('#msgs'), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  box.replaceChildren();
  const items = S.chats[p.id] || [];
  if (p.approved && !items.length) box.append(el('div', 'sys', 'დაკავშირებულია. დაწერე შეტყობინება ან ჩააგდე ფაილი.'));
  for (const it of items) {
    const m = el('div', 'm ' + it.dir);
    if (it.kind === 'text') { m.append(document.createTextNode(it.text)); const cp = el('button', 'cp'); cp.type = 'button'; cp.title = 'კოპირება'; cp.innerHTML = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>'; cp.onclick = () => copyText(it.text); m.append(cp); }
    else {
      const f = el('div', 'f'), top = el('div', 'top'), fi = el('div', 'fi'); fi.innerHTML = '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>';
      const nm = el('div'); nm.append(el('b', '', it.name), el('span', '', it.state === 'done' ? fmt(it.size) : it.state === 'failed' ? 'ვერ გადაიცა' : `${fmt(it.got || 0)} / ${fmt(it.size)}`)); nm.firstChild.after(document.createElement('br'));
      top.append(fi, nm); f.append(top);
      if (it.state === 'sending' || it.state === 'receiving') { const bar = el('div', 'bar'), i = el('i'); i.style.width = (it.size ? Math.min(100, (it.got / it.size) * 100) : 0) + '%'; i.id = 'p-' + it.id; bar.append(i); f.append(bar); }
      if (it.dir === 'in' && it.state === 'done') { const a = el('div', 'act'), r = el('button', '', 'საქაღალდეში ჩვენება'); r.type = 'button'; r.onclick = () => api('reveal', { id: it.id }); a.append(r); f.append(a); }
      m.append(f);
    }
    m.append(el('small', '', hm(it.at))); box.append(m);
  }
  if (stick) box.scrollTop = box.scrollHeight;
}

/* ----- actions ----- */
$('#cnBtn').onclick = async () => {
  const p = S.peers.find((x) => x.id === sel); if (!p || connecting.has(p.id)) return;
  connecting.add(p.id); delete notes[p.id]; renderChat();
  const r = await api('connect', { id: p.id, remember: $('#cnRem').checked, force: !!p.changed }).catch(() => ({ state: 'unreachable' }));
  connecting.delete(p.id);
  if (r.state !== 'accepted') notes[p.id] = {
    declined: { title: 'დაკავშირებაზე უარი თქვეს', text: 'მეორე მხარემ მოთხოვნა არ დაუშვა. შეგიძლია ცოტა ხანში ისევ სცადო.' },
    timeout: { title: 'პასუხი არ მოვიდა', text: 'მეორე მხარემ ერთ წუთში არ უპასუხა. სთხოვე, რომ drop-ის ფანჯარა გახსნას და ისევ სცადე.' },
    hidden: { title: 'ეს კომპიუტერი ახლა აღარ ჩანს', text: 'მეორე მხარემ „გამოჩენა ქსელში“ გამორთო.' },
    'identity-changed': { title: '⚠ ვინაობა შეიცვალა', text: 'ამ სახელით ადრე სხვა სერტიფიკატი იყო დამახსოვრებული. დაკავშირება დაბლოკილია.' },
    'old-version': { title: 'მეორე კომპიუტერზე ძველი ვერსიაა', text: 'გახსენი იქ drop, ის თავად განახლდება, მერე სცადე ისევ.' },
    unreachable: { title: 'ვერ მივაღწიეთ', text: 'ქსელი ხედავს ამ კომპიუტერს, მაგრამ კავშირი ვერ შედგა. ხშირად მიზეზი Windows Firewall-ია: მეორე კომპიუტერზე გაუშვი start.bat და დაუშვი წვდომა.' },
  }[r.state] || { title: 'დაკავშირება ვერ მოხერხდა', text: 'სცადე ისევ.' };
  await load();
};
$('#composer').onsubmit = async (e) => {
  e.preventDefault(); const t = $('#text').value.trim(); if (!t || !sel) return;
  $('#text').value = '';
  const r = await api('send', { id: sel, text: t }).catch(() => ({ state: 'unreachable' }));
  if (r.state !== 'ok') { toast(r.state === 'not-approved' ? 'მეორე მხარეს კავშირი დაკარგული აქვს, დაუკავშირდი ხელახლა' : 'შეტყობინება ვერ გაიგზავნა'); $('#text').value = t; }
  load();
};
$('#attach').onclick = () => $('#file').click();
$('#file').onchange = (e) => { sendFiles([...e.target.files]); e.target.value = ''; };
function sendFiles(fs) {
  const id = sel; if (!id) return;
  for (const f of fs) {
    const x = new XMLHttpRequest();
    x.open('POST', `/api/nearby/sendfile?id=${encodeURIComponent(id)}&name=${encodeURIComponent(f.name)}&size=${f.size}`);
    x.setRequestHeader('X-Drop-UI', '1'); x.setRequestHeader('Content-Type', 'application/octet-stream');
    x.onload = () => { let r = {}; try { r = JSON.parse(x.responseText); } catch {} if (r.state !== 'done') toast(r.error === 'too-big' ? `„${f.name}“ ძალიან დიდია (მაქსიმუმ 2 GB)` : `„${f.name}“ ვერ გადაიცა`); load(); };
    x.onerror = () => { toast(`„${f.name}“ ვერ გადაიცა`); load(); };
    x.send(f);
    setTimeout(load, 250);
  }
}
addEventListener('dragover', (e) => { if (sel) { e.preventDefault(); document.body.classList.add('dropping'); } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('dropping'); const p = S.peers.find((x) => x.id === sel); if (p?.approved && e.dataTransfer.files.length) sendFiles([...e.dataTransfer.files]); });
$('#endChat').onclick = async () => {
  const p = S.peers.find((x) => x.id === sel); if (!p) return;
  if (!confirm('დავასრულოთ ჩატი ' + p.name + '-თან? ორივე მხარეს წაიშლება შეტყობინებები და კავშირი. მიღებული ფაილები საქაღალდეში დარჩება.')) return;
  await api('end', { id: p.id }); delete notes[p.id]; toast('ჩატი დასრულდა, შეტყობინებები წაიშალა'); load();
};
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') renderChat(); });
const hm0 = location.hash.match(/chat=([0-9a-f]+)/); if (hm0) { sel = hm0[1]; $('#app').dataset.view = 'chat'; }
$('#toList').onclick = () => { $('#app').dataset.view = 'list'; };

/* ----- settings ----- */
function paintTrusted() {
  const box = $('#trustList'); box.replaceChildren();
  if (!S.trusted?.length) { box.append(el('span', 'muted', 'ჯერ არცერთი')); return; }
  for (const t of S.trusted) { const r = el('div', 'tr'); r.append(el('span', '', t.name + (t.online ? ' · ახლა ქსელშია' : '')), (() => { const b = el('button', 'pill danger', 'წაშლა'); b.type = 'button'; b.onclick = async () => { await api('forget', { id: t.id }); toast('ნაცნობებიდან წაიშალა'); load(); }; return b; })()); box.append(r); }
}
const sheet = (on) => { if (on) { paintSound(); paintTrusted(); } $('#sheet').hidden = !on; $('#scrim').hidden = !on; if (on) { $('#vis').checked = !!S.me.visible; $('#nm').value = S.me.name || ''; $('#dlPath').textContent = S.me.downloads || ''; } };
$('#gear').onclick = () => sheet(true); $('#sheetX').onclick = () => sheet(false); $('#scrim').onclick = () => sheet(false);
$('#vis').onchange = async (e) => { S.me = await api('settings', { visible: e.target.checked }); toast(S.me.visible ? 'შენი კომპიუტერი ახლა ჩანს ქსელში' : 'შენი კომპიუტერი ქსელში აღარ ჩანს'); load(); };
$('#nm').onchange = async (e) => { if (e.target.value.trim()) { S.me = await api('settings', { name: e.target.value }); load(); } };
$('#turnOn').onclick = async () => { S.me = await api('settings', { visible: true }); toast('შენი კომპიუტერი ახლა ჩანს ქსელში'); load(); };

/* ----- sounds ----- */
function paintSound() {
  const s = DropSound.get();
  $('#sOn').checked = s.on; $('#sVol').value = s.vol; $('#sConn').checked = s.conn; $('#sMsg').checked = s.msg; $('#sFile').checked = s.file;
  $('#sSub').classList.toggle('off', !s.on);
}
for (const [id, k] of [['#sOn', 'on'], ['#sConn', 'conn'], ['#sMsg', 'msg'], ['#sFile', 'file']]) $(id).onchange = (e) => { DropSound.set({ [k]: e.target.checked }); paintSound(); };
$('#sVol').oninput = (e) => DropSound.set({ vol: Number(e.target.value) });
$('#sVol').onchange = () => DropSound.play('msg', true);
document.querySelectorAll('.tests button').forEach((b) => (b.onclick = () => DropSound.play(b.dataset.t, true)));
paintSound();

/* ----- live updates ----- */
if (top === window) DropSound.watch((e) => { if (e.t === 'ended') toast(e.name + '-მა ჩატი დაასრულა'); }); // opened on its own: this page plays the sounds itself
function live() {
  const es = new EventSource('/api/nearby/events');
  es.onmessage = (m) => {
    const e = JSON.parse(m.data);
    if (e.t === 'changed') reload();
    else if (e.t === 'request') { reload(); }
    else if (e.t === 'progress') {
      const i = document.getElementById('p-' + e.id); if (i && e.size) i.style.width = Math.min(100, (e.got / e.size) * 100) + '%';
      const lab = i?.closest('.f')?.querySelector('span'); if (lab) lab.textContent = `${fmt(e.got)} / ${fmt(e.size)}`;
    }
  };
  es.onerror = () => { /* the browser retries by itself */ };
}
load().then(live).catch(() => { $('#empty').hidden = false; $('#empty').querySelector('b').textContent = 'ეს ფუნქცია მხოლოდ კომპიუტერზე დაყენებულ drop-შია'; });
