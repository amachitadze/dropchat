// Voice for the walkie-talkie: 16 kHz mono, packed to 4 bits a sample (IMA ADPCM, ~8 KB a second).
// Every 40 ms frame carries its own starting state, so a skipped frame never spoils the next one.
export const RATE = 16000;
export const FRAME = 640; // samples (40 ms)

const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const SHIFT = [-1, -1, -1, -1, 2, 4, 6, 8];
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function move(s, code) {
  const step = STEP[s.i];
  let d = step >> 3;
  if (code & 4) d += step;
  if (code & 2) d += step >> 1;
  if (code & 1) d += step >> 2;
  s.p = clamp(code & 8 ? s.p - d : s.p + d, -32768, 32767);
  s.i = clamp(s.i + SHIFT[code & 7], 0, 88);
}

export const newState = () => ({ p: 0, i: 0 });

export function encode(pcm, s) { // Float32Array(FRAME) -> Uint8Array
  const out = new Uint8Array(4 + pcm.length / 2);
  new DataView(out.buffer).setInt16(0, s.p); out[2] = s.i;
  for (let n = 0; n < pcm.length; n++) {
    let diff = Math.round(clamp(pcm[n], -1, 1) * 32767) - s.p, code = 0, step = STEP[s.i];
    if (diff < 0) { code = 8; diff = -diff; }
    if (diff >= step) { code |= 4; diff -= step; }
    if (diff >= step >> 1) { code |= 2; diff -= step >> 1; }
    if (diff >= step >> 2) code |= 1;
    move(s, code);
    out[4 + (n >> 1)] |= n & 1 ? code << 4 : code;
  }
  return out;
}

export function decode(buf) { // Uint8Array -> Float32Array
  const s = { p: new DataView(buf.buffer, buf.byteOffset).getInt16(0), i: clamp(buf[2], 0, 88) };
  const pcm = new Float32Array((buf.length - 4) * 2);
  for (let n = 0; n < pcm.length; n++) { move(s, (buf[4 + (n >> 1)] >> (n & 1 ? 4 : 0)) & 15); pcm[n] = s.p / 32768; }
  return pcm;
}

// microphone samples at any rate -> 16 kHz frames (each output sample is the average of the input it covers)
export function resampler(fromRate, onFrame) {
  const ratio = fromRate / RATE;
  let frame = new Float32Array(FRAME), n = 0, sum = 0, count = 0, pos = 0;
  return (input) => {
    for (const x of input) {
      sum += x; count++; pos++;
      while (pos >= ratio) {
        frame[n++] = count ? sum / count : x;
        pos -= ratio; sum = 0; count = 0;
        if (n === FRAME) { onFrame(frame); frame = new Float32Array(FRAME); n = 0; }
      }
    }
  };
}
