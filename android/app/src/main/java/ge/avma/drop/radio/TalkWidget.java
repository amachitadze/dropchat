package ge.avma.drop.radio;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

/** Home-screen button for one group: tap to talk, tap again to stop; it lights up when somebody else talks. */
public class TalkWidget extends AppWidgetProvider {
    static final int IDLE = 0, WAIT = 1, TALKING = 2, LISTENING = 3;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) draw(context, manager, id, IDLE, null);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        SharedPreferences.Editor e = context.getSharedPreferences("widgets", Context.MODE_PRIVATE).edit();
        for (int id : ids) e.remove("g" + id);
        e.apply();
    }

    /** every widget of this group takes the new look */
    static void show(Context context, String code, int mode, String text) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        SharedPreferences p = context.getSharedPreferences("widgets", Context.MODE_PRIVATE);
        for (int id : manager.getAppWidgetIds(new ComponentName(context, TalkWidget.class))) {
            if (code.equals(p.getString("g" + id, null))) draw(context, manager, id, mode, text);
        }
    }

    static String groupName(Context context, String code) {
        try {
            JSONArray list = new JSONObject(context.getSharedPreferences("radio", Context.MODE_PRIVATE).getString("data", "")).getJSONArray("groups");
            for (int i = 0; i < list.length(); i++) {
                JSONObject g = list.getJSONObject(i);
                if (code.equals(g.getString("code"))) return g.optString("name", L.t(context, "ჯგუფი", "Group"));
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    static void draw(Context context, AppWidgetManager manager, int id, int mode, String text) {
        String code = context.getSharedPreferences("widgets", Context.MODE_PRIVATE).getString("g" + id, null);
        if (code == null) return;
        String name = groupName(context, code);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget);
        v.setInt(R.id.button, "setBackgroundResource", mode == TALKING ? R.drawable.w_talk : mode == LISTENING ? R.drawable.w_listen : R.drawable.w_idle);
        v.setImageViewResource(R.id.button, mode == LISTENING ? R.drawable.ic_sound : R.drawable.ic_mic);
        String label = mode == TALKING ? (text != null ? text : L.t(context, "ლაპარაკობ", "You are talking")) : mode == WAIT ? L.t(context, "უკავშირდება…", "Connecting…") : mode == LISTENING ? "🔊 " + text
                : text != null ? text : name != null ? name : L.t(context, "ჯგუფი წაშლილია", "Group deleted");
        v.setTextViewText(R.id.label, label);
        Intent talk = new Intent(context, ListenService.class).setAction(ListenService.TALK).putExtra("code", code);
        v.setOnClickPendingIntent(R.id.button, name == null
                ? PendingIntent.getActivity(context, id, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)
                : PendingIntent.getForegroundService(context, id, talk, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        manager.updateAppWidget(id, v);
    }
}
