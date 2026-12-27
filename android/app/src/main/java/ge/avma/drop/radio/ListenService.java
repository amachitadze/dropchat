package ge.avma.drop.radio;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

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

/** Listens to every saved group while the screen is off or another app is in front, and talks from the home-screen widget. */
public class ListenService extends Service {
    static final String STANDBY = "standby"; // the app is on screen and listens itself
    static final String LISTEN = "listen";
    static final String OFF = "off";
    static final String TALK = "talk"; // the widget button: one tap starts, the next one ends
    private static final String URL = "https://" + MainActivity.HOST + "/radio-ws";
    private static final int MAX_GROUPS = 8;
    private static final String PLAY = "play"; // notification button: the message that was kept
    private static final String MUTE = "mute"; // notification button: quiet mode on and off
    private static final String CHECK = "check"; // alarm: are the connections still alive?
    private static final long TALK_GAP = 60_000; // within this long after a heard message no signal comes first
    private static final long SILENCE = 150_000; // the server gives a sign of life every minute

    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Group> groups = new ArrayList<>();
    private OkHttpClient http;
    private PowerManager.WakeLock wake;
    private ConnectivityManager.NetworkCallback network;
    private boolean ringFirst;
    private String myName = "";
    private final Map<String, Long> lastVoice = new HashMap<>();
    private final java.util.Set<String> hearers = new java.util.HashSet<>();
    private Player player;
    private Group audible; // one voice at a time
    private boolean listening;
    private String status = "";
    private String did = "";
    private String wanted; // group code the widget asked to talk in, until the server answers
    private Group talkingIn; // group we hold the floor in
    private volatile boolean recording;
    private final Runnable giveUp = () -> endTalk(L.t(ListenService.this, "ვერ დაუკავშირდა", "Could not connect"));
    private final Runnable timeUp = () -> endTalk(null);

