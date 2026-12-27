/* The settings button next to the theme button. Each device sees only what concerns it: the Android app, the
   computer program (or browser), or a phone browser. More functions can be added here as further sections. */
(() => {
  const theme = document.querySelector('.brand [data-theme-btn]'); // the start pages get the button; other pages only the nudge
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
.prefs ul { list-style: none; margin: 0; padding: 0; font-size: 14px } .prefs ul li { display: flex; align-items: center; gap: 10px; min-height: 40px }
.prefs ul li span { flex: 1 } .prefs ul li b { width: 18px; text-align: center; color: #2fb344 } .prefs ul li.off b { color: var(--danger, #e5484d) }
.prefs ul button { padding: 6px 12px }
.nudge { position: fixed; z-index: 60; left: 12px; right: 12px; top: calc(12px + env(safe-area-inset-top)); max-width: 480px; margin: 0 auto; padding: 12px 14px; border-radius: 16px; border: 1px solid var(--line); background: var(--surface); color: var(--text); box-shadow: 0 8px 28px rgba(0,0,0,.3); font-size: 14px; line-height: 1.4 }
.nudge div { display: flex; gap: 8px; margin-top: 8px; justify-content: flex-end }
.nudge button { font: inherit; font-size: 13px; padding: 7px 14px; border-radius: 99px; border: 1px solid var(--line); background: transparent; color: var(--text); cursor: pointer }
.prefs .close { width: 100%; margin-top: 20px }`;
  document.head.append(style);

  if (theme) {
    const btn = el('button', 'themebtn');
    btn.type = 'button';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.700 1.700 0 0 0 .3 1.900l.1.1a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.900-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.900.3l-.1.1a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.900 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.900l-.1-.1a2 2 0 1 1 2.800-2.800l.1.1a1.700 1.700 0 0 0 1.900.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.900-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.1a1.700 1.700 0 0 0-.3 1.900V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/></svg>';
    theme.after(btn);
    const name = () => { btn.title = t('p.btn'); btn.setAttribute('aria-label', t('p.btn')); };
    addEventListener('drop-lang', name); name();
    btn.onclick = () => window.DropPrefs();
  }

  const dlg = el('dialog', 'prefs');
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);

  const steps = (keys) => { const ol = el('ol'); for (const k of keys) ol.append(el('li', '', t(k))); return ol; };
  const actions = (list) => { const d = el('div', 'acts'); for (const [key, run] of list) { const b = el('button', '', t(key)); b.type = 'button'; b.onclick = run; d.append(b); } return d; };

  const status = () => { try { return app?.status ? JSON.parse(app.status()) : null; } catch { return null; } };
  const vendor = (v) => /xiaomi|redmi|poco/.test(v) ? 'xiaomi' : /huawei|honor/.test(v) ? 'huawei' : /samsung/.test(v) ? 'samsung' : /oppo|realme|vivo|oneplus/.test(v) ? 'oppo' : 'other';
  let seen = '', timer = 0, answer = ''; // what the window was last drawn with; the reply to "did it arrive?"

  const checks = (st) => {
    const ul = el('ul');
    for (const [key, ok, what] of [['p.a.n1', st.notify, 'notify'], ['p.a.ch', st.notify && st.channel, 'notify'], ['p.a.bat', st.battery, 'battery'], ['p.a.ring', st.ring, null]]) {
      const li = el('li', ok ? '' : 'off'); li.append(el('b', '', ok ? '✓' : '!'), el('span', '', t(key)));
      if (!ok && what) { const b = el('button', '', t('p.fix')); b.type = 'button'; b.onclick = () => app.settings(what); li.append(b); }
      ul.append(li);
    }
    return ul;
  };
  const test = () => {
    const box = el('div');
    const send = () => {
      if (app?.testNote) app.testNote();
      else navigator.serviceWorker?.getRegistration().then((reg) => (reg ? reg.showNotification('drop', { body: t('p.test') }) : new Notification('drop', { body: t('p.test') }))).catch(() => {});
      answer = 'ask'; show();
    };
    box.append(actions([['p.test', send]]));
    if (answer === 'ask') box.append(el('p', '', t('p.test.ask')), actions([['p.yes', () => { answer = 'ok'; show(); }], ['p.no', () => { answer = 'fail'; show(); }]]));
    else if (answer) box.append(el('p', '', t(answer === 'ok' ? 'p.test.ok' : 'p.test.fail')));
    return box;
  };

  async function show() {
    dlg.replaceChildren(el('h2', '', t('p.btn')), el('h3', '', t('p.notify')));
    if (kind === 'app') {
      const st = status();
      seen = JSON.stringify(st);
      if (st) {
        dlg.append(checks(st), el('p', '', t('p.a.manual')), steps(['p.v.' + vendor(st.vendor || '')]), actions([['p.a.openA', () => app.settings('app')]]), test());
      } else dlg.append(el('p', '', t('p.a.old')));
    } else if (kind === 'computer') {
      dlg.append(steps(['p.c.n1', 'p.c.n2', 'p.c.n3']));
      const state = window.Notification?.permission;
      if (state === 'default') dlg.append(actions([['p.allow', async () => { await Notification.requestPermission(); show(); }]]));
      else if (state) dlg.append(el('p', '', t(state === 'granted' ? 'p.allowed' : 'p.denied')));
      if (state === 'granted') dlg.append(test());
    } else dlg.append(steps(['p.w.n1', 'p.w.n2']));

    dlg.append(el('h3', '', t('p.update')), el('p', '', t(kind === 'app' ? 'p.a.u' : kind === 'computer' && window.appVersion ? 'p.c.u' : 'p.w.u')));
    const v = kind === 'app' ? app?.version?.() : window.appVersion;
    if (v) dlg.append(el('p', 'muted', t('p.version', { v })));
    if (kind === 'app' && app?.checkNow) dlg.append(actions([['p.a.check', () => app.checkNow()]]));

    const close = el('button', 'close', t('p.close')); close.type = 'button'; close.onclick = () => dlg.close(); dlg.append(close);
    if (!dlg.open) dlg.showModal();
  }
  dlg.addEventListener('close', () => { clearInterval(timer); answer = ''; });
  window.DropPrefs = () => {
    show();
    // back from the phone's settings the ticks follow by themselves
    clearInterval(timer);
    timer = setInterval(() => { if (kind === 'app' ? JSON.stringify(status()) !== seen : false) show(); }, 1500);
  };

  /** offered when it matters (the walkie-talkie has a group) and only if something is really off; "later" rests a week */
  let nudged = false;
  window.DropNudge = () => {
    if (nudged || Date.now() - (+localStorage.getItem('drop.nudge') || 0) < 7 * 86400_000) return;
    const st = status();
    const off = kind === 'app' ? st && !(st.notify && st.channel && st.battery) : kind === 'computer' && window.Notification?.permission === 'default';
    if (!off) return;
    nudged = true;
    const box = el('div', 'nudge', t('p.nudge')), row = el('div');
    for (const [key, run] of [['p.later', () => localStorage.setItem('drop.nudge', Date.now())], ['p.nudge.go', () => window.DropPrefs()]]) {
      const b = el('button', '', t(key)); b.type = 'button'; b.onclick = () => { box.remove(); run(); }; row.append(b);
    }
    box.append(row); document.body.append(box);
  };
})();
