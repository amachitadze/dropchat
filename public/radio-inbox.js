// Recordings that were not listened to directly: the newest one from each member of each group. Kept only on this
// device (the Android app's own storage, or IndexedDB in a browser), deleted once heard or after 24 hours.
const RATE = 16000;
const TTL = 24 * 3600_000;
const native = () => (window.DropApp?.inboxList ? window.DropApp : null);

const b64 = (i16) => {
  const u = new Uint8Array(i16.buffer);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s) => new Int16Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);

let db = null;
const open = () => (db ||= new Promise((ok, no) => {
  const r = indexedDB.open('drop-radio', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('inbox', { keyPath: 'key' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
}));
async function run(mode, fn) {
  const tx = (await open()).transaction('inbox', mode), req = fn(tx.objectStore('inbox'));
  return new Promise((ok, no) => { tx.oncomplete = () => ok(req?.result); tx.onerror = tx.onabort = () => no(tx.error); });
}

let items = [];
export const list = () => items;
export async function refresh() {
  try {
    if (native()) items = JSON.parse(native().inboxList());
    else {
      const all = await run('readonly', (s) => s.getAll());
      for (const x of all) if (Date.now() - x.at > TTL) await run('readwrite', (s) => s.delete(x.key));
      items = all.filter((x) => Date.now() - x.at <= TTL).map(({ pcm, ...x }) => ({ ...x, samples: pcm.length }));
    }
  } catch { items = []; }
  items.sort((a, b) => a.at - b.at);
  return items;
}
export async function save({ code, group, from, who, chunks }) {
  const n = chunks.reduce((a, x) => a + x.length, 0);
  if (!n) return;
  const pcm = new Int16Array(n);
  let at = 0;
  for (const c of chunks) for (const v of c) pcm[at++] = Math.max(-32768, Math.min(32767, Math.round(v * 32768)));
  if (native()) native().inboxSave(code, group, from, who, b64(pcm));
  else await run('readwrite', (s) => s.put({ key: code + '_' + from, code, group, who, at: Date.now(), pcm })).catch(() => {});
  await refresh();
}
export async function read(key) {
  const pcm = native() ? unb64(native().inboxRead(key)) : (await run('readonly', (s) => s.get(key)))?.pcm;
  return pcm ? Float32Array.from(pcm, (v) => v / 32768) : null;
}
/** only the recording that was heard: a newer one under the same key stays */
export async function remove(item) {
  if (native()) native().inboxDelete(item.key, String(item.at));
  else {
    const now = await run('readonly', (s) => s.get(item.key)).catch(() => null);
    if (now && now.at === item.at) await run('readwrite', (s) => s.delete(item.key));
  }
  await refresh();
}
export const seconds = (item) => item.samples / RATE;
