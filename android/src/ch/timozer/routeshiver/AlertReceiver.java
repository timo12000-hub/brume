package ch.timozer.routeshiver;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/** Vérifie toutes les 3 h la météo des trajets enregistrés et prévient si neige ou verglas. */
public class AlertReceiver extends BroadcastReceiver {
    static final String PREFS = "alerts";
    static final String CH = "routes";

    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, AlertReceiver.class),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String json = c.getSharedPreferences(PREFS, 0).getString("watch", "[]");
        if (json.equals("[]")) { am.cancel(pi); return; }
        am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP,
            SystemClock.elapsedRealtime() + 10 * 60 * 1000, 3 * AlarmManager.INTERVAL_HOUR, pi);
    }

    @Override public void onReceive(final Context c, Intent i) {
        // auto-test (récepteur non exporté : seule l'appli ou un accès root peut l'envoyer)
        if (i.getBooleanExtra("selftest", false)) { notify(c, 99, "Test Routes d'hiver", "Notification de test : les alertes fonctionnent."); return; }
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try { check(c); } catch (Exception e) { /* réseau absent : on réessaiera */ }
            finally { pr.finish(); }
        }).start();
    }

    static void check(Context c) throws Exception {
        SharedPreferences sp = c.getSharedPreferences(PREFS, 0);
        JSONArray favs = new JSONArray(sp.getString("watch", "[]"));
        for (int f = 0; f < favs.length(); f++) {
            JSONObject fav = favs.getJSONObject(f);
            JSONArray pts = fav.optJSONArray("pts");
            if (pts == null || pts.length() == 0) continue;
            StringBuilder la = new StringBuilder(), lo = new StringBuilder();
            for (int k = 0; k < pts.length(); k++) {
                JSONArray p = pts.getJSONArray(k);
                if (k > 0) { la.append(','); lo.append(','); }
                la.append(String.format(Locale.US, "%.3f", p.getDouble(0)));
                lo.append(String.format(Locale.US, "%.3f", p.getDouble(1)));
            }
            String u = "https://api.open-meteo.com/v1/forecast?latitude=" + la + "&longitude=" + lo
                + "&hourly=temperature_2m,precipitation,snowfall,weather_code,soil_temperature_0cm&forecast_hours=12";
            String body = get(u);
            JSONArray res = body.trim().startsWith("[") ? new JSONArray(body) : new JSONArray().put(new JSONObject(body));
            int snowPts = 0, icePts = 0; double maxSnow = 0;
            for (int k = 0; k < res.length(); k++) {
                JSONObject h = res.getJSONObject(k).getJSONObject("hourly");
                JSONArray T = h.getJSONArray("temperature_2m"), P = h.getJSONArray("precipitation"),
                    S = h.getJSONArray("snowfall"), W = h.getJSONArray("weather_code"), G = h.getJSONArray("soil_temperature_0cm");
                double snow = 0; boolean ice = false;
                for (int t = 0; t < S.length(); t++) {
                    snow += S.optDouble(t, 0);
                    int code = W.optInt(t, 0);
                    if (code == 56 || code == 57 || code == 66 || code == 67) ice = true;
                    if ((T.optDouble(t, 9) <= 1 || G.optDouble(t, 9) <= 0) && P.optDouble(t, 0) >= 0.2) ice = true;
                }
                if (snow >= 1) { snowPts++; maxSnow = Math.max(maxSnow, snow); } else if (ice) icePts++;
            }
            String state = snowPts > 0 ? "neige" : icePts > 0 ? "verglas" : "ok";
            String key = "last_" + fav.optString("name");
            String prev = sp.getString(key, "ok");
            sp.edit().putString(key, state).apply();
            if (state.equals("ok") || state.equals(prev)) continue;   // on ne prévient qu'au changement
            String txt = state.equals("neige")
                ? String.format(Locale.FRANCE, "Neige prévue dans les 12 h (jusqu'à %.0f cm) sur %d point(s) du trajet.", maxSnow, snowPts)
                : "Risque de verglas dans les 12 h sur " + icePts + " point(s) du trajet.";
            notify(c, f, fav.optString("name"), txt);
        }
    }

    static String get(String u) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
        h.setConnectTimeout(15000); h.setReadTimeout(20000);
        try (BufferedReader r = new BufferedReader(new InputStreamReader(h.getInputStream(), "UTF-8"))) {
            StringBuilder b = new StringBuilder(); String l;
            while ((l = r.readLine()) != null) b.append(l);
            return b.toString();
        } finally { h.disconnect(); }
    }

    static void notify(Context c, int id, String title, String text) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26)
            nm.createNotificationChannel(new NotificationChannel(CH, "Alertes neige et verglas", NotificationManager.IMPORTANCE_HIGH));
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        nb.setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(text)
          .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(open);
        try { nm.notify(100 + id, nb.build()); } catch (SecurityException e) { /* notifications refusées */ }
    }
}
