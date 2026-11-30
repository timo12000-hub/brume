package fr.brume.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.view.WindowManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

/**
 * Brume : le jeu tourne dans une WebView (assets/index.html).
 * Cette activité lui donne le GPS, le capteur de pas et l'exploration en arrière-plan.
 */
class MainActivity : Activity(), SensorEventListener {

    companion object { @Volatile var visible = false }

    private lateinit var web: WebView
    private var sensorManager: SensorManager? = null
    private var stepSensor: Sensor? = null
    private var rotSensor: Sensor? = null
    private var lastAz = -999f
    private var lastSent = 0L
    private var pendingOrigin: String? = null
    private var pendingCallback: GeolocationPermissions.Callback? = null
    @Volatile private var pageReady = false
    @Volatile private var onOwnPage = false          // le pont n'agit que sur la page de l'appli
    private val host = "appassets.androidplatform.net"
    private val home = "https://$host/assets/index.html"

    /** Fonctions appelables depuis le jeu : window.BrumeNative */
    inner class Bridge {
        @JavascriptInterface fun setBackground(on: Boolean) {
            if (!onOwnPage) return
            getSharedPreferences("brume", MODE_PRIVATE).edit().putBoolean("bg", on).apply()
            runOnUiThread { if (on) startBackground() else LocationService.stop(this@MainActivity) }
        }
        @JavascriptInterface fun isBackground(): Boolean = LocationService.running
        @JavascriptInterface fun share(title: String, url: String) {
            if (!onOwnPage) return
            val u = Uri.parse(url)
            if (u.scheme != "https" || u.host.isNullOrEmpty() || url.length > 2000) return
            val t = title.replace(Regex("[\\r\\n\\t]"), " ").take(150)
            runOnUiThread {
                val i = Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_SUBJECT, t)
                    .putExtra(Intent.EXTRA_TEXT, "$t\n$url")
                try { startActivity(Intent.createChooser(i, "Partager")) } catch (e: Exception) {}
            }
        }
        @JavascriptInterface fun ready() { if (!onOwnPage) return; runOnUiThread { pageReady = true; deliverBackground(); startStepSensor() } }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        val loader = WebViewAssetLoader.Builder()
            .setDomain(host)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = WebView(this)
        web.setBackgroundColor(0xFF0B1D15.toInt())
        setContentView(web)
        WebView.setWebContentsDebuggingEnabled(false)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            setGeolocationEnabled(true)
            allowFileAccess = false                 // aucun accès aux fichiers du téléphone
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            if (Build.VERSION.SDK_INT >= 26) safeBrowsingEnabled = true
        }
        web.addJavascriptInterface(Bridge(), "BrumeNative")

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            // La WebView ne quitte jamais l'appli : les liens https s'ouvrent dans le navigateur, le reste est bloqué
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (u.scheme == "https" && u.host == host) return false
                if (u.scheme == "https" && request.hasGesture()) {
                    try { startActivity(Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (e: Exception) {}
                }
                return true
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                onOwnPage = url.startsWith("https://$host/assets/")
            }

            override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                recreate(); return true                // le moteur web a planté : on relance proprement
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                if (!origin.startsWith("https://$host")) { callback.invoke(origin, false, false); return }
                if (hasLocation()) callback.invoke(origin, true, false)
                else { pendingOrigin = origin; pendingCallback = callback; askPermissions() }
            }
        }

        askPermissions()
        web.loadUrl(home)
    }

    private fun granted(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    private fun hasLocation() = granted(Manifest.permission.ACCESS_FINE_LOCATION)
    private fun hasActivity() = Build.VERSION.SDK_INT < 29 || granted(Manifest.permission.ACTIVITY_RECOGNITION)

    private fun askPermissions() {
        val wanted = mutableListOf<String>()
        if (!hasLocation()) { wanted += Manifest.permission.ACCESS_FINE_LOCATION; wanted += Manifest.permission.ACCESS_COARSE_LOCATION }
        if (!hasActivity()) wanted += Manifest.permission.ACTIVITY_RECOGNITION
        if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS)) wanted += Manifest.permission.POST_NOTIFICATIONS
        if (wanted.isNotEmpty()) requestPermissions(wanted.toTypedArray(), 1)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        pendingCallback?.invoke(pendingOrigin, hasLocation(), false)
        pendingCallback = null
        startStepSensor()
        startBackground()
    }

    /** Démarre le service d'arrière-plan si l'option est activée et le GPS autorisé. */
    private fun startBackground() {
        val on = getSharedPreferences("brume", MODE_PRIVATE).getBoolean("bg", true)
        if (on && hasLocation() && !LocationService.running) LocationService.start(this)
    }

    /** Envoie au jeu les positions enregistrées pendant l'absence. */
    private fun deliverBackground() {
        if (!pageReady) return
        val json = LocationService.drain(this)
        if (json.length > 2) web.evaluateJavascript("window.brumeBackground && window.brumeBackground($json)", null)
    }

    // ---------- Podomètre ----------
    /** Podomètre (si autorisé) et boussole (direction du regard). */
    private fun startStepSensor() {
        if (sensorManager == null) sensorManager = getSystemService(SENSOR_SERVICE) as SensorManager
        if (rotSensor == null) rotSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        rotSensor?.let { sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) }
        if (!hasActivity()) return
        if (stepSensor == null) stepSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
        stepSensor?.let { sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) }
    }

    override fun onSensorChanged(event: SensorEvent) {
        when (event.sensor.type) {
            Sensor.TYPE_STEP_COUNTER -> {
                val total = event.values[0].toLong()
                web.evaluateJavascript("window.brumeSteps && window.brumeSteps($total)", null)
            }
            Sensor.TYPE_ROTATION_VECTOR -> {
                val r = FloatArray(9); val o = FloatArray(3)
                SensorManager.getRotationMatrixFromVector(r, event.values)
                SensorManager.getOrientation(r, o)
                var az = Math.toDegrees(o[0].toDouble()).toFloat()
                if (az < 0) az += 360f
                val now = SystemClock.uptimeMillis()
                val diff = Math.abs(((az - lastAz + 540f) % 360f) - 180f)
                if (pageReady && now - lastSent > 90 && diff > 1.5f) {
                    lastSent = now; lastAz = az
                    web.evaluateJavascript("window.brumeHeading && window.brumeHeading($az, true)", null)
                }
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    override fun onResume() {
        super.onResume()
        visible = true
        web.onResume()
        startStepSensor()
        deliverBackground()
        startBackground()
    }

    override fun onPause() {
        super.onPause()
        visible = false
        sensorManager?.unregisterListener(this)
        web.onPause()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else moveTaskToBack(true)
    }
}