    private class Group {
        String code, name, id;
        SecretKeySpec key;
        JSONObject data;
        WebSocket ws;
        boolean closed;
        boolean online;
        int tries;
        boolean holding; // the voice coming now is kept, not played
        java.util.List<short[]> rec; // what is being recorded: the app is not on screen while the service listens
        String recFrom, recWho;
        long seen;
        final Map<String, String> names = new HashMap<>();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        // no pings of our own: they would keep waking the phone; the server's sign of life and the alarm watch the line
        http = new OkHttpClient.Builder().readTimeout(0, TimeUnit.MILLISECONDS).build();
        wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "drop:radio");
        wake.setReferenceCounted(false);
        network = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network n) { // Wi-Fi <-> mobile: the old connections are dead
                main.post(() -> reconnect(true));
            }
        };
        try {
            getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(network);
        } catch (Exception ignored) {
        }
        player = new Player();
        channels(this);
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? LISTEN : intent.getAction();
        if (PLAY.equals(action) || MUTE.equals(action) || CHECK.equals(action)) {
            if (MUTE.equals(action)) getSharedPreferences("sound", MODE_PRIVATE).edit().putBoolean("muted", !muted()).apply();
            show(listening);
            if (PLAY.equals(action)) playMissed();
            if (CHECK.equals(action)) {
                wake.acquire(15_000);
                reconnect(false);
                schedule();
            }
            return START_STICKY;
        }
        show(LISTEN.equals(action) || TALK.equals(action));
        if (TALK.equals(action)) {
            talkButton(intent.getStringExtra("code"));
            return START_STICKY;
        }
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

    static void channels(android.content.Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("on", L.t(c, "რაცია ჩართულია", "Walkie-talkie on"), NotificationManager.IMPORTANCE_LOW));
        NotificationChannel talk = new NotificationChannel("talk", L.t(c, "ხმოვანი შეტყობინება", "Voice message"), NotificationManager.IMPORTANCE_HIGH);
        talk.setSound(null, null); // the voice itself is the sound
        nm.createNotificationChannel(talk);
        // quiet mode: listed among the notifications, but no pop-up, no sound, no vibration
        nm.createNotificationChannel(new NotificationChannel("talk_quiet", L.t(c, "ხმოვანი შეტყობინება (ჩუმად)", "Voice message (quiet)"), NotificationManager.IMPORTANCE_LOW));
    }

    static void talkNote(android.content.Context c, String group, String text, Notification.Action play) {
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        boolean muted = c.getSharedPreferences("sound", MODE_PRIVATE).getBoolean("muted", false);
        Notification.Builder n = new Notification.Builder(c, muted ? "talk_quiet" : "talk").setSmallIcon(R.drawable.ic_stat).setContentIntent(open)
                .setContentTitle(L.t(c, "ჯგუფი „", "Group “") + group + L.t(c, "“: ხმოვანი შეტყობინება", "”: voice message")).setContentText(text)
                .setCategory(Notification.CATEGORY_MESSAGE).setVisibility(Notification.VISIBILITY_PUBLIC).setAutoCancel(true);
        if (play != null) n.addAction(play);
        c.getSystemService(NotificationManager.class).notify(2, n.build());
    }

    /** "send a test notification": the same channel and signal as a real voice message */
    static void testNote(android.content.Context c) {
        channels(c);
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        c.getSystemService(NotificationManager.class).notify(3, new Notification.Builder(c, "talk").setSmallIcon(R.drawable.ic_stat).setContentIntent(open)
                .setContentTitle("drop").setContentText(L.t(c, "სატესტო შეტყობინება", "Test notification"))
                .setCategory(Notification.CATEGORY_MESSAGE).setVisibility(Notification.VISIBILITY_PUBLIC).setAutoCancel(true).build());
        Player.ring(c);
    }

    private Notification.Builder base(String channel) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, channel).setSmallIcon(R.drawable.ic_stat).setContentIntent(open);
    }

    private void show(boolean background) {
        PendingIntent off = PendingIntent.getService(this, 1, new Intent(this, ListenService.class).setAction(OFF), PendingIntent.FLAG_IMMUTABLE);
        boolean muted = muted();
        Notification n = base("on").setContentTitle(muted ? L.t(ListenService.this, "რაცია ჩართულია · ჩუმად", "Walkie-talkie on · quiet") : L.t(ListenService.this, "რაცია ჩართულია", "Walkie-talkie on")).setContentText(background ? L.t(ListenService.this, "ფონში ვუსმენ ჯგუფებს", "Listening to groups in the background") + status : L.t(ListenService.this, "აპი გახსნილია", "The app is open"))
                .setOngoing(true).setOnlyAlertOnce(true)
                .addAction(new Notification.Action.Builder(null, muted ? L.t(ListenService.this, "ხმის ჩართვა", "Sound on") : L.t(ListenService.this, "ჩუმად", "Quiet"), action(MUTE, 2)).build())
                .addAction(new Notification.Action.Builder(null, L.t(ListenService.this, "გამორთვა", "Turn off"), off).build()).build();
        if (Build.VERSION.SDK_INT >= 29) {
            int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
            boolean mic = (wanted != null || talkingIn != null) && checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED;
            if (mic && Build.VERSION.SDK_INT >= 30) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            try {
                startForeground(1, n, type);
            } catch (Exception e) { // the phone would not give the microphone: keep listening
                startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            }
        } else {
            startForeground(1, n);
        }
    }

    private PendingIntent action(String what, int request) {
        return PendingIntent.getService(this, request, new Intent(this, ListenService.class).setAction(what), PendingIntent.FLAG_IMMUTABLE);
    }

    private boolean muted() {
        return getSharedPreferences("sound", MODE_PRIVATE).getBoolean("muted", false);
    }

    /** every ten minutes or so, even while the phone sleeps */
    private void schedule() {
        if (!listening) return;
        getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                SystemClock.elapsedRealtime() + 10 * 60_000, action(CHECK, 3));
    }

    /** drops and reopens the connections that went quiet (or all of them, when the network changed) */
    private void reconnect(boolean all) {
        if (!listening || talkingIn != null) return;
        for (Group g : groups) {
            if (g.closed || (!all && SystemClock.elapsedRealtime() - g.seen < SILENCE)) continue;
            quiet(g);
            g.online = false;
            g.tries = 0;
            if (g.ws != null) g.ws.cancel();
            wake.acquire(15_000);
            connect(g, did, myName);
        }
    }

    private void startListening() {
        if (listening) return;
        listening = true;
        wake.acquire(30_000); // only until the groups are connected; after that the phone may sleep
        schedule();
        String data = getSharedPreferences("radio", MODE_PRIVATE).getString("data", "");
        new Thread(() -> {
            try {
                JSONObject all = new JSONObject(data);
                JSONArray list = all.getJSONArray("groups");
                for (int i = 0; i < list.length() && i < MAX_GROUPS; i++) {
                    Group g = new Group();
                    g.data = list.getJSONObject(i);
                    g.code = g.data.getString("code");
                    g.name = g.data.optString("name", L.t(ListenService.this, "ჯგუფი", "Group"));
                    byte[] bits = Radio.derive(g.code); // slow on purpose, so off the main thread
                    g.id = Radio.groupId(bits);
                    g.key = Radio.groupKey(bits);
                    main.post(() -> {
                        if (!listening) return;
                        groups.add(g);
                        did = all.optString("did");
                        myName = all.optString("name", L.t(ListenService.this, "ტელეფონი", "Phone"));
                        ringFirst = all.optBoolean("ring");
                        connect(g, did, myName);
                    });
                }
            } catch (Exception ignored) {
            }
        }).start();
    }

    private void stopListening() {
        endTalk(null);
        listening = false;
        for (Group g : groups) {
            quiet(g);
            g.closed = true;
            if (g.ws != null) g.ws.close(1000, null);
        }
        groups.clear();
        status = "";
        audible = null;
        getSystemService(AlarmManager.class).cancel(action(CHECK, 3));
        if (wake.isHeld()) wake.release();
    }

    private void connect(Group g, String did, String myName) {
        if (g.closed || !listening) return;
        g.seen = SystemClock.elapsedRealtime();
        g.ws = http.newWebSocket(new Request.Builder().url(URL).build(), new WebSocketListener() {
            @Override
            public void onOpen(WebSocket ws, Response response) {
                try {
                    JSONObject join = new JSONObject().put("t", "join").put("group", g.id).put("did", did).put("name", myName).put("beat", true);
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
                    g.seen = SystemClock.elapsedRealtime();
                    try {
                        JSONObject m = new JSONObject(text);
                        switch (m.optString("t")) {
                            case "heard":
                                if (talkingIn == g && "loud".equals(m.optString("how"))) {
                                    hearers.add(m.optString("id"));
                                    TalkWidget.show(ListenService.this, g.code, TalkWidget.TALKING, L.t(ListenService.this, "გისმენს ", "Listening: ") + hearers.size());
                                }
                                break;
                            case "state":
                                g.online = true;
                                status = ": " + connected();
                                show(true);
                                JSONArray peers = m.getJSONArray("peers");
                                g.names.clear();
                                for (int i = 0; i < peers.length(); i++) g.names.put(peers.getJSONObject(i).getString("id"), peers.getJSONObject(i).getString("name"));
                                if (g.code.equals(wanted) && talkingIn == null) ws.send("{\"t\":\"talk\"}");
                                break;
                            case "floor":
                                if (g.code.equals(wanted) && talkingIn == null) record(g);
                                else ws.send("{\"t\":\"end\"}");
                                break;
                            case "busy":
                                if (g.code.equals(wanted)) endTalk(L.t(ListenService.this, "სხვა ლაპარაკობს", "Someone else is talking"));
                                break;
                            case "wait":
                                if (g.code.equals(wanted)) endTalk(L.t(ListenService.this, "ელოდება ადმინს", "Waiting for the admin"));
                                break;
                            case "talking":
                                talking(g, m.optString("id"));
                                break;
                            case "free":
                                if (talkingIn == g && did.equals(m.optString("id"))) endTalk(null);
                                quiet(g);
                                break;
                            case "gone":
                                g.closed = true; // removed, deleted, or opened elsewhere: do not come back by ourselves
                                if (talkingIn == g || g.code.equals(wanted)) endTalk(L.t(ListenService.this, "ჯგუფი მიუწვდომელია", "Group unavailable"));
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
                wake.acquire(5_000); // awake while voice keeps coming
                main.post(() -> {
                    if (g.ws != ws || (audible != g && g.rec == null)) return;
                    g.seen = SystemClock.elapsedRealtime();
                    try {
                        short[] pcm = Radio.decode(Radio.open(g.key, frame));
                        if (g.rec != null && g.rec.size() < 1600) g.rec.add(pcm);
                        if (audible == g && !g.holding) player.write(pcm);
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
                    if (talkingIn == g) endTalk(L.t(ListenService.this, "კავშირი გაწყდა", "Connection lost"));
                    quiet(g);
                    g.online = false;
                    g.names.clear();
                    long wait = Math.min(30_000, 2000L << Math.min(g.tries++, 4));
                    ConnectivityManager cm = getSystemService(ConnectivityManager.class);
                    if (cm.getActiveNetwork() != null) wake.acquire(wait + 10_000); // with no network the callback brings us back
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
        boolean free = audible == null || audible == g;
        if (free) audible = g;
        wake.acquire(10_000);
        String who = g.names.containsKey(id) ? g.names.get(id) : "";
        boolean muted = muted();
        Long last = lastVoice.get(g.code);
        g.holding = !free || muted;
        boolean ring = !g.holding && ringFirst && (last == null || SystemClock.elapsedRealtime() - last > TALK_GAP);
        g.rec = new java.util.ArrayList<>();
        g.recFrom = id;
        g.recWho = who;
        if (ring) { // the signal first, like a call, and the voice right after it
            Player.ring(this);
            player.pause(1300);
        }
        // the app is not open, so this device is never listening directly: the one talking is told so
        if (g.ws != null) g.ws.send("{\"t\":\"heard\",\"how\":\"" + (muted ? "muted" : "quiet") + "\"}");
        if (!free) return;
        TalkWidget.show(this, g.code, TalkWidget.LISTENING, who);
        talkNote(this, g.name, who + L.t(this, " ლაპარაკობს", " is talking"), g.holding && !muted
                ? new Notification.Action.Builder(null, L.t(this, "▶ მოსმენა", "▶ Play"), action(PLAY, 4)).build() : null);
    }

    /** the transmission is over (or cut): what came is kept until it is listened to */
    private void finish(Group g) {
        if (g.rec == null) return;
        java.util.List<short[]> rec = g.rec;
        g.rec = null;
        if (rec.isEmpty()) return;
        Inbox.save(this, g.code, g.name, g.recFrom, g.recWho, Inbox.pack(rec));
        noteWaiting();
    }

    private void noteWaiting() {
        java.util.List<org.json.JSONObject> all = Inbox.list(this);
        if (all.isEmpty()) {
            getSystemService(NotificationManager.class).cancel(2);
            return;
        }
        org.json.JSONObject m = all.get(all.size() - 1);
        String text = m.optString("who") + L.t(this, ": ჩანაწერი გელოდება", ": a recording is waiting");
        if (all.size() > 1) text += " (" + all.size() + ")";
        talkNote(this, m.optString("group"), text, new Notification.Action.Builder(null, L.t(this, "▶ მოსმენა", "▶ Play"), action(PLAY, 4)).build());
    }

    /** the notification's button: the message still coming if it was held, else the newest recording */
    private void playMissed() {
        Group live = audible;
        if (live != null && live.holding && live.rec != null) {
            wake.acquire(70_000);
            for (short[] pcm : live.rec) player.write(pcm);
            live.rec = null;
            live.holding = false; // go on with it
            lastVoice.put(live.code, SystemClock.elapsedRealtime());
            getSystemService(NotificationManager.class).cancel(2);
            return;
        }
        java.util.List<org.json.JSONObject> all = Inbox.list(this);
        if (all.isEmpty()) return;
        org.json.JSONObject m = all.get(all.size() - 1);
        short[] pcm = Inbox.samples(Inbox.read(this, m.optString("key")));
        long ms = pcm.length * 1000L / Radio.RATE;
        wake.acquire(ms + 5_000);
        player.write(pcm);
        player.end();
        main.postDelayed(() -> { // heard to the end: it goes away
            Inbox.delete(this, m.optString("key"), String.valueOf(m.optLong("at")));
            noteWaiting();
        }, ms + 300);
    }

    private void quiet(Group g) {
        if (g == null) return;
        boolean was = audible == g, held = g.holding;
        g.holding = false;
        if (was) {
            audible = null;
            if (!held) {
                lastVoice.put(g.code, SystemClock.elapsedRealtime());
                player.end();
            }
            wake.acquire(3_000); // the last of the sound plays out
            TalkWidget.show(this, g.code, TalkWidget.IDLE, null);
        }
        finish(g);
    }

    /* ---------- talking from the widget ---------- */
    private void talkButton(String code) {
        if (code == null) return;
        if (talkingIn != null || wanted != null) { // the second tap
            endTalk(null);
            return;
        }
        if (MainActivity.onScreen) return;
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            TalkWidget.show(this, code, TalkWidget.IDLE, L.t(ListenService.this, "გახსენი აპი: მიკროფონი", "Open the app: microphone"));
            return;
        }
        wanted = code;
        wake.acquire(12_000);
        TalkWidget.show(this, code, TalkWidget.WAIT, null);
        show(true); // now with the microphone
        startListening();
        for (Group g : groups) if (g.code.equals(code) && g.online && g.ws != null) g.ws.send("{\"t\":\"talk\"}");
        main.postDelayed(giveUp, 8000); // never open the microphone long after the tap
    }

    private void record(Group g) {
        talkingIn = g;
        recording = true;
        hearers.clear();
        lastVoice.put(g.code, SystemClock.elapsedRealtime());
        wake.acquire(65_000);
        main.removeCallbacks(giveUp);
        main.postDelayed(timeUp, 60_000);
        TalkWidget.show(this, g.code, TalkWidget.TALKING, null);
        beep(android.media.ToneGenerator.TONE_PROP_BEEP);
        WebSocket ws = g.ws;
        new Thread(() -> {
            android.media.AudioRecord rec = null;
            try {
                int min = android.media.AudioRecord.getMinBufferSize(Radio.RATE, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT);
                rec = new android.media.AudioRecord(android.media.MediaRecorder.AudioSource.VOICE_RECOGNITION, Radio.RATE,
                        android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT, Math.max(min, 8192));
                rec.startRecording();
                short[] frame = new short[640];
                int[] state = new int[2];
                int skip = 4; // the "you're on" beep
                while (recording) {
                    int n = 0;
                    while (n < frame.length) {
                        int got = rec.read(frame, n, frame.length - n);
                        if (got <= 0) throw new IllegalStateException("microphone");
                        n += got;
                    }
                    if (skip > 0) skip--;
                    else if (recording) ws.send(ByteString.of(Radio.seal(g.key, Radio.encode(frame, state))));
                }
            } catch (Exception e) {
                main.post(() -> endTalk(L.t(ListenService.this, "მიკროფონი ვერ ჩაირთო", "Microphone did not start")));
            } finally {
                if (rec != null) rec.release();
                ws.send("{\"t\":\"end\"}"); // after the last frame has left
            }
        }).start();
    }

    private void endTalk(String why) {
        String code = talkingIn != null ? talkingIn.code : wanted;
        if (code == null) return;
        main.removeCallbacks(giveUp);
        main.removeCallbacks(timeUp);
        if (talkingIn != null) beep(android.media.ToneGenerator.TONE_PROP_ACK);
        recording = false;
        wanted = null;
        talkingIn = null;
        TalkWidget.show(this, code, TalkWidget.IDLE, why);
    }

    private void beep(int tone) {
        try {
            android.media.ToneGenerator t = new android.media.ToneGenerator(android.media.AudioManager.STREAM_MUSIC, 60);
            t.startTone(tone, 120);
            main.postDelayed(t::release, 400);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        stopListening();
        try {
            getSystemService(ConnectivityManager.class).unregisterNetworkCallback(network);
        } catch (Exception ignored) {
        }
        player.close();
        super.onDestroy();
    }
}
