// The app's icon in the coloring chosen in Settings (icon-choice.js,
// "AppIcon"). To Android each one is a way into the app of its own (the
// activity-aliases in AndroidManifest.xml, .Icon_<id>), and only the chosen
// one is on.
//
// Android closes the window that was opened from an icon as that icon is
// turned off, and the radio plays in it. So the choice is kept, and the change
// is made as the listener leaves the app with nothing playing, or closes it.
//
// Registered in MainActivity.

package org.xpn.wxpn

import android.app.ActivityManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "AppIcon")
class AppIconPlugin : Plugin() {
    private companion object {
        const val PREFS = "wxpn_icon"
        const val CHOICE = "icon"

        /** The app's own first; the ids are app-icons.js's. */
        val ICONS = listOf(
            "maroon", "teal", "black", "orange", "pride", "philly", "birds", "gold",
        )
    }

    private val prefs get() = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun chosen() = prefs.getString(CHOICE, null)?.takeIf { it in ICONS } ?: ICONS.first()

    /** The icon's id, or "" for the app's own. */
    @PluginMethod
    fun get(call: PluginCall) {
        val icon = chosen()
        call.resolve(JSObject().put("icon", if (icon == ICONS.first()) "" else icon))
    }

    /** `icon` is an id, or "" for the app's own. */
    @PluginMethod
    fun set(call: PluginCall) {
        val icon = call.getString("icon").orEmpty().ifEmpty { ICONS.first() }
        if (icon !in ICONS) return call.reject("No such icon")
        prefs.edit().putString(CHOICE, icon).apply()
        call.resolve()
    }

    override fun handleOnStop() {
        if (!CarBridge.nowPlaying.playing && !pageOverIt()) change()
    }

    override fun handleOnDestroy() {
        // Closed by the listener, not Android making it again.
        if (activity?.isFinishing == true) change()
    }

    /** A web page the app opened over itself, such as Spotify's sign-in: it
     *  comes back here. */
    private fun pageOverIt() =
        context.getSystemService(ActivityManager::class.java).appTasks.any {
            // (Android throws for a task that has just gone.)
            runCatching { it.taskInfo.numActivities > 1 }.getOrDefault(false)
        }

    private fun change() {
        val icon = chosen()
        // The new one before the old one goes, so there is always a way in.
        turn(icon, true)
        ICONS.filter { it != icon }.forEach { turn(it, false) }
    }

    private fun turn(icon: String, on: Boolean) {
        val packages = context.packageManager
        val alias = ComponentName(context, "org.xpn.wxpn.Icon_$icon")
        val isOn = when (packages.getComponentEnabledSetting(alias)) {
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
            PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> icon == ICONS.first()
            else -> false
        }
        if (isOn == on) return
        packages.setComponentEnabledSetting(
            alias,
            if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
            else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP,
        )
    }
}
