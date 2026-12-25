package ge.avma.drop.radio;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * The screen is the web walkie-talkie itself. When the app leaves the screen the page lets its connections go and
 * ListenService (native, so it survives a locked phone) listens instead; coming back reverses that.
 */
public class MainActivity extends Activity {
    static final String HOST = "app.drop.avma.ge";
    static final String HOME = "https://" + HOST + "/radio?app=1";
    private WebView web;
    private PermissionRequest waiting;
    private boolean failed;
    private boolean visible;
    private Player player;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        player = new Player();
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
                if (HOST.equals(r.getUrl().getHost())) return false;
                startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); // anything else opens in the browser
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
        });
        web.loadUrl(HOME);
        askAtStart();
    }

    private void askAtStart() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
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
        java.util.List<String> need = new java.util.ArrayList<>();
        for (String res : request.getResources()) {
            String perm = res.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE) ? Manifest.permission.RECORD_AUDIO
                    : res.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE) ? Manifest.permission.CAMERA : null;
            if (perm != null && checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) need.add(perm);
        }
        if (need.isEmpty()) {
            request.grant(request.getResources());
            return;
        }
        waiting = request;
        requestPermissions(need.toArray(new String[0]), 2);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (code != 2 || waiting == null) return;
        boolean ok = results.length > 0;
        for (int r : results) ok &= r == PackageManager.PERMISSION_GRANTED;
        if (ok) waiting.grant(waiting.getResources());
        else waiting.deny();
        waiting = null;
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
        visible = true;
        service(ListenService.STANDBY);
        web.evaluateJavascript("window.dropBackground && window.dropBackground(false)", null);
        if (failed) {
            failed = false;
            web.loadUrl(HOME);
        }
    }

    @Override
    protected void onStop() {
        visible = false;
        web.evaluateJavascript("window.dropBackground && window.dropBackground(true)", null);
        service(ListenService.LISTEN);
        super.onStop();
    }

    @Override
    public void onBackPressed() {
        // from an open group back to the list; from the list the app goes to the background and keeps listening
        web.evaluateJavascript("document.body.classList.contains('in') && !!(document.querySelector('#back').click(), true)",
                left -> { if (!"true".equals(left)) moveTaskToBack(true); });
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

        @JavascriptInterface
        public void quiet() {
            player.end();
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
