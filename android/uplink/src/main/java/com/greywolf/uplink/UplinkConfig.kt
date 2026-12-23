package com.greywolf.uplink

import android.content.Context
import android.content.Intent

/**
 * What a host app tells Uplink. Nothing app-specific lives in the library; it all comes in here.
 *
 * @param manifestFileId Drive file id of this app's (and channel's) manifest, shared "Anyone with the link: Viewer".
 * @param manifestUrl alternative to [manifestFileId]: any https URL serving the manifest JSON.
 * @param signerSha256 SHA-256 of the signing certificate(s) the app is signed with (lowercase hex; colons allowed).
 *   An update is installed only when every signer of the downloaded APK is in this list.
 * @param appName shown in the UI ("Wisp 1.12.0").
 * @param accentColors 2–3 ARGB colours for the glass gradients (button, progress, antenna glyph).
 * @param channel must equal the manifest's `channel` (default "stable").
 * @param beforeInstall called on the main thread right before the install session is committed (record anything
 *   you want to check after the update, e.g. whether an accessibility service was on).
 * @param relaunchAfterUpdate after Android replaces the app, try to bring it back to the front (works when the app
 *   may start activities from the background, e.g. it holds "Display over other apps"); a tap-to-open notification is
 *   posted either way.
 * @param launchIntent what to open after an update / from the notification; default: the app's launcher activity.
 * @param notificationIcon small icon for the "updated" notification.
 */
data class UplinkConfig(
    val manifestFileId: String? = null,
    val manifestUrl: String? = null,
    val signerSha256: List<String>,
    val appName: String,
    val accentColors: IntArray = intArrayOf(0xFF9FEFF2.toInt(), 0xFFC9B6FF.toInt(), 0xFFFFC2E8.toInt()),
    val channel: String = UplinkManifest.DEFAULT_CHANNEL,
    val autoCheckIntervalMs: Long = 24L * 3600 * 1000,
    val beforeInstall: (() -> Unit)? = null,
    val relaunchAfterUpdate: Boolean = true,
    val launchIntent: ((Context) -> Intent?)? = null,
    val notificationIcon: Int = android.R.drawable.stat_sys_download_done,
) {
    init {
        require(manifestFileId != null || manifestUrl != null) { "Uplink needs manifestFileId or manifestUrl" }
        require(signerSha256.isNotEmpty()) { "Uplink needs the app's signer SHA-256" }
        require(accentColors.size >= 2) { "Give at least two accent colours" }
    }

    fun resolvedManifestUrl(): String = manifestUrl ?: UplinkDrive.downloadUrl(manifestFileId!!)
}

/**
 * Uplink was called "Supply Drop" until Wisp 1.13. Everything it stores on the phone keeps that old name so an app
 * updating from a Supply Drop build keeps its state: the prefs file (auto-check switch, last check, the cached
 * manifest, and a pending install's bookkeeping that the new version reads after MY_PACKAGE_REPLACED), the download
 * folder in the cache, and the notification channel id. Never change it: an update in flight would lose track of
 * itself. The pref keys inside (auto_check, checked_at, manifest, ready_path, await_permission, pending_vc,
 * pending_at, updated_from) are unchanged too.
 */
object UplinkStorage {
    const val LEGACY = "supplydrop"
}
