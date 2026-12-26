package ge.avma.drop.radio;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;

/** The app's page view cannot show PDFs, so Android draws the pages and the page shows them as pictures. */
final class PdfView {
    private final File file;
    private FileOutputStream out;
    private ParcelFileDescriptor descriptor;
    private PdfRenderer renderer;

    PdfView(File cacheDir) {
        file = new File(cacheDir, "preview.pdf");
    }

    synchronized boolean begin() {
        close();
        try {
            out = new FileOutputStream(file);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    synchronized boolean chunk(String base64) {
        try {
            out.write(Base64.decode(base64, Base64.DEFAULT));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** the number of pages, 0 when it cannot be read (broken or password protected) */
    synchronized int open() {
        try {
            out.close();
            out = null;
            descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
            renderer = new PdfRenderer(descriptor);
            return renderer.getPageCount();
        } catch (Exception e) {
            close();
            return 0;
        }
    }

    synchronized String page(int index, int width) {
        try (PdfRenderer.Page page = renderer.openPage(index)) {
            int w = Math.max(200, Math.min(width, 1600));
            int h = Math.max(1, Math.min(4000, w * page.getHeight() / page.getWidth()));
            Bitmap bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            bitmap.eraseColor(Color.WHITE);
            page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 85, jpeg);
            bitmap.recycle();
            return Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    synchronized void close() {
        try {
            if (out != null) out.close();
            if (renderer != null) renderer.close();
            if (descriptor != null) descriptor.close();
        } catch (Exception ignored) {
        }
        out = null;
        renderer = null;
        descriptor = null;
        file.delete(); // nothing of the chat stays on the phone
    }
}
