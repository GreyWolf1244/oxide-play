package com.greywolf.graphite

import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.greywolf.uplink.Uplink
import com.greywolf.uplink.UplinkActivity
import com.greywolf.uplink.UplinkMachine
import com.greywolf.uplink.UplinkState
import com.greywolf.uplink.UplinkText

/**
 * Bridge from the web UI (Settings > Updates, the Home banner) to the Uplink library.
 * JS: Uplink.getState(), check(), primary() (the one main button: check/download/cancel/install/allow),
 * setAutoCheck({on}), open() (Uplink's own full screen); event "state" on every change.
 */
@CapacitorPlugin(name = "Uplink")
class UplinkPlugin : Plugin() {
    private val listener: (UplinkState) -> Unit = { s -> notifyListeners("state", js(s), true) }

    override fun load() { if (Uplink.isInitialized) Uplink.addListener(listener) }
    override fun handleOnDestroy() { if (Uplink.isInitialized) Uplink.removeListener(listener) }

    @PluginMethod fun getState(call: PluginCall) = call.resolve(js(Uplink.state))

    @PluginMethod fun check(call: PluginCall) { Uplink.check(); call.resolve(js(Uplink.state)) }

    @PluginMethod fun primary(call: PluginCall) {
        val act = activity ?: return call.reject("no activity")
        act.runOnUiThread { Uplink.primary(act); call.resolve(js(Uplink.state)) }
    }

    @PluginMethod fun cancel(call: PluginCall) { Uplink.cancel(); call.resolve(js(Uplink.state)) }

    @PluginMethod fun setAutoCheck(call: PluginCall) {
        Uplink.autoCheck = call.getBoolean("on", true) ?: true
        call.resolve(js(Uplink.state))
    }

    @PluginMethod fun open(call: PluginCall) {
        val act = activity ?: return call.reject("no activity")
        act.runOnUiThread { UplinkActivity.open(act); call.resolve() }
    }

    private fun js(s: UplinkState): JSObject {
        val o = JSObject()
        val r = s.releaseOrNull
        o.put("kind", s::class.java.simpleName)
        o.put("hasUpdate", s.hasUpdate)
        o.put("busy", s.busy)
        o.put("action", UplinkMachine.primary(s).name)
        o.put("label", UplinkMachine.label(s))
        o.put("status", UplinkMachine.status(s, "Graphite", System.currentTimeMillis()))
        o.put("installedVersion", Uplink.installedVersionName)
        o.put("installedVersionCode", Uplink.installedVersionCode)
        o.put("lastCheckedAt", Uplink.lastCheckedAt)
        o.put("autoCheck", Uplink.autoCheck)
        o.put("name", UplinkText.NAME)
        if (s is UplinkState.Downloading) o.put("fraction", s.fraction.toDouble())
        if (r != null) {
            o.put("versionName", r.versionName)
            o.put("versionCode", r.versionCode)
            o.put("apkSize", r.apkSize)
            o.put("notes", JSArray(r.notes))
        }
        return o
    }
}
