// Inside the Android app only: its page view cannot save files the way a browser does, so a "download" link is
// read here and handed to the app piece by piece.
(() => {
  const app = window.DropApp;
  if (!app?.saveStart) return;
  const piece = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(blob); });
  let queue = Promise.resolve();
  async function save(url, name) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const blob = await res.blob();
    const id = app.saveStart(name || 'file');
    if (!id) return;
    try {
      for (let i = 0; i < blob.size; i += 512 * 1024) if (!app.saveChunk(id, await piece(blob.slice(i, i + 512 * 1024)))) return;
      app.saveEnd(id, true);
    } catch { app.saveEnd(id, false); }
  }
  const take = (a) => { queue = queue.then(() => save(a.href, a.download)).catch(() => app.saveFailed()); };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { return this.hasAttribute('download') ? take(this) : click.call(this); };
  addEventListener('click', (e) => { const a = e.target.closest?.('a[download]'); if (a) { e.preventDefault(); take(a); } }, true);
  const css = document.createElement('style'); css.textContent = '#vOpen { display: none !important; }'; document.head.append(css); // there are no tabs to open into
})();
