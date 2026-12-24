// The strips Android keeps for the clock and for Back, Home and Recents, in
// the page's color (hooks/useAppearance.js, "PageColor"). Whether their
// icons are dark or light is up to Capacitor's own SystemBars.
//
// Registered in MainActivity.

package org.xpn.wxpn

import android.graphics.Color
import android.os.Build
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "PageColor")
class PageColorPlugin : Plugin() {
    /** Until the page has drawn: its color in the phone's theme, on the web
     *  view too, so nothing light flashes past in the dark. */
    override fun load() {
        val page = context.getColor(R.color.wxpn_page)
        bridge.webView.setBackgroundColor(page)
        paint(page)
    }

    /** Then the app's own theme, which can differ from the phone's. */
    @PluginMethod
    fun set(call: PluginCall) {
        val color = call.getString("color") ?: return call.reject("No color")
        activity.runOnUiThread {
            paint(Color.parseColor(color))
            call.resolve()
        }
    }

    // Android 15 and later draw the page behind both strips, and use this
    // color only under the three keys.
    @Suppress("DEPRECATION")
    private fun paint(color: Int) {
        activity.window.statusBarColor = color
        // Android 7 has only light keys, so theirs stays black.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            activity.window.navigationBarColor = color
        }
    }
}
