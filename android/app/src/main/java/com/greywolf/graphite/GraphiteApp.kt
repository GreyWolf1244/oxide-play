package com.greywolf.graphite

import android.app.Application
import com.greywolf.uplink.Uplink
import com.greywolf.uplink.UplinkConfig

class GraphiteApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // In-app updates through Uplink (Daniel's updater for his sideloaded apps). The only network use in Graphite:
        // a small manifest on Drive (and the APK when you tap Download). Notebooks never leave the phone.
        Uplink.init(this, UplinkConfig(
            manifestFileId = BuildConfig.UPLINK_MANIFEST_ID,
            signerSha256 = listOf(BuildConfig.UPLINK_SIGNER_SHA256),
            appName = "Graphite",
            // Graphite's amber, lavender and teal
            accentColors = intArrayOf(0xFFF2A65A.toInt(), 0xFFA99BFF.toInt(), 0xFF6FE0C2.toInt()),
            notificationIcon = R.drawable.ic_stat_graphite,
        ))
    }
}
