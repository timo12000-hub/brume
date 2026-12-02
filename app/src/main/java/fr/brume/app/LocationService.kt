package fr.brume.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import android.util.Log
import java.io.File

/**
 * Service de premier plan : enregistre la position GPS quand l'appli n'est pas à l'écran.
 * Les points sont rejoués dans le jeu au retour (MainActivity -> window.brumeBackground).
 */
class LocationService : Service(), LocationListener {

    companion object {
        private const val CHANNEL = "brume_exploration"
        private const val NOTIF_ID = 42
        const val ACTION_STOP = "fr.brume.app.STOP"
        @Volatile var running = false
        private val lock = Any()

        fun start(ctx: Context) {
            val i = Intent(ctx, LocationService::class.java)
            try {
                if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
            } catch (e: Exception) { Log.w("Brume", "service non démarré: $e") }
        }

        fun stop(ctx: Context) { ctx.stopService(Intent(ctx, LocationService::class.java)) }

        private fun file(ctx: Context) = File(ctx.filesDir, "bg_points.txt")

        /** Renvoie les points en attente au format JSON et vide le fichier. */
        fun drain(ctx: Context): String = synchronized(lock) {
            val f = file(ctx)
            if (!f.exists()) return "[]"
            val lines = f.readLines().filter { it.isNotBlank() }
            f.delete()
            "[" + lines.joinToString(",") + "]"
        }

        /** Comme drain, mais en paquets JSON (évite une énorme chaîne d'un coup). */
        fun drainChunks(ctx: Context, size: Int): List<String> = synchronized(lock) {
            val f = file(ctx)
            if (!f.exists()) return emptyList()
            val lines = f.readLines().filter { it.isNotBlank() }
            f.delete()
            lines.chunked(size).map { "[" + it.joinToString(",") + "]" }
        }

        /** Remet des paquets non livrés dans le fichier (la page se rechargeait). */
        fun restore(ctx: Context, chunks: List<String>) = synchronized(lock) {
            if (chunks.isEmpty()) return
            val f = file(ctx)
            val old = if (f.exists()) f.readText() else ""
            val lines = chunks.joinToString("\n") { it.removePrefix("[").removeSuffix("]").replace("],[", "]\n[") }
            f.writeText(lines + "\n" + old)
        }

        /** Ajoute un point (au plus ~5 Mo en attente, pour ne jamais remplir le téléphone). */
        fun append(ctx: Context, line: String) = synchronized(lock) {
            val f = file(ctx)
            if (f.length() < 5_000_000) f.appendText(line + "\n")
        }
    }

    private var lm: LocationManager? = null
    private var last: Location? = null
    private var meters = 0f

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Exploration", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Dissipe la brume pendant que tu marches"
                setShowBadge(false)
            })
        }
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF_ID, notif(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
            else startForeground(NOTIF_ID, notif())
        } catch (e: Exception) {
            Log.w("Brume", "premier plan refusé: $e"); stopSelf(); return
        }
        lm = getSystemService(LOCATION_SERVICE) as LocationManager
        try {
            lm?.requestLocationUpdates(LocationManager.GPS_PROVIDER, 4000L, 5f, this, Looper.getMainLooper())
        } catch (e: SecurityException) {
            Log.w("Brume", "pas de permission GPS"); stopSelf(); return
        } catch (e: Exception) { Log.w("Brume", "GPS indisponible: $e") }
        running = true
        Log.i("Brume", "BRUME_SERVICE started")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            getSharedPreferences("brume", MODE_PRIVATE).edit().putBoolean("bg", false).apply()
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    private fun notif(): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 1, Intent(this, LocationService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE)
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this)
        val txt = if (meters < 1f) "La brume se dissipe à chacun de tes pas" else "${"%.1f".format(meters / 1000f)} km explorés en arrière-plan"
        return b.setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("Brume explore avec toi")
            .setContentText(txt)
            .setContentIntent(open)
            .setOngoing(true)
            .addAction(Notification.Action.Builder(null, "Arrêter", stop).build())
            .build()
    }

    override fun onLocationChanged(loc: Location) {
        if (MainActivity.visible) { last = loc; return }       // l'appli suit déjà la position elle-même
        if (loc.accuracy > 60f) return
        last?.let { val d = it.distanceTo(loc); if (d < 5f) return; if (d < 300f) meters += d }
        last = loc
        append(this, "[${loc.latitude},${loc.longitude},${loc.accuracy},${loc.time}]")
        if (meters.toInt() % 100 < 6) getSystemService(NotificationManager::class.java).notify(NOTIF_ID, notif())
    }

    @Deprecated("Deprecated in Java")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
    override fun onProviderEnabled(provider: String) {}
    override fun onProviderDisabled(provider: String) {}

    override fun onDestroy() {
        try { lm?.removeUpdates(this) } catch (e: Exception) {}
        running = false
        super.onDestroy()
    }
}
