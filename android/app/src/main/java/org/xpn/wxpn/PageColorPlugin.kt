// The strips Android keeps for the clock and for Back, Home and Recents, in
// the page's color (hooks/useAppearance.js, "PageColor"). Whether their
// icons are dark or light is up to Capacitor's own SystemBars. The page sets
// its color as soon as it is there, which also ends the launch screen.
//
// Registered in MainActivity.

package org.xpn.wxpn

import android.graphics.Color
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.view.ViewTreeObserver
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "PageColor")
class PageColorPlugin : Plugin() {
    private var pageIsThere = false

    /** Until the page has drawn: its color in the phone's theme, on the web
     *  view too, so nothing light flashes past in the dark. */
    override fun load() {
        val page = context.getColor(R.color.wxpn_page)
        bridge.webView.setBackgroundColor(page)
        paint(page)
        holdLaunchScreen()
    }

    // Android shows the launch screen (res/values/styles.xml) until the app
    // first draws. That waits for the page, so nothing empty comes between
    // the two, but never more than three seconds.
    private fun holdLaunchScreen() {
        val content = activity.findViewById<View>(android.R.id.content)
        val latest = SystemClock.uptimeMillis() + 3000
        content.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                if (!pageIsThere && SystemClock.uptimeMillis() < latest) return false
                content.viewTreeObserver.removeOnPreDrawListener(this)
                return true
            }
        })
    }

    /** Then the app's own theme, which can differ from the phone's. */
    @PluginMethod
    fun set(call: PluginCall) {
        val color = call.getString("color") ?: return call.reject("No color")
        activity.runOnUiThread {
            pageIsThere = true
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
