// one sealed voice frame made exactly as the web page makes it; RadioCheck.java must open and decode it the same way
import { encode, decode, newState, FRAME } from '../../public/radio-audio.js';
const hex = (u) => Buffer.from(u).toString('hex');
const code = 'abcdefghjkmn';
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('drop-radio-v1'), iterations: 200_000 }, base, 352));
const key = await crypto.subtle.importKey('raw', bits.subarray(12), 'AES-GCM', false, ['encrypt']);
const state = newState();
const tone = () => Float32Array.from({ length: FRAME }, (_, n) => 0.6 * Math.sin(n / 5));
encode(tone(), state); // the second frame starts from a non-zero state
const packed = encode(tone(), state);
const iv = crypto.getRandomValues(new Uint8Array(12));
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, packed));
const pcm = [...decode(packed)].map((x) => Math.round(x * 32768));
// and one frame the other way: the app's encoder must produce these very bytes
const mine = Int16Array.from({ length: FRAME }, (_, n) => Math.round(20000 * Math.sin(n / 7)));
const sent = encode(Float32Array.from(mine, (x) => x / 32767), newState());
console.log([code, 'r' + hex(bits.subarray(0, 12)), hex(iv) + hex(ct), pcm.join(','), mine.join(','), hex(sent)].join('\n'));
