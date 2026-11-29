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
import android.os.Bundle
import android.os.SystemClock
import android.view.WindowManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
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
    private var pageReady = false
    private val host = "appassets.androidplatform.net"

    /** Fonctions appelables depuis le jeu : window.BrumeNative */
    inner class Bridge {
        @JavascriptInterface fun setBackground(on: Boolean) {
            getSharedPreferences("brume", MODE_PRIVATE).edit().putBoolean("bg", on).apply()
            runOnUiThread { if (on) startBackground() else LocationService.stop(this@MainActivity) }
        }
        @JavascriptInterface fun isBackground(): Boolean = LocationService.running
        @JavascriptInterface fun share(title: String, url: String) {
            runOnUiThread {
                val i = Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_SUBJECT, title)
                    .putExtra(Intent.EXTRA_TEXT, "$title\n$url")
                startActivity(Intent.createChooser(i, "Partager"))
            }
        }
        @JavascriptInterface fun ready() { runOnUiThread { pageReady = true; deliverBackground(); startStepSensor() } }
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
        setContentView(web)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            setGeolocationEnabled(true)
        }
        web.addJavascriptInterface(Bridge(), "BrumeNative")

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == host) return false
                startActivity(Intent(Intent.ACTION_VIEW, request.url))
                return true
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                if (hasLocation()) callback.invoke(origin, true, false)
                else { pendingOrigin = origin; pendingCallback = callback; askPermissions() }
            }
        }

        askPermissions()
        web.loadUrl("https://$host/assets/index.html")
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
