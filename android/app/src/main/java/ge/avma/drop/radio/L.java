package ge.avma.drop.radio;

import android.content.Context;

/** The few texts Android itself shows, in the language picked in the app (Georgian, otherwise English). */
final class L {
    static void set(Context c, String code) {
        c.getSharedPreferences("lang", Context.MODE_PRIVATE).edit().putString("code", code).apply();
    }

    static String t(Context c, String ka, String en) {
        return "ka".equals(c.getSharedPreferences("lang", Context.MODE_PRIVATE).getString("code", "ka")) ? ka : en;
    }
}
