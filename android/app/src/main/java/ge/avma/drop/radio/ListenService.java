package ge.avma.drop.radio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import javax.crypto.spec.SecretKeySpec;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/** Listens to every saved group while the screen is off or another app is in front. Only listens: talking is done in the app. */
public class ListenService extends Service {
    static final String STANDBY = "standby"; // the app is on screen and listens itself
    static final String LISTEN = "listen";
    static final String OFF = "off";
    private static final String URL = "https://" + MainActivity.HOST + "/radio-ws";
    private static final int MAX_GROUPS = 8;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Group> groups = new ArrayList<>();
    private OkHttpClient http;
    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;
    private Player player;
    private Group audible; // one voice at a time
    private boolean listening;
    private String status = "";

    private class Group {
        String code, name, id;
        SecretKeySpec key;
        JSONObject data;
        WebSocket ws;
        boolean closed;
        boolean online;
        int tries;
        final Map<String, String> names = new HashMap<>();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        http = new OkHttpClient.Builder().pingInterval(20, TimeUnit.SECONDS).build();
        wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "drop:radio");
        wifi = ((WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE)).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "drop:radio");
        player = new Player();
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("on", "რაცია ჩართულია", NotificationManager.IMPORTANCE_LOW));
        NotificationChannel talk = new NotificationChannel("talk", "ხმოვანი შეტყობინება", NotificationManager.IMPORTANCE_HIGH);
        talk.setSound(null, null);
        nm.createNotificationChannel(talk);
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? LISTEN : intent.getAction();
        show(LISTEN.equals(action));
        if (OFF.equals(action)) {
            stopListening();
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (LISTEN.equals(action)) startListening();
        else stopListening();
        return START_STICKY;
    }

    private Notification.Builder base(String channel) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, channel).setSmallIcon(R.drawable.ic_stat).setContentIntent(open);
    }

    private void show(boolean background) {
        PendingIntent off = PendingIntent.getService(this, 1, new Intent(this, ListenService.class).setAction(OFF), PendingIntent.FLAG_IMMUTABLE);
        Notification n = base("on").setContentTitle("რაცია ჩართულია").setContentText(background ? "ფონში ვუსმენ ჯგუფებს" + status : "აპი გახსნილია")
                .setOngoing(true).addAction(new Notification.Action.Builder(null, "გამორთვა", off).build()).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(1, n);
    }

    private void startListening() {
        if (listening) return;
        listening = true;
        if (!wake.isHeld()) wake.acquire();
        if (!wifi.isHeld()) wifi.acquire();
        String data = getSharedPreferences("radio", MODE_PRIVATE).getString("data", "");
        new Thread(() -> {
            try {
                JSONObject all = new JSONObject(data);
                JSONArray list = all.getJSONArray("groups");
                for (int i = 0; i < list.length() && i < MAX_GROUPS; i++) {
                    Group g = new Group();
                    g.data = list.getJSONObject(i);
                    g.code = g.data.getString("code");
                    g.name = g.data.optString("name", "ჯგუფი");
                    byte[] bits = Radio.derive(g.code); // slow on purpose, so off the main thread
                    g.id = Radio.groupId(bits);
                    g.key = Radio.groupKey(bits);
                    main.post(() -> {
                        if (!listening) return;
                        groups.add(g);
                        connect(g, all.optString("did"), all.optString("name", "ტელეფონი"));
                    });
                }
            } catch (Exception ignored) {
            }
        }).start();
    }

    private void stopListening() {
        listening = false;
        for (Group g : groups) {
            g.closed = true;
            if (g.ws != null) g.ws.close(1000, null);
        }
        groups.clear();
        status = "";
        quiet(audible);
        if (wake.isHeld()) wake.release();
        if (wifi.isHeld()) wifi.release();
    }

    private void connect(Group g, String did, String myName) {
        if (g.closed || !listening) return;
        g.ws = http.newWebSocket(new Request.Builder().url(URL).build(), new WebSocketListener() {
            @Override
            public void onOpen(WebSocket ws, Response response) {
                try {
                    JSONObject join = new JSONObject().put("t", "join").put("group", g.id).put("did", did).put("name", myName);
                    String owner = g.data.optString("ownerKey", "");
                    if (!owner.isEmpty()) join.put("ownerKey", owner).put("create", true);
                    if (g.data.has("state")) join.put("state", g.data.getJSONObject("state"));
                    ws.send(join.toString());
                } catch (Exception ignored) {
                }
            }

            @Override
            public void onMessage(WebSocket ws, String text) {
                main.post(() -> {
                    if (g.ws != ws || g.closed) return;
                    g.tries = 0;
                    try {
                        JSONObject m = new JSONObject(text);
                        switch (m.optString("t")) {
                            case "state":
                                g.online = true;
                                status = ": " + connected();
                                show(true);
                                JSONArray peers = m.getJSONArray("peers");
                                g.names.clear();
                                for (int i = 0; i < peers.length(); i++) g.names.put(peers.getJSONObject(i).getString("id"), peers.getJSONObject(i).getString("name"));
                                break;
                            case "talking":
                                talking(g, m.optString("id"));
                                break;
                            case "free":
                                quiet(g);
                                break;
                            case "gone":
                                g.closed = true; // removed, deleted, or opened elsewhere: do not come back by ourselves
                                quiet(g);
                                break;
                            default:
                        }
                    } catch (Exception ignored) {
                    }
                });
            }

            @Override
            public void onMessage(WebSocket ws, ByteString bytes) {
                byte[] frame = bytes.toByteArray();
                main.post(() -> {
                    if (g.ws != ws || audible != g) return;
                    try {
                        player.write(Radio.decode(Radio.open(g.key, frame)));
                    } catch (Exception ignored) { // not sealed with this group's key
                    }
                });
            }

            @Override
            public void onFailure(WebSocket ws, Throwable t, Response response) {
                retry(ws);
            }

            @Override
            public void onClosed(WebSocket ws, int code, String reason) {
                retry(ws);
            }

            private void retry(WebSocket ws) {
                main.post(() -> {
                    if (g.ws != ws || g.closed) return;
                    quiet(g);
                    g.online = false;
                    g.names.clear();
                    long wait = Math.min(30_000, 2000L << Math.min(g.tries++, 4));
                    main.postDelayed(() -> { if (g.ws == ws) connect(g, did, myName); }, wait);
                });
            }
        });
    }

    private int connected() {
        int n = 0;
        for (Group x : groups) if (!x.names.isEmpty() || x.online) n++;
        return n;
    }

    private void talking(Group g, String id) {
        if (audible != null) return;
        audible = g;
        String who = g.names.containsKey(id) ? g.names.get(id) : "";
        getSystemService(NotificationManager.class).notify(2, base("talk").setContentTitle("ჯგუფი „" + g.name + "“: ხმოვანი შეტყობინება")
                .setContentText("ლაპარაკობს " + who).setAutoCancel(true).build());
    }

    private void quiet(Group g) {
        if (g == null || audible != g) return;
        audible = null;
        player.end();
    }

    @Override
    public void onDestroy() {
        stopListening();
        player.close();
        super.onDestroy();
    }
}
