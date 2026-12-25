package ge.avma.drop.radio;

import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/** The same group key and voice format as public/radio-app.js and public/radio-audio.js. */
final class Radio {
    static final int RATE = 16000;

    private static final int[] STEP = {7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767};
    private static final int[] SHIFT = {-1, -1, -1, -1, 2, 4, 6, 8};

    static byte[] derive(String code) throws Exception {
        PBEKeySpec spec = new PBEKeySpec(code.toCharArray(), "drop-radio-v1".getBytes("UTF-8"), 200_000, 352);
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
    }

    static String groupId(byte[] bits) {
        StringBuilder s = new StringBuilder("r");
        for (int i = 0; i < 12; i++) s.append(String.format("%02x", bits[i] & 255));
        return s.toString();
    }

    static SecretKeySpec groupKey(byte[] bits) {
        return new SecretKeySpec(bits, 12, 32, "AES");
    }

    static byte[] open(SecretKeySpec key, byte[] frame) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, frame, 0, 12));
        return c.doFinal(frame, 12, frame.length - 12);
    }

    /** a fresh IV in front of the sealed frame, as the web page sends it */
    static byte[] seal(SecretKeySpec key, byte[] packed) throws Exception {
        byte[] iv = new byte[12];
        new java.security.SecureRandom().nextBytes(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
        byte[] ct = c.doFinal(packed);
        byte[] out = java.util.Arrays.copyOf(iv, 12 + ct.length);
        System.arraycopy(ct, 0, out, 12, ct.length);
        return out;
    }

    /** state = {predictor, index}, carried from frame to frame */
    static byte[] encode(short[] pcm, int[] state) {
        byte[] out = new byte[4 + pcm.length / 2];
        int p = state[0], idx = state[1];
        out[0] = (byte) (p >> 8);
        out[1] = (byte) p;
        out[2] = (byte) idx;
        for (int n = 0; n < pcm.length; n++) {
            int step = STEP[idx], diff = pcm[n] - p, code = 0;
            if (diff < 0) { code = 8; diff = -diff; }
            if (diff >= step) { code |= 4; diff -= step; }
            if (diff >= step >> 1) { code |= 2; diff -= step >> 1; }
            if (diff >= step >> 2) code |= 1;
            int d = step >> 3;
            if ((code & 4) != 0) d += step;
            if ((code & 2) != 0) d += step >> 1;
            if ((code & 1) != 0) d += step >> 2;
            p = Math.max(-32768, Math.min(32767, (code & 8) != 0 ? p - d : p + d));
            idx = Math.max(0, Math.min(88, idx + SHIFT[code & 7]));
            out[4 + (n >> 1)] |= (byte) ((n & 1) != 0 ? code << 4 : code);
        }
        state[0] = p;
        state[1] = idx;
        return out;
    }

    static short[] decode(byte[] b) {
        int p = (short) ((b[0] & 255) << 8 | (b[1] & 255));
        int idx = Math.min(88, b[2] & 255);
        short[] pcm = new short[(b.length - 4) * 2];
        for (int n = 0; n < pcm.length; n++) {
            int code = (b[4 + (n >> 1)] >> ((n & 1) != 0 ? 4 : 0)) & 15;
            int step = STEP[idx];
            int d = step >> 3;
            if ((code & 4) != 0) d += step;
            if ((code & 2) != 0) d += step >> 1;
            if ((code & 1) != 0) d += step >> 2;
            p = Math.max(-32768, Math.min(32767, (code & 8) != 0 ? p - d : p + d));
            idx = Math.max(0, Math.min(88, idx + SHIFT[code & 7]));
            pcm[n] = (short) p;
        }
        return pcm;
    }
}
