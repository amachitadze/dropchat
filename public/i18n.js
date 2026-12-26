/* Languages. Each one is a single file in lang/ that calls DropLang(code, name, strings); the server joins them
   into /lang.js, so adding a file there is all it takes. A missing key falls back to Georgian. */
(() => {
  const LS = 'drop.lang';
  const langs = (window.DROP_LANGS = []), dicts = (window.DROP_I18N = {});
  const phrases = {};
  window.DropLang = (code, name, strings, texts) => { if (!dicts[code]) langs.push({ code, name }); dicts[code] = strings; phrases[code] = texts || {}; };
  let lang = null;
  const current = () => { if (!lang) { try { lang = localStorage.getItem(LS); } catch {} } return dicts[lang] ? lang : 'ka'; };
  window.dropLang = current;
  window.t = (key, vars) => {
    let s = dicts[current()]?.[key] ?? dicts.ka?.[key] ?? key;
    if (vars) for (const k in vars) s = s.replaceAll('{' + k + '}', () => vars[k]);
    return s;
  };
  const tellApp = () => window.DropApp?.lang?.(current()); // Android's own notifications follow
  addEventListener('load', tellApp);
  window.applyI18n = () => {
    tellApp();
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

  /* Pages written in Georgian (chats, settings, info windows): a language file's second list maps each Georgian
     text to its translation, {x} standing for a changing part. What people typed themselves is left alone. */
  const KA = /[\u10d0-\u10ff]/, OWN = '.txt, .txt *, .who, .nm b, .nm a, .m, .tile b, .rn, #vName, [data-no-tr]';
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  let exact, patterns;
  const tr = (text, deep = 0) => {
    if (!exact || typeof text !== 'string' || !KA.test(text) || deep > 2) return text;
    const s = text.replace(/\s+/g, ' ').trim();
    let out = exact[s];
    if (out === undefined) for (const [re, to] of patterns) {
      const m = re.exec(s);
      if (m) { let i = 0; out = to.replace(/\{x\}/g, () => tr(m[++i], deep + 1)); break; }
    }
    return out === undefined ? text : text.match(/^\s*/)[0] + out + text.match(/\s*$/)[0];
  };
  window.tr = tr;
  const node = (n) => {
    if (n.nodeType === 3) {
      if (!KA.test(n.data) || n.parentElement?.closest('script, style') || n.parentElement?.matches(OWN)) return;
      const v = tr(n.data); if (v !== n.data) n.data = v;
    } else if (n.nodeType === 1) {
      for (const a of ATTRS) { const v = n.getAttribute(a); if (v && KA.test(v) && !n.matches('.tile')) { const w = tr(v); if (w !== v) n.setAttribute(a, w); } }
      for (const c of n.childNodes) node(c);
    }
  };
  const start = () => {
    const list = phrases[current()];
    if (!list || !Object.keys(list).length) return;
    exact = {}; patterns = [];
    for (const [k, v] of Object.entries(list)) {
      if (!k.includes('{x}')) exact[k] = v;
      else patterns.push([new RegExp('^' + k.split('{x}').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)') + '$'), v, k.replaceAll('{x}', '').length]);
    }
    patterns.sort((a, b) => b[2] - a[2]); // the most specific first
    for (const name of ['confirm', 'alert']) { const f = window[name].bind(window); window[name] = (m) => f(tr(m)); }
    if (window.Notification) window.Notification = new Proxy(window.Notification, { construct: (N, [title, o]) => new N(tr(title), o && { ...o, body: tr(o.body) }) });
    document.documentElement.lang = current();
    document.title = tr(document.title);
    node(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(node);
        else if (m.type === 'characterData') node(m.target);
        else { const v = m.target.getAttribute(m.attributeName), w = v && tr(v); if (w && w !== v) m.target.setAttribute(m.attributeName, w); }
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start); else start();
})();
