/* Languages. Each one is a single file in lang/ that calls DropLang(code, name, strings); the server joins them
   into /lang.js, so adding a file there is all it takes. A missing key falls back to Georgian. */
(() => {
  const LS = 'drop.lang';
  const langs = (window.DROP_LANGS = []), dicts = (window.DROP_I18N = {});
  window.DropLang = (code, name, strings) => { dicts[code] = strings; langs.push({ code, name }); };
  let lang = null;
  const current = () => { if (!lang) { try { lang = localStorage.getItem(LS); } catch {} } return dicts[lang] ? lang : 'ka'; };
  window.dropLang = current;
  window.t = (key, vars) => {
    let s = dicts[current()]?.[key] ?? dicts.ka?.[key] ?? key;
    if (vars) for (const k in vars) s = s.replaceAll('{' + k + '}', () => vars[k]);
    return s;
  };
  window.applyI18n = () => {
    document.documentElement.lang = current();
    for (const [attr, set] of [['data-i18n', 'textContent'], ['data-i18n-title', 'title'], ['data-i18n-label', 'aria-label'], ['data-i18n-ph', 'placeholder']]) {
      for (const e of document.querySelectorAll('[' + attr + ']')) {
        const v = window.t(e.getAttribute(attr));
        if (set === 'textContent') e.textContent = v; else e.setAttribute(set, v);
      }
    }
    dispatchEvent(new Event('drop-lang'));
  };
  window.setLang = (c) => { if (!dicts[c]) return; lang = c; try { localStorage.setItem(LS, c); } catch {} window.applyI18n(); };
  addEventListener('storage', (e) => { if (e.key === LS && dicts[e.newValue]) { lang = e.newValue; window.applyI18n(); } }); // chosen in another window or frame
})();
