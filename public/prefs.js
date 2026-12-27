/* The settings button next to the theme button. Each device sees only what concerns it: the Android app, the
   computer program (or browser), or a phone browser. More functions can be added here as further sections. */
(() => {
  const theme = document.querySelector('[data-theme-btn]');
  if (!theme) return;
  const app = window.DropApp, phone = /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);
  const kind = app || /[?&]app=1/.test(location.search) ? 'app' : phone ? 'web' : 'computer';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  const style = el('style');
  style.textContent = `.themebtn + .themebtn { margin-left: 8px }
dialog.prefs { margin: auto; max-height: calc(100vh - 32px); width: min(480px, calc(100vw - 32px)); border: 1px solid var(--line); border-radius: 20px; padding: 20px; background: var(--surface); color: var(--text); font: inherit; letter-spacing: normal; }
dialog.prefs::backdrop { background: rgba(0,0,0,.45) }
.prefs h2 { font-size: 18px; margin: 0 0 12px } .prefs h3 { font-size: 15px; margin: 18px 0 8px }
.prefs ol { margin: 0; padding-left: 20px; font-size: 14px; line-height: 1.5 } .prefs li { margin-bottom: 6px } .prefs p { font-size: 14px; line-height: 1.5; margin: 0 }
.prefs .acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px }
.prefs button { font: inherit; font-size: 14px; padding: 10px 16px; border-radius: 999px; border: 1px solid var(--line); background: transparent; color: var(--text); cursor: pointer }
.prefs .close { width: 100%; margin-top: 20px }`;
  document.head.append(style);

  const btn = el('button', 'themebtn');
  btn.type = 'button';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.700 1.700 0 0 0 .3 1.900l.1.1a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.900-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.900.3l-.1.1a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.900 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.900l-.1-.1a2 2 0 1 1 2.800-2.800l.1.1a1.700 1.700 0 0 0 1.900.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.900-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.1a1.700 1.700 0 0 0-.3 1.900V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/></svg>';
  theme.after(btn);
  const name = () => { btn.title = t('p.btn'); btn.setAttribute('aria-label', t('p.btn')); };
  addEventListener('drop-lang', name); name();

  const dlg = el('dialog', 'prefs');
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);

  const steps = (keys) => { const ol = el('ol'); for (const k of keys) ol.append(el('li', '', t(k))); return ol; };
  const actions = (list) => { const d = el('div', 'acts'); for (const [key, run] of list) { const b = el('button', '', t(key)); b.type = 'button'; b.onclick = run; d.append(b); } return d; };

  async function show() {
    dlg.replaceChildren(el('h2', '', t('p.btn')), el('h3', '', t('p.notify')));
    if (kind === 'app') {
      dlg.append(steps(['p.a.n1', 'p.a.n2', 'p.a.n3', 'p.a.n4']));
      dlg.append(app?.settings ? actions([['p.a.openN', () => app.settings('notify')], ['p.a.openB', () => app.settings('battery')], ['p.a.openA', () => app.settings('app')]]) : el('p', '', t('p.a.old')));
    } else if (kind === 'computer') {
      dlg.append(steps(['p.c.n1', 'p.c.n2', 'p.c.n3']));
      const state = window.Notification?.permission;
      if (state === 'default') dlg.append(actions([['p.allow', async () => { await Notification.requestPermission(); show(); }]]));
      else if (state) dlg.append(el('p', '', t(state === 'granted' ? 'p.allowed' : 'p.denied')));
    } else dlg.append(steps(['p.w.n1', 'p.w.n2']));

    dlg.append(el('h3', '', t('p.update')), el('p', '', t(kind === 'app' ? 'p.a.u' : kind === 'computer' && window.appVersion ? 'p.c.u' : 'p.w.u')));
    const v = kind === 'app' ? app?.version?.() : window.appVersion;
    if (v) dlg.append(el('p', 'muted', t('p.version', { v })));
    if (kind === 'app' && app?.checkNow) dlg.append(actions([['p.a.check', () => app.checkNow()]]));

    const close = el('button', 'close', t('p.close')); close.type = 'button'; close.onclick = () => dlg.close(); dlg.append(close);
    if (!dlg.open) dlg.showModal();
  }
  btn.onclick = show;
})();
