package com.greywolf.graphite

import android.os.Bundle
import androidx.core.view.WindowCompat
import com.getcapacitor.BridgeActivity

/** Graphite's one Activity: Capacitor's WebView running the bundled web app (assets/public), plus Graphite's own plugins. */
class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(UplinkPlugin::class.java)
        registerPlugin(GraphitePrintPlugin::class.java)
        super.onCreate(savedInstanceState)
        // dark status + navigation bars (light icons); the WebView sits between them, so no insets to pad for
        window.statusBarColor = 0xFF141619.toInt()
        window.navigationBarColor = 0xFF111316.toInt()
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }
}
