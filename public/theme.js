// One light/dark choice for every page. Nothing chosen: the pages follow the phone or computer
// Kept on this device; other open pages follow at once.
(() => {
  const root = document.documentElement;
  const eco = () => { try { return root.hasAttribute('data-eco-page') && localStorage.getItem('radioEco') === '1'; } catch { return false; } };
  const system = matchMedia('(prefers-color-scheme: dark)');
  const chosen = () => {
    if (eco()) return 'dark';
    try { const t = localStorage.getItem('theme'); return t === 'light' || t === 'dark' ? t : ''; } catch { return ''; }
  };
  const current = () => chosen() || (system.matches ? 'dark' : 'light');
  const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  const sun = svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
  const moon = svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>');
  const asked = new WeakMap(); // the stylesheet's own "prefers-color-scheme" rules, as written
  const switchRules = (t) => {
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch { continue; }
      for (const r of rules) {
        if (!r.media) continue;
        const q = asked.get(r) || r.media.mediaText, m = /^\(prefers-color-scheme: (dark|light)\)$/.exec(q);
        if (!m) continue;
        asked.set(r, q);
        r.media.mediaText = !t ? q : m[1] === t ? 'all' : 'not all';
      }
    }
  };
  const apply = () => {
    const t = chosen(), now = current();
    switchRules(t); root.style.colorScheme = t; root.style.background = '';
    root.toggleAttribute('data-eco', eco());
    for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = eco() ? '#000' : now === 'light' ? '#f6f6f4' : '#0b0b0c';
    if (window === top) window.DropApp?.bars?.(now === 'light'); // the phone's status bar in the Android app
    for (const b of document.querySelectorAll('[data-theme-btn]')) b.innerHTML = now === 'light' ? moon : sun;
  };
  const wire = () => {
    for (const b of document.querySelectorAll('[data-theme-btn]')) b.onclick = () => {
      try { localStorage.setItem('theme', current() === 'light' ? 'dark' : 'light'); } catch {}
      apply();
    };
    apply();
  };
  apply();
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', wire); else wire();
  addEventListener('storage', (e) => { if (e.key === 'theme') apply(); });
  system.addEventListener?.('change', apply);
  window.dropTheme = apply; // the walkie-talkie's eco switch
})();
