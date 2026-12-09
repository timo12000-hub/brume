package ch.timozer.routeshiver;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private LocationManager lm;
    private LocationListener pending;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(Color.parseColor("#15181C"));
        getWindow().setNavigationBarColor(Color.parseColor("#1E2228"));
        lm = (LocationManager) getSystemService(LOCATION_SERVICE);
        // pilotage à distance autorisé seulement dans la copie de test (debuggable), jamais dans l'APK normal
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0)
            WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#15181C"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(), "AndroidLoc");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return open(r.getUrl()); }
            @SuppressWarnings("deprecation")
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return open(Uri.parse(url)); }
        });
        setContentView(web);
        if (b != null) web.restoreState(b); else web.loadUrl("file:///android_asset/www/index.html");
    }

    private boolean open(Uri u) {
        if ("file".equals(u.getScheme())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* aucune appli */ }
        return true;
    }

    @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }

    @Override public void onBackPressed() {
        // l'appli web replie d'abord le panneau ou les suggestions ; sinon on quitte
        web.evaluateJavascript("window.__back?window.__back():false", v -> { if (!"true".equals(v)) MainActivity.super.onBackPressed(); });
    }

    private void js(final String code) { ui.post(() -> web.evaluateJavascript(code, null)); }

    private boolean hasPerm() {
        return Build.VERSION.SDK_INT < 23
            || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void locate() {
        if (!hasPerm()) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 7);
            return;
        }
        try {
            Location best = null;
            for (String p : lm.getProviders(true)) {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            }
            if (best != null && System.currentTimeMillis() - best.getTime() < 10 * 60 * 1000) { send(best); return; }
            // GPS et réseau en parallèle : le premier qui répond gagne
            java.util.List<String> provs = new java.util.ArrayList<>();
            for (String p : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER})
                if (lm.isProviderEnabled(p)) provs.add(p);
            if (provs.isEmpty()) { if (best != null) send(best); else err("Active la localisation du téléphone."); return; }
            final Location fallback = best;
            if (pending != null) lm.removeUpdates(pending);
            pending = new LocationListener() {
                @Override public void onLocationChanged(Location l) { lm.removeUpdates(this); if (pending == this) { pending = null; send(l); } }
                @Override public void onStatusChanged(String p, int s, Bundle e) {}
                @Override public void onProviderEnabled(String p) {}
                @Override public void onProviderDisabled(String p) {}
            };
            for (String p : provs) lm.requestLocationUpdates(p, 0, 0, pending, Looper.getMainLooper());
            final LocationListener mine = pending;
            ui.postDelayed(() -> {
                if (pending == mine) { lm.removeUpdates(mine); pending = null;
                    if (fallback != null) send(fallback); else err("Position introuvable, réessaie dehors."); }
            }, 20000);
        } catch (SecurityException e) { err("Permission de localisation refusée."); }
    }

    private void send(Location l) { js("window.__nativeLoc(" + l.getLatitude() + "," + l.getLongitude() + ")"); }
    private void err(String m) { js("window.__nativeLocErr(" + org.json.JSONObject.quote(m) + ")"); }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (code != 7) return;
        if (hasPerm()) locate(); else err("Permission de localisation refusée.");
    }

    @Override protected void onDestroy() { if (pending != null) lm.removeUpdates(pending); super.onDestroy(); }

    class Bridge {
        @JavascriptInterface public void request() { ui.post(MainActivity.this::locate); }
        @JavascriptInterface public void share(String text) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            ui.post(() -> { try { startActivity(Intent.createChooser(i, "Partager l'itinéraire")); } catch (Exception e) { } });
        }
        @JavascriptInterface public void setWatch(String json) {
            getSharedPreferences(AlertReceiver.PREFS, 0).edit().putString("watch", json == null ? "[]" : json).apply();
            AlertReceiver.schedule(MainActivity.this);
            if (Build.VERSION.SDK_INT >= 33 && !"[]".equals(json)
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
                ui.post(() -> requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 8));
            // première vérification tout de suite, en arrière-plan
            new Thread(() -> { try { AlertReceiver.check(MainActivity.this); } catch (Exception e) { } }).start();
        }
    }
}
