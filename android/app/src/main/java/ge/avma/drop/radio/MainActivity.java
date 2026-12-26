package ge.avma.drop.radio;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

/**
 * The screen is the web app itself (all the chats and the walkie-talkie). When the app leaves the screen the
 * walkie-talkie page lets its connections go and ListenService (native, so it survives a locked phone) listens instead.
 */
public class MainActivity extends Activity {
    static final String HOST = "app.drop.avma.ge";
    static final String HOME = "https://" + HOST + "/hub?app=1";
    private static final int ASK_WEB = 2, ASK_STORAGE = 3, PICK = 4, CAPTURE = 5;

    private WebView web;
    private PermissionRequest waiting;
    private ValueCallback<Uri[]> fileWaiting;
    private WebChromeClient.FileChooserParams fileParams;
    private Uri shot;
    private boolean failed;
    private boolean visible;
    static boolean onScreen; // the widget leaves talking to the app while it is open
    private Player player;
    private Saver saver;
    private static final String RELEASE = "https://github.com/amachitadze/dropchat/releases/download/android/";
    private long checkedAt;
    private static final String INSTALL = "ge.avma.drop.INSTALL";
    private android.app.AlertDialog updateDialog;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        player = new Player();
        saver = new Saver(this);
        web = new WebView(this);
        setContentView(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "DropApp");
        setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String scheme = r.getUrl().getScheme();
                if (HOST.equals(r.getUrl().getHost()) || "about".equals(scheme) || "blob".equals(scheme)) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); // anything else opens in the browser
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                failed = true;
                v.loadData("<meta charset=utf-8><body style='font:18px sans-serif;text-align:center;padding:40px'>ინტერნეტი არ არის<br><br>"
                        + "<a href='" + HOME + "'>ხელახლა ცდა</a>", "text/html; charset=utf-8", "utf-8");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> grant(request));
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileWaiting != null) fileWaiting.onReceiveValue(null);
                fileWaiting = callback;
                fileParams = params;
                chooseFile();
                return true;
            }
        });
        SharedPreferences look = getSharedPreferences("look", MODE_PRIVATE);
        if (look.contains("light")) paintBars(look.getBoolean("light", false));
        web.loadUrl(HOME);
        askAtStart();
    }

    @SuppressWarnings("deprecation")
    private void paintBars(boolean light) {
        getSharedPreferences("look", MODE_PRIVATE).edit().putBoolean("light", light).apply();
        int colour = light ? 0xfff6f6f4 : 0xff0b0b0c;
        getWindow().setStatusBarColor(colour);
        getWindow().setNavigationBarColor(colour);
        int icons = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        android.view.View v = getWindow().getDecorView();
        v.setSystemUiVisibility(light ? v.getSystemUiVisibility() | icons : v.getSystemUiVisibility() & ~icons);
    }

    private boolean has(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private void askAtStart() {
        if (Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS)) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
    }

    /** "take a photo / video" goes to the camera; everything else to the file picker */
    private void chooseFile() {
        String accept = String.join(",", fileParams.getAcceptTypes());
        if (fileParams.isCaptureEnabled() && Build.VERSION.SDK_INT >= 29) {
            if (!has(Manifest.permission.CAMERA)) {
                requestPermissions(new String[]{Manifest.permission.CAMERA}, CAPTURE);
                return;
            }
            boolean video = accept.startsWith("video");
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, "drop-" + System.currentTimeMillis() + (video ? ".mp4" : ".jpg"));
            v.put(MediaStore.MediaColumns.MIME_TYPE, video ? "video/mp4" : "image/jpeg");
            try {
                shot = getContentResolver().insert(video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                Intent camera = new Intent(video ? MediaStore.ACTION_VIDEO_CAPTURE : MediaStore.ACTION_IMAGE_CAPTURE)
                        .putExtra(MediaStore.EXTRA_OUTPUT, shot).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                startActivityForResult(camera, CAPTURE);
                return;
            } catch (Exception e) {
                shot = null; // no camera app: fall through to the picker
            }
        }
        try {
            Intent pick = fileParams.createIntent();
            if (fileParams.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            startActivityForResult(pick, PICK);
        } catch (Exception e) {
            picked(null);
        }
    }

    private void picked(Uri[] files) {
        if (fileWaiting != null) fileWaiting.onReceiveValue(files);
        fileWaiting = null;
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == CAPTURE) {
            if (result == RESULT_OK && shot != null) {
                picked(new Uri[]{shot});
            } else {
                if (shot != null) getContentResolver().delete(shot, null, null);
                picked(null);
            }
            shot = null;
        } else if (code == PICK) {
            List<Uri> files = new ArrayList<>();
            if (result == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) files.add(clip.getItemAt(i).getUri());
                else if (data.getData() != null) files.add(data.getData());
            }
            picked(files.isEmpty() ? null : files.toArray(new Uri[0]));
        }
    }

    /** once, after the first group exists: without this many phones stop the listening after a while */
    private void askBattery() {
        SharedPreferences p = getSharedPreferences("radio", MODE_PRIVATE);
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (p.getBoolean("askedBattery", false) || pm.isIgnoringBatteryOptimizations(getPackageName())) return;
        p.edit().putBoolean("askedBattery", true).apply();
        try {
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (Exception ignored) {
        }
    }

    private void grant(PermissionRequest request) {
        if (!HOST.equals(request.getOrigin().getHost())) {
            request.deny();
            return;
        }
        List<String> need = new ArrayList<>();
        for (String res : request.getResources()) {
            String perm = res.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE) ? Manifest.permission.RECORD_AUDIO
                    : res.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE) ? Manifest.permission.CAMERA : null;
            if (perm != null && !has(perm)) need.add(perm);
        }
        if (need.isEmpty()) {
            request.grant(request.getResources());
            return;
        }
        waiting = request;
        requestPermissions(need.toArray(new String[0]), ASK_WEB);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        boolean ok = results.length > 0;
        for (int r : results) ok &= r == PackageManager.PERMISSION_GRANTED;
        if (code == CAPTURE) {
            if (ok) chooseFile();
            else picked(null);
        } else if (code == ASK_WEB && waiting != null) {
            if (ok) waiting.grant(waiting.getResources());
            else waiting.deny();
            waiting = null;
        }
    }

    private boolean hasGroups() {
        return !getSharedPreferences("radio", MODE_PRIVATE).getString("data", "").isEmpty();
    }

    private void service(String action) {
        Intent i = new Intent(this, ListenService.class).setAction(action);
        try {
            if (hasGroups()) startForegroundService(i);
            else stopService(i);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        visible = onScreen = true;
        service(ListenService.STANDBY);
        checkUpdate();
        web.evaluateJavascript("window.dropBackground && window.dropBackground(false)", null);
        if (failed) {
            failed = false;
            web.loadUrl(HOME);
        }
    }

    /** a newer build on GitHub? offer it; the download and the install are done by the phone's browser and installer */
    private void checkUpdate() {
        if (System.currentTimeMillis() - checkedAt < 30 * 60_000) return;
        checkedAt = System.currentTimeMillis();
        new Thread(() -> {
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(RELEASE + "version.txt").openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                c.setUseCaches(false);
                int latest;
                try (java.io.BufferedReader in = new java.io.BufferedReader(new java.io.InputStreamReader(c.getInputStream()))) {
                    latest = Integer.parseInt(in.readLine().trim());
                }
                @SuppressWarnings("deprecation")
                int mine = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
                if (latest > mine) runOnUiThread(() -> offer(latest));
            } catch (Exception ignored) { // offline, or GitHub did not answer: ask again next time
            }
        }).start();
    }

    private void offer(int latest) {
        SharedPreferences p = getSharedPreferences("update", MODE_PRIVATE);
        boolean postponed = p.getInt("version", 0) == latest && System.currentTimeMillis() - p.getLong("at", 0) < 24 * 3600_000L;
        if (postponed || isFinishing() || !visible || (updateDialog != null && updateDialog.isShowing())) return;
        updateDialog = new android.app.AlertDialog.Builder(this)
                .setTitle("ახალი ვერსიაა")
                .setMessage("აპი თვითონ ჩამოტვირთავს და დააყენებს. ჯგუფები და პარამეტრები დარჩება.")
                .setPositiveButton("განახლება", (d, w) -> updateNow())
                .setNegativeButton("მოგვიანებით", (d, w) -> p.edit().putInt("version", latest).putLong("at", System.currentTimeMillis()).apply())
                .show();
    }

    private boolean waitingToInstall; // sent to the settings screen for the "install apps" permission
    private boolean downloading;

    private void updateNow() {
        if (!getPackageManager().canRequestPackageInstalls()) { // asked once per phone
            waitingToInstall = true;
            Toast.makeText(this, "ჩართე „ამ წყაროდან დაშვება“ და დაბრუნდი უკან", Toast.LENGTH_LONG).show();
            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            return;
        }
        if (downloading) return;
        downloading = true;
        Toast.makeText(this, "იტვირთება ახალი ვერსია…", Toast.LENGTH_LONG).show();
        new Thread(() -> {
            android.content.pm.PackageInstaller installer = getPackageManager().getPackageInstaller();
            int id = -1;
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(RELEASE + "drop.apk").openConnection();
                c.setConnectTimeout(10_000);
                c.setReadTimeout(30_000);
                c.setUseCaches(false);
                if (c.getResponseCode() != 200) throw new java.io.IOException("http");
                android.content.pm.PackageInstaller.SessionParams params = new android.content.pm.PackageInstaller.SessionParams(
                        android.content.pm.PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(getPackageName()); // nothing but a new drop can come through here
                id = installer.createSession(params);
                try (android.content.pm.PackageInstaller.Session session = installer.openSession(id)) {
                    try (java.io.InputStream in = c.getInputStream(); java.io.OutputStream out = session.openWrite("drop", 0, -1)) {
                        byte[] buffer = new byte[65536];
                        for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
                        session.fsync(out);
                    }
                    int flags = android.app.PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? android.app.PendingIntent.FLAG_MUTABLE : 0);
                    Intent back = new Intent(this, MainActivity.class).setAction(INSTALL);
                    session.commit(android.app.PendingIntent.getActivity(this, 7, back, flags).getIntentSender());
                }
            } catch (Exception e) {
                if (id >= 0) try { installer.abandonSession(id); } catch (Exception ignored) { }
                runOnUiThread(() -> Toast.makeText(this, "განახლება ვერ ჩამოიტვირთა, სცადე ხელახლა", Toast.LENGTH_LONG).show());
            }
            downloading = false;
        }).start();
    }

    /** the installer's answers: first "ask the person", later only a failure (success restarts the app) */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (!INSTALL.equals(intent.getAction())) return;
        int status = intent.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS, -999);
        if (status == android.content.pm.PackageInstaller.STATUS_PENDING_USER_ACTION) {
            @SuppressWarnings("deprecation")
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) startActivity(confirm);
        } else if (status != android.content.pm.PackageInstaller.STATUS_SUCCESS && status != android.content.pm.PackageInstaller.STATUS_FAILURE_ABORTED) {
            Toast.makeText(this, "ვერ დაყენდა: " + intent.getStringExtra(android.content.pm.PackageInstaller.EXTRA_STATUS_MESSAGE), Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (waitingToInstall) {
            waitingToInstall = false;
            if (getPackageManager().canRequestPackageInstalls()) updateNow();
        }
    }

    @Override
    protected void onStop() {
        visible = onScreen = false;
        web.evaluateJavascript("window.dropBackground && window.dropBackground(true)", null);
        service(ListenService.LISTEN);
        super.onStop();
    }

    @Override
    public void onBackPressed() {
        // back closes a window or returns to the home cards; from there the app goes to the background and keeps listening
        web.evaluateJavascript("window.dropBack ? window.dropBack() : false", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        player.close();
        super.onDestroy();
    }

    private class Bridge {
        /** voice the open page received: played natively, the WebView's own sound lags on phones */
        @JavascriptInterface
        public void play(String base64) {
            byte[] b = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
            short[] pcm = new short[b.length / 2];
            java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm);
            player.write(pcm);
        }

        /** the status bar takes the page's colour, with icons that can be seen on it */
        @JavascriptInterface
        public void bars(boolean light) {
            runOnUiThread(() -> paintBars(light));
        }

        @JavascriptInterface
        public void hiss() {
            player.write(Player.hiss());
            player.end();
        }

        @JavascriptInterface
        public boolean muted() {
            return getSharedPreferences("sound", MODE_PRIVATE).getBoolean("muted", false);
        }

        @JavascriptInterface
        public void setMuted(boolean on) {
            getSharedPreferences("sound", MODE_PRIVATE).edit().putBoolean("muted", on).apply();
        }

        @JavascriptInterface
        public void quiet() {
            player.end();
        }

        @JavascriptInterface
        public int saveStart(String name) {
            if (Build.VERSION.SDK_INT < 29 && !has(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
                runOnUiThread(() -> {
                    requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, ASK_STORAGE);
                    Toast.makeText(MainActivity.this, "დართე ნებართვა და ხელახლა დააჭირე ჩამოტვირთვას", Toast.LENGTH_LONG).show();
                });
                return 0;
            }
            return saver.start(name);
        }

        @JavascriptInterface
        public boolean saveChunk(int id, String base64) {
            return saver.chunk(id, base64);
        }

        @JavascriptInterface
        public void saveEnd(int id, boolean ok) {
            saver.finish(id, ok);
        }

        @JavascriptInterface
        public void saveFailed() {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "ფაილი ვერ ჩამოიტვირთა", Toast.LENGTH_LONG).show());
        }

        /** the page hands over what is needed to listen: this device's name and id and its saved groups */
        @JavascriptInterface
        public void sync(String json) {
            boolean any = json != null && json.contains("\"code\"");
            getSharedPreferences("radio", MODE_PRIVATE).edit().putString("data", any ? json : "").apply();
            runOnUiThread(() -> {
                // the page also sends this while it is in the background: that must not stop the listening
                service(visible ? ListenService.STANDBY : ListenService.LISTEN);
                if (any && visible) askBattery();
            });
        }
    }
}
