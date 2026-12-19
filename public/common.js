// Shared by the chat page and the settings page: local database, folder saving.

export const fmtSize = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';

/* ---------- IndexedDB: "items" = kept copies, "meta" = small settings (folder handle) ---------- */
export const dbp = new Promise((res, rej) => {
  const r = indexedDB.open('drop', 2);
  r.onupgradeneeded = () => {
    const db = r.result;
    if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
  };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});

export async function idb(mode, fn, store = 'items') {
  const db = await dbp;
  return new Promise((res, rej) => {
    const tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
    tx.oncomplete = () => res(req?.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  });
}
export const meta = {
  get: (k) => idb('readonly', (s) => s.get(k), 'meta').catch(() => undefined),
  set: (k, v) => idb('readwrite', (s) => s.put(v, k), 'meta'),
  del: (k) => idb('readwrite', (s) => s.delete(k), 'meta').catch(() => {}),
};

/* ---------- save-to-folder (File System Access API: Chrome / Edge on desktop) ---------- */
export const canPickFolder = typeof window.showDirectoryPicker === 'function';
export const getDir = () => meta.get('dir');
export async function pickDir() {
  const h = await window.showDirectoryPicker({ id: 'drop', mode: 'readwrite' });
  await meta.set('dir', h);
  return h;
}
export const forgetDir = () => meta.del('dir');

// 'granted' | 'prompt' | 'denied'
export async function dirPermission(h, ask = false) {
  const o = { mode: 'readwrite' };
  try {
    if ((await h.queryPermission(o)) === 'granted') return 'granted';
    if (ask) return await h.requestPermission(o); // needs a user gesture
    return 'prompt';
  } catch { return 'denied'; }
}

async function freeName(h, name) {
  const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 0; n < 500; n++) {
    const cand = n ? `${base} (${n})${ext}` : name;
    try { await h.getFileHandle(cand); } catch (e) { if (e.name === 'NotFoundError') return cand; throw e; }
  }
  return `${base}-${Date.now()}${ext}`;
}
const safeName = (n) => (n || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 180) || 'file';

export async function saveToDir(h, it, blob) {
  const name = await freeName(h, safeName(it.name));
  const fh = await h.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  try {
    if (blob) { await w.write(blob); await w.close(); } // end-to-end encrypted file: already decrypted in the browser
    else {
    const r = await fetch(`/f/${it.id}`);
    if (!r.ok) throw new Error('gone');
    await r.body.pipeTo(w); // closes the writer when done
    }
  } catch (e) { try { await w.abort(); } catch {} throw e; }
  return name;
}

export async function listDir(h) {
  const out = [];
  for await (const [name, e] of h.entries()) if (e.kind === 'file') { const f = await e.getFile(); out.push({ name, size: f.size, at: f.lastModified, file: f }); }
  return out.sort((a, b) => b.at - a.at);
}
