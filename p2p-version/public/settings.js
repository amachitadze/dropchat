const $ = (s) => document.querySelector(s);
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200); }

/* name */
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

/* sound + notifications */
const soundSw = $('#soundSw'), notifySw = $('#notifySw'), notifySub = $('#notifySub');
soundSw.checked = localStorage.getItem('sound') !== '0';
soundSw.onchange = () => localStorage.setItem('sound', soundSw.checked ? '1' : '0');
const canNotify = 'Notification' in window;
function paintNotify() {
  if (!canNotify) { notifySw.disabled = true; notifySw.checked = false; notifySub.textContent = 'ეს ბრაუზერი შეტყობინებებს არ უჭერს მხარს'; return; }
  const p = Notification.permission;
  notifySw.checked = p === 'granted' && localStorage.getItem('notify') !== '0';
  notifySub.textContent = p === 'denied' ? 'ბრაუზერში დაბლოკილია, ჩართე საიტის პარამეტრებიდან' : 'როცა drop ფონზეა და ფაილი ან ტექსტი მოვა';
}
notifySw.onchange = async () => {
  if (notifySw.checked && Notification.permission === 'default') {
    const r = await Notification.requestPermission();
    if (r !== 'granted') return paintNotify();
  }
  localStorage.setItem('notify', notifySw.checked ? '1' : '0'); paintNotify();
};
paintNotify();
if (location.hash === '#name') nameInput.select();
