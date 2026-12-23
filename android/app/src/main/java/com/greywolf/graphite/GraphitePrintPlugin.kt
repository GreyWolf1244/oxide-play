package com.greywolf.graphite

import android.content.Context
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintManager
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Print / Save as PDF on Android. window.print() does nothing in a WebView, so the web app lays the pages out in
 * #print-root (exactly as for the browser's print) and calls GraphitePrint.print(): Android's print dialog prints the
 * WebView with its print stylesheet. "Save as PDF" is one of the printers in that dialog.
 * Resolves when the dialog is done (printed, saved or cancelled), so the web app can then remove the print layout.
 */
@CapacitorPlugin(name = "GraphitePrint")
class GraphitePrintPlugin : Plugin() {
    @PluginMethod fun print(call: PluginCall) {
        val name = call.getString("name") ?: "Graphite"
        val paper = call.getString("paper") ?: "letter"
        val landscape = call.getBoolean("landscape", false) ?: false
        val act = activity ?: return call.reject("no activity")
        act.runOnUiThread {
            try {
                val pm = act.getSystemService(Context.PRINT_SERVICE) as PrintManager
                val inner = bridge.webView.createPrintDocumentAdapter(name)
                val adapter = object : PrintDocumentAdapter() {
                    override fun onStart() = inner.onStart()
                    override fun onLayout(old: PrintAttributes?, new: PrintAttributes?, cs: CancellationSignal?, cb: LayoutResultCallback?, extras: Bundle?) =
                        inner.onLayout(old, new, cs, cb, extras)
                    override fun onWrite(pages: Array<out PageRange>?, dest: ParcelFileDescriptor?, cs: CancellationSignal?, cb: WriteResultCallback?) =
                        inner.onWrite(pages, dest, cs, cb)
                    override fun onFinish() { inner.onFinish(); call.resolve() }
                }
                var media = when (paper) {
                    "a4" -> PrintAttributes.MediaSize.ISO_A4
                    "a5" -> PrintAttributes.MediaSize.ISO_A5
                    "legal" -> PrintAttributes.MediaSize.NA_LEGAL
                    else -> PrintAttributes.MediaSize.NA_LETTER
                }
                media = if (landscape) media.asLandscape() else media.asPortrait()
                val attrs = PrintAttributes.Builder()
                    .setMediaSize(media)
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build()
                pm.print(name, adapter, attrs)
            } catch (e: Exception) {
                call.reject(e.message ?: "print failed", e)
            }
        }
    }
}
