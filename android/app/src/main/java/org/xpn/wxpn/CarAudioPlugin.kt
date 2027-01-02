// CarPlay and Android Auto, Android side: the plugin the web app talks to
// (car.js, "CarAudio"). WxpnCarService (the car's view of the app) sends the
// listener's choices here; the app plays them, and tells the car what's on.
//
// Registered in MainActivity. Try it with Android Studio's Desktop Head Unit
// (see README › CarPlay and Android Auto).

package org.xpn.wxpn

import android.os.Handler
import android.os.Looper
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray

/**
 * Shared between the plugin (the app) and the service (the car). The car's
 * media session calls in on the main thread and the app's plugin calls on
 * Capacitor's own, so everything here runs on the main thread.
 */
object CarBridge {
    private val main = Handler(Looper.getMainLooper())

    /** Set while the web app is listening. */
    var onCommand: ((JSObject) -> Unit)? = null
        set(value) {
            field = value
            // Choices made in the car before the app was listening.
            main.post {
                val listener = onCommand ?: return@post
                val waiting = pending.values.toList()
                pending.clear()
                waiting.forEach(listener)
            }
        }
    /** The latest of each kind, in the order they were made. */
    private val pending = LinkedHashMap<String, JSObject>()

    fun command(action: String, stationId: String? = null) =
        send(action, if (stationId == null) emptyMap() else mapOf("stationId" to stationId))

    /** Any choice, with what it is about (car.js, carCommand). */
    fun send(action: String, detail: Map<String, String> = emptyMap()) {
        val cmd = JSObject().put("action", action)
        detail.forEach { (key, value) -> cmd.put(key, value) }
        main.post {
            val listener = onCommand
            if (listener != null) {
                listener(cmd)
            } else {
                pending.remove(action)
                pending[action] = cmd
            }
        }
    }

    /** What's playing, for the car; set by the app, read by the service. */
    data class NowPlaying(
        val stationId: String = "xpn",
        val playing: Boolean = false,
        val title: String = "WXPN",
        val artist: String = Stations.tagline,
        /** The line under the artist: the show and the station. */
        val album: String = "",
        /** The artwork (CarArt), or "" for the station's tile. */
        val artwork: String = "",
    )
    @Volatile var nowPlaying = NowPlaying()
        private set
    var onNowPlaying: ((NowPlaying) -> Unit)? = null

    fun setNowPlaying(value: NowPlaying) {
        nowPlaying = value
        // The service updates its media session, which belongs on main.
        main.post { onNowPlaying?.invoke(value) }
    }

    /** A row in one of the car's lists. */
    data class Row(
        val id: String,
        val title: String,
        val detail: String,
        val artwork: String,
        val saved: Boolean,
    )

    /** WXPN's show on the air. */
    data class Show(val id: String, val name: String, val followed: Boolean)

    /** What the car's lists and keys show, as car.js sends it (carScreens). */
    data class Screens(
        val onAir: String = "",
        val canSave: Boolean = false,
        val saved: Boolean = false,
        val recentTitle: String = "",
        val recent: List<Row> = emptyList(),
        val show: Show? = null,
        val showEpisodes: List<Row> = emptyList(),
        val episodes: List<Row> = emptyList(),
    )
    @Volatile var screens = Screens()
        private set
    var onScreens: ((Screens) -> Unit)? = null

    fun setScreens(value: Screens) {
        screens = value
        main.post { onScreens?.invoke(value) }
    }
}

@CapacitorPlugin(name = "CarAudio")
class CarAudioPlugin : Plugin() {
    // This activity's own listener: when Android makes a new activity before
    // the old one is destroyed, the old one must not clear the new listener.
    private val commandListener: (JSObject) -> Unit = { cmd -> notifyListeners("command", cmd, true) }

    override fun load() {
        CarBridge.onCommand = commandListener
    }

    override fun handleOnDestroy() {
        if (CarBridge.onCommand === commandListener) CarBridge.onCommand = null
    }

    @PluginMethod
    fun setNowPlaying(call: PluginCall) {
        CarBridge.setNowPlaying(
            CarBridge.NowPlaying(
                stationId = call.getString("stationId") ?: "xpn",
                playing = call.getBoolean("playing") ?: false,
                title = call.getString("title") ?: "WXPN",
                artist = call.getString("artist") ?: "",
                album = call.getString("album") ?: "",
                artwork = call.getString("artwork") ?: "",
            ),
        )
        call.resolve()
    }

    @PluginMethod
    fun setScreens(call: PluginCall) {
        val data = call.data
        CarBridge.setScreens(
            CarBridge.Screens(
                onAir = data.optString("onAir"),
                canSave = data.optBoolean("canSave"),
                saved = data.optBoolean("saved"),
                recentTitle = data.optString("recentTitle"),
                recent = rows(data.optJSONArray("recent")),
                show = data.optJSONObject("show")?.let {
                    CarBridge.Show(it.optString("id"), it.optString("name"), it.optBoolean("followed"))
                },
                showEpisodes = rows(data.optJSONArray("showEpisodes")),
                episodes = rows(data.optJSONArray("episodes")),
            ),
        )
        call.resolve()
    }

    private fun rows(list: JSONArray?): List<CarBridge.Row> =
        (0 until (list?.length() ?: 0)).mapNotNull { i ->
            list?.optJSONObject(i)?.let {
                CarBridge.Row(
                    id = it.optString("id"),
                    title = it.optString("title"),
                    detail = it.optString("detail"),
                    artwork = it.optString("artwork"),
                    saved = it.optBoolean("saved"),
                )
            }
        }
}
