// End-to-end encryption for secure open rooms. The server only ever sees ciphertext.
//
//  secret   : 16 random bytes made on the device that creates the room. It travels only inside the invite link after "#"
//             (browsers never send that part to a server), so the server cannot learn it.
//  room id  : "s" + 14 base32 letters of HMAC-SHA256(secret, "drop-room-v1"). The server sees this id, but it is one-way:
//             it neither reveals the secret nor can be guessed without it.
//  messages : AES-256-GCM, key = HKDF(secret, "msg"), random 96-bit IV per message, the kind ("text" / "meta") is authenticated.
//  files    : 1 MiB frames, each AES-256-GCM with a per-file key = HKDF(secret, per-file random salt, "file"); the frame number is
//             the IV, and the last frame is marked, so reordering, cutting off or swapping frames is detected.
// Anything that fails authentication is ignored by the receiver, so a stranger who finds the room id can neither read nor forge.
const te = new TextEncoder(), td = new TextDecoder();
const subtle = globalThis.crypto.subtle;
const FRAME = 1 << 20;
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';

export const bytesToB64 = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const b64ToBytes = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const newSecret = () => bytesToB64(globalThis.crypto.getRandomValues(new Uint8Array(16)));
export const validSecret = (s) => /^[A-Za-z0-9_-]{22}$/.test(String(s));
export const isSecureCode = (c) => /^s[a-z2-7]{14}$/.test(String(c));

export async function roomId(secret) {
  const k = await subtle.importKey('raw', b64ToBytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const h = new Uint8Array(await subtle.sign('HMAC', k, te.encode('drop-room-v1')));
  let out = 's', bits = 0, val = 0;
  for (const b of h) { val = (val << 8) | b; bits += 8; while (bits >= 5 && out.length < 15) { out += B32[(val >> (bits - 5)) & 31]; bits -= 5; } if (out.length >= 15) break; }
  return out;
}

export async function open(secret) {
  const hk = await subtle.importKey('raw', b64ToBytes(secret), 'HKDF', false, ['deriveKey']);
  const tk = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('drop-e2e-v1'), info: te.encode('msg') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { hk, tk };
}

export async function seal(ctx, text, kind = 'text') {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(kind) }, ctx.tk, te.encode(text)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return 'e1:' + bytesToB64(out);
}
export async function unseal(ctx, s, kind = 'text') {
  if (typeof s !== 'string' || !s.startsWith('e1:')) throw new Error('not encrypted');
  const raw = b64ToBytes(s.slice(3));
  return td.decode(await subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: te.encode(kind) }, ctx.tk, raw.subarray(12)));
}

const fileKey = (ctx, salt) => subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('file') }, ctx.hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const ivOf = (i) => { const iv = new Uint8Array(12); new DataView(iv.buffer).setUint32(8, i); return iv; };

export async function encryptFile(ctx, file, onProgress) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const key = await fileKey(ctx, salt);
  const n = Math.max(1, Math.ceil(file.size / FRAME)), parts = [salt];
  for (let i = 0; i < n; i++) {
    const plain = await file.slice(i * FRAME, (i + 1) * FRAME).arrayBuffer();
    parts.push(new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: ivOf(i), additionalData: new Uint8Array([i === n - 1 ? 1 : 0]) }, key, plain)));
    onProgress?.((i + 1) / n);
  }
  return new Blob(parts, { type: 'application/octet-stream' });
}

// resp: a fetch Response of the stored ciphertext; the plaintext frames are collected as they arrive so the whole
// ciphertext is never held next to the whole plaintext
export async function decryptFile(ctx, resp, type, onProgress, total = 0) {
  const q = []; let qlen = 0, got = 0, key = null, idx = 0;
  const out = [];
  const take = (n) => {
    const res = new Uint8Array(n); let o = 0;
    while (o < n) { const c = q[0], need = n - o; if (c.length <= need) { res.set(c, o); o += c.length; q.shift(); } else { res.set(c.subarray(0, need), o); q[0] = c.subarray(need); o += need; } }
    qlen -= n; return res;
  };
  const step = async (last) => {
    const len = last ? qlen : FRAME + 16;
    if (len < 16) throw new Error('truncated');
    const frame = take(len);
    out.push(new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: ivOf(idx), additionalData: new Uint8Array([last ? 1 : 0]) }, key, frame)));
    idx++;
  };
  const feed = async (chunk) => {
    q.push(chunk); qlen += chunk.length; got += chunk.length; onProgress?.(total ? Math.min(1, got / total) : 0);
    if (!key && qlen >= 16) key = await fileKey(ctx, take(16));
    while (key && qlen > FRAME + 16) await step(false); // more than one frame waiting: the first one cannot be the last
  };
  if (resp.body?.getReader) { const rd = resp.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; await feed(value); } }
  else await feed(new Uint8Array(await resp.arrayBuffer()));
  if (!key) throw new Error('truncated');
  await step(true);
  return new Blob(out, { type: type || 'application/octet-stream' });
}
