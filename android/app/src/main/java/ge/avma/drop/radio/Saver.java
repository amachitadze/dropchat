package ge.avma.drop.radio;

import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Writes a file the page received into the phone's Downloads folder, piece by piece (see public/native.js). */
final class Saver {
    private static final class Job {
        String name;
        OutputStream out;
        Uri uri;
        File file;
    }

    private final Context context;
    private final Map<Integer, Job> jobs = new HashMap<>();
    private int next;

    Saver(Context context) {
        this.context = context.getApplicationContext();
    }

    synchronized int start(String name) {
        try {
            Job j = new Job();
            j.name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
            if (j.name.isEmpty()) j.name = "file";
            if (Build.VERSION.SDK_INT >= 29) {
                String ext = j.name.substring(j.name.lastIndexOf('.') + 1).toLowerCase();
                String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, j.name);
                v.put(MediaStore.Downloads.MIME_TYPE, mime == null ? "application/octet-stream" : mime);
                v.put(MediaStore.Downloads.IS_PENDING, 1);
                j.uri = context.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                j.out = context.getContentResolver().openOutputStream(j.uri);
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                dir.mkdirs();
                j.file = new File(dir, j.name);
                for (int i = 1; j.file.exists(); i++) j.file = new File(dir, i + "-" + j.name);
                j.out = new FileOutputStream(j.file);
            }
            jobs.put(++next, j);
            return next;
        } catch (Exception e) {
            say(L.t(context, "ფაილი ვერ შეინახა", "The file was not saved"));
            return 0;
        }
    }

    synchronized boolean chunk(int id, String base64) {
        Job j = jobs.get(id);
        if (j == null) return false;
        try {
            j.out.write(Base64.decode(base64, Base64.DEFAULT));
            return true;
        } catch (Exception e) {
            finish(id, false);
            return false;
        }
    }

    synchronized void finish(int id, boolean ok) {
        Job j = jobs.remove(id);
        if (j == null) return;
        try {
            j.out.close();
            if (j.uri != null && ok) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.IS_PENDING, 0);
                context.getContentResolver().update(j.uri, v, null, null);
            } else if (j.uri != null) {
                context.getContentResolver().delete(j.uri, null, null);
            } else if (!ok) {
                j.file.delete();
            }
        } catch (Exception e) {
            ok = false;
        }
        say(ok ? L.t(context, "შენახულია Downloads-ში: ", "Saved to Downloads: ") + j.name : L.t(context, "ფაილი ვერ შეინახა", "The file was not saved"));
    }

    private void say(String text) {
        new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> Toast.makeText(context, text, Toast.LENGTH_LONG).show());
    }
}
