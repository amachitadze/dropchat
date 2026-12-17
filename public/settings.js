import { fmtSize, idb, meta, canPickFolder, getDir, pickDir, forgetDir, dirPermission, listDir } from '/common.js';

const $ = (s) => document.querySelector(s);
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
}
const pref = (k, d) => (localStorage.getItem(k) ?? d) === '1';
const put = (k, on) => localStorage.setItem(k, on ? '1' : '0');

/* ---------- name ---------- */
const nameInput = $('#nameInput');
function defaultName() {
  const u = navigator.userAgent;
  const os = /iPhone|iPad/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '';
  const br = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser';
  return [os, br].filter(Boolean).join(' · ');
}
nameInput.value = localStorage.getItem('name') || defaultName();
const saveName = () => {
  const v = nameInput.value.trim().slice(0, 40);
  if (v && v !== defaultName()) localStorage.setItem('name', v); else localStorage.removeItem('name');
  if (!v) nameInput.value = defaultName();
};
nameInput.addEventListener('change', saveName);
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveName(); nameInput.blur(); toast('შენახულია'); } });
addEventListener('pagehide', saveName);

/* ---------- sound + notifications ---------- */
const soundSw = $('#soundSw'), notifySw = $('#notifySw'), notifySub = $('#notifySub');
soundSw.checked = pref('sound', '1');
soundSw.onchange = () => {
  put('sound', soundSw.checked);
  if (!soundSw.checked) return;
  try { // short preview chime
    const ac = new (window.AudioContext || window.webkitAudioContext)(), t = ac.currentTime;
    [880, 1318.5].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), at = t + i * 0.12;
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.12, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
      o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.45);
    });
  } catch {}
};
const canNotify = 'Notification' in window;
function paintNotify() {
  if (!canNotify) { notifySw.checked = false; notifySw.disabled = true; notifySub.textContent = 'სჭირდება HTTPS ან localhost მისამართი'; return; }
  notifySw.disabled = Notification.permission === 'denied';
  notifySw.checked = Notification.permission === 'granted' && pref('notify', '1');
  notifySub.textContent = Notification.permission === 'denied' ? 'დაბლოკილია ბრაუზერის პარამეტრებში'
    : Notification.permission === 'default' ? 'ჩართვისას ბრაუზერი ნებართვას მოგთხოვს' : 'როცა drop-ის ფანჯარა ფონზეა';
}
notifySw.onchange = async () => {
  let on = notifySw.checked;
  if (on && Notification.permission === 'default') on = (await Notification.requestPermission()) === 'granted';
  put('notify', on); paintNotify();
};
paintNotify();

/* ---------- keep in this browser ---------- */
const keepSw = $('#keepSw'), usage = $('#usage');
async function paintUsage() {
  try {
    const n = await idb('readonly', (s) => s.count());
    const { usage: u } = await navigator.storage.estimate();
    usage.textContent = `${n} ჩანაწერი · ${fmtSize(u || 0)}`;
  } catch { usage.textContent = ''; }
}
const clearItems = () => idb('readwrite', (s) => s.clear()).catch(() => {});
keepSw.checked = pref('keep', '0');
keepSw.onchange = async () => {
  put('keep', keepSw.checked);
  if (keepSw.checked) { navigator.storage?.persist?.(); toast('შენახვა ჩართულია'); }
  else { await clearItems(); toast('ლოკალური ასლები გასუფთავდა'); }
  paintUsage();
};
const askSw = $('#askSw'); askSw.checked = pref('askClear', '1'); askSw.onchange = () => put('askClear', askSw.checked);
$('#clearBtn').onclick = async () => { await clearItems(); toast('გასუფთავდა'); paintUsage(); };
paintUsage();

/* ---------- auto-download + folder ---------- */
const autoSw = $('#autoSw'), autoSub = $('#autoSub'), dirSub = $('#dirSub'), dirPick = $('#dirPick'), dirOff = $('#dirOff'), dirFiles = $('#dirFiles'), dirList = $('#dirList');
let dir = null;
autoSw.checked = pref('auto', '0');

