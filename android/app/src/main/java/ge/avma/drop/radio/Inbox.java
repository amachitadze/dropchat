package ge.avma.drop.radio;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Recordings that were not listened to directly: the newest one from each member of each group, in the app's private
 * storage, deleted once heard or after 24 hours. The service and the screen share them.
 */
final class Inbox {
    private static final long TTL = 24 * 3600_000L;

    private static File dir(Context c) {
        File d = new File(c.getFilesDir(), "inbox");
        d.mkdirs();
        return d;
    }

    private static String safe(String s) {
        return s.replaceAll("[^A-Za-z0-9]", "");
    }

    private static File sound(Context c, String key) {
        return new File(dir(c), key + ".pcm");
    }

    private static File info(Context c, String key) {
        return new File(dir(c), key + ".json");
    }

    private static byte[] bytes(File f) throws Exception {
        byte[] b = new byte[(int) f.length()];
        try (DataInputStream in = new DataInputStream(new FileInputStream(f))) {
            in.readFully(b);
        }
        return b;
    }

    static synchronized void save(Context c, String code, String group, String from, String who, byte[] pcm) {
        if (pcm.length == 0) return;
        String key = safe(code) + "_" + safe(from);
        try {
            try (FileOutputStream out = new FileOutputStream(sound(c, key))) {
                out.write(pcm);
            }
            JSONObject m = new JSONObject().put("key", key).put("code", code).put("group", group).put("who", who)
                    .put("at", System.currentTimeMillis()).put("samples", pcm.length / 2);
            try (FileOutputStream out = new FileOutputStream(info(c, key))) {
                out.write(m.toString().getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {
        }
    }

    static byte[] pack(List<short[]> frames) {
        int n = 0;
        for (short[] f : frames) n += f.length;
        ByteBuffer b = ByteBuffer.allocate(n * 2).order(ByteOrder.LITTLE_ENDIAN);
        for (short[] f : frames) for (short v : f) b.putShort(v);
        return b.array();
    }

    /** oldest first; what is older than a day is thrown away here */
    static synchronized List<JSONObject> list(Context c) {
        List<JSONObject> out = new ArrayList<>();
        File[] files = dir(c).listFiles();
        if (files == null) return out;
        for (File f : files) {
            if (!f.getName().endsWith(".json")) continue;
            String key = f.getName().substring(0, f.getName().length() - 5);
            try {
                JSONObject m = new JSONObject(new String(bytes(f), StandardCharsets.UTF_8));
                if (System.currentTimeMillis() - m.getLong("at") > TTL) delete(c, key);
                else out.add(m);
            } catch (Exception e) {
                delete(c, key);
            }
        }
        out.sort((a, b) -> Long.compare(a.optLong("at"), b.optLong("at")));
        return out;
    }

    static String json(Context c) {
        return new JSONArray(list(c)).toString();
    }

    static synchronized byte[] read(Context c, String key) {
        try {
            return bytes(sound(c, safe2(key)));
        } catch (Exception e) {
            return new byte[0];
        }
    }

    private static String safe2(String key) {
        return key.replaceAll("[^A-Za-z0-9_]", "");
    }

    private static void delete(Context c, String key) {
        sound(c, key).delete();
        info(c, key).delete();
    }

    /** only the recording that was heard: a newer one under the same key stays */
    static synchronized void delete(Context c, String key, String at) {
        String k = safe2(key);
        for (JSONObject m : list(c)) if (k.equals(m.optString("key")) && at.equals(String.valueOf(m.optLong("at")))) delete(c, k);
    }

    static short[] samples(byte[] pcm) {
        short[] s = new short[pcm.length / 2];
        ByteBuffer.wrap(pcm).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(s);
        return s;
    }
}
