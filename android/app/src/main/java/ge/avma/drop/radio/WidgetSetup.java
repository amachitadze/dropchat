package ge.avma.drop.radio;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/** Asked when the widget is placed: which group is this button for? */
public class WidgetSetup extends Activity {
    private int id;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setResult(RESULT_CANCELED);
        id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish();
            return;
        }
        setTitle(L.t(this, "რომელი ჯგუფი?", "Which group?"));
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (16 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad, pad, pad);
        int n = 0;
        try {
            JSONArray list = new JSONObject(getSharedPreferences("radio", MODE_PRIVATE).getString("data", "")).getJSONArray("groups");
            for (int i = 0; i < list.length(); i++, n++) {
                JSONObject g = list.getJSONObject(i);
                String code = g.getString("code");
                Button b = new Button(this);
                b.setAllCaps(false);
                b.setText(g.optString("name", L.t(this, "ჯგუფი", "Group")));
                b.setOnClickListener(x -> pick(code));
                box.addView(b);
            }
        } catch (Exception ignored) {
        }
        if (n == 0) {
            TextView t = new TextView(this);
            t.setText(L.t(this, "ჯერ აპში, რაციაში, დაამატე ჯგუფი და მერე დადე ვიჯეტი.", "First add a group in the app (walkie-talkie), then place the widget."));
            box.addView(t);
            Button b = new Button(this);
            b.setText(L.t(this, "აპის გახსნა", "Open the app"));
            b.setAllCaps(false);
            b.setOnClickListener(x -> {
                startActivity(new Intent(this, MainActivity.class));
                finish();
            });
            box.addView(b);
        }
        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        setContentView(scroll);
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1);
        }
    }

    private void pick(String code) {
        getSharedPreferences("widgets", MODE_PRIVATE).edit().putString("g" + id, code).apply();
        TalkWidget.draw(this, AppWidgetManager.getInstance(this), id, TalkWidget.IDLE, null);
        setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
        finish();
    }
}