async function paintDir() {
  dir = (await getDir()) || null;
  autoSub.textContent = dir ? 'სხვა მოწყობილობიდან მოსული ფაილი თვითონ ჩაიწერება არჩეულ საქაღალდეში'
    : 'სხვა მოწყობილობიდან მოსული ფაილი თვითონ ჩამოიტვირთება ბრაუზერის „ჩამოტვირთვებში“';
  dirPick.hidden = !canPickFolder; dirPick.textContent = dir ? 'შეცვლა' : 'არჩევა';
  dirOff.hidden = !dir;
  if (!canPickFolder) dirSub.textContent = 'ამ ბრაუზერში საქაღალდის არჩევა არ შეიძლება (Chrome ან Edge კომპიუტერზე). ფაილები ჩამოტვირთვებში ჩავარდება';
  else dirSub.textContent = dir ? dir.name : 'არ არის არჩეული · ფაილები ჩამოტვირთვებში ჩავარდება';
  await paintFiles();
}
async function paintFiles() {
  dirFiles.hidden = !dir; dirList.replaceChildren();
  if (!dir) return;
  const p = await dirPermission(dir);
  if (p !== 'granted') {
    const b = document.createElement('button'); b.className = 'pill'; b.type = 'button'; b.textContent = 'შიგთავსის ჩვენება';
    b.onclick = async () => { if (await dirPermission(dir, true) === 'granted') paintFiles(); else toast('წვდომა არ დადასტურდა'); };
    dirList.append(b); return;
  }
  try {
    const files = await listDir(dir);
    if (!files.length) { const e = document.createElement('div'); e.className = 's-sub'; e.textContent = 'საქაღალდე ცარიელია'; dirList.append(e); return; }
    for (const f of files.slice(0, 200)) {
      const a = document.createElement('a'); a.className = 'dir-item'; a.target = '_blank'; a.rel = 'noopener';
      a.href = URL.createObjectURL(f.file); a.title = f.name;
      const n = document.createElement('b'); n.textContent = f.name;
      const m = document.createElement('span'); m.textContent = `${fmtSize(f.size)} · ${new Date(f.at).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
      a.append(n, m); dirList.append(a);
    }
  } catch { dirList.textContent = 'საქაღალდე ვერ წაიკითხა'; }
}
autoSw.onchange = () => {
  put('auto', autoSw.checked);
  if (autoSw.checked) localStorage.setItem('autoSince', Date.now()); // only files arriving from now on
  toast(autoSw.checked ? 'ავტომატური გადმოწერა ჩართულია' : 'გამორთულია');
};
dirPick.onclick = async () => {
  try { await pickDir(); await paintDir(); toast('საქაღალდე შეირჩა'); }
  catch (e) { if (e.name !== 'AbortError') toast('საქაღალდე ვერ შეირჩა'); }
};
dirOff.onclick = async () => { await forgetDir(); await paintDir(); toast('საქაღალდე მოიხსნა'); };
paintDir();

/* ---------- install ---------- */
let deferred = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const isLocalHost = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\]|.*\.local$)/.test(location.hostname);
function paintInstall() {
  const b = $('#instBtn'), sub = $('#instSub');
  b.hidden = true;
  if (isLocalHost) { const g = b.closest('.s-group'); g.hidden = true; if (g.previousElementSibling?.matches('.sec')) g.previousElementSibling.hidden = true; return; }
  if (standalone) sub.textContent = 'უკვე დაყენებულია ამ მოწყობილობაზე';
  else if (deferred) { b.hidden = false; sub.textContent = 'გაიხსნება ცალკე ფანჯრად, ბრაუზერის გარეშე'; }
  else if (isIOS) sub.textContent = 'Safari: გაზიარება → „საწყის ეკრანზე დამატება“';
  else if (!isSecureContext) sub.textContent = 'სჭირდება HTTPS ან localhost მისამართი';
  else sub.textContent = 'ბრაუზერი ახლა ინსტალაციას არ გვთავაზობს';
}
if (!isLocalHost) addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; paintInstall(); });
addEventListener('appinstalled', () => { deferred = null; paintInstall(); toast('დაყენდა'); });
$('#instBtn').onclick = async () => { if (!deferred) return; const p = deferred; deferred = null; p.prompt(); await p.userChoice; paintInstall(); };
paintInstall();

/* ---------- wipe everything this browser holds ---------- */
$('#wipeBtn').onclick = async () => {
  if (!confirm('წაიშალოს drop-ის ყველა მონაცემი ამ ბრაუზერში?')) return;
  await clearItems(); await meta.del('dir');
  localStorage.clear(); sessionStorage.clear();
  try { (await caches.keys()).forEach((k) => caches.delete(k)); } catch {}
  (window.top || window).location.href = '/chat';
};

/* ---------- misc ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
if (location.hash === '#name') nameInput.select();
else if (location.hash === '#folder') $('#folder').scrollIntoView();
