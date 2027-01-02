// Google Cast on Android (the iPhone app has AirPlay): the web app asks for
// the device picker and sends the station; the Cast device plays the stream
// itself, so the phone can sleep. Google's Default Media Receiver plays the
// StreamGuys MP3 as it is, so there's no receiver app of our own.

package org.xpn.wxpn

import android.content.Context
import android.net.Uri
import androidx.mediarouter.app.MediaRouteChooserDialog
import androidx.mediarouter.app.MediaRouteControllerDialog
import androidx.mediarouter.media.MediaRouteSelector
import androidx.mediarouter.media.MediaRouter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.gms.cast.CastMediaControlIntent
import com.google.android.gms.cast.MediaInfo
import com.google.android.gms.cast.MediaLoadRequestData
import com.google.android.gms.cast.MediaMetadata
import com.google.android.gms.cast.MediaStatus
import com.google.android.gms.cast.framework.CastContext
import com.google.android.gms.cast.framework.CastOptions
import com.google.android.gms.cast.framework.CastSession
import com.google.android.gms.cast.framework.OptionsProvider
import com.google.android.gms.cast.framework.SessionManager
import com.google.android.gms.cast.framework.SessionManagerListener
import com.google.android.gms.cast.framework.SessionProvider
import com.google.android.gms.cast.framework.media.RemoteMediaClient
import com.google.android.gms.common.images.WebImage
import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import java.util.concurrent.Executors

/** Named in AndroidManifest.xml; Cast reads it once, at start. */
class CastOptionsProvider : OptionsProvider {
    override fun getCastOptions(context: Context): CastOptions =
        CastOptions.Builder()
            .setReceiverApplicationId(CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID)
            .build()

    override fun getAdditionalSessionProviders(context: Context): List<SessionProvider>? = null
}

@CapacitorPlugin(name = "Cast")
class CastPlugin : Plugin() {
    // Google Play services set Cast up, on a thread of its own, so the app
    // opens without waiting for them. Fails where there are none (some
    // tablets, Fire devices): no Cast.
    private lateinit var cast: Task<CastContext>

    // Events are kept until the page listens (the last argument, here and below).
    private val status = object : RemoteMediaClient.Callback() {
        override fun onStatusUpdated() {
            val state = client()?.playerState ?: return
            val playing = state == MediaStatus.PLAYER_STATE_PLAYING || state == MediaStatus.PLAYER_STATE_BUFFERING
            notifyListeners("status", JSObject().put("playing", playing), true)
        }
    }

    private val sessions = object : SessionManagerListener<CastSession> {
        override fun onSessionStarted(session: CastSession, sessionId: String) = connected(session)
        // After a gap in the Wi-Fi, or still on from before the app opened.
        override fun onSessionResumed(session: CastSession, wasSuspended: Boolean) = connected(session, resumed = true)
        override fun onSessionEnded(session: CastSession, error: Int) = ended()
        override fun onSessionStartFailed(session: CastSession, error: Int) = ended(failed = true)
        override fun onSessionStarting(session: CastSession) {}
        override fun onSessionEnding(session: CastSession) {}
        override fun onSessionResuming(session: CastSession, sessionId: String) {}
        override fun onSessionResumeFailed(session: CastSession, error: Int) {}
        override fun onSessionSuspended(session: CastSession, reason: Int) {}
    }

    override fun load() {
        cast = try {
            CastContext.getSharedInstance(context, Executors.newSingleThreadExecutor())
        } catch (e: Exception) {
            Tasks.forException(e)
        }
        cast.addOnSuccessListener {
            if (activity.isDestroyed) return@addOnSuccessListener
            it.sessionManager.addSessionManagerListener(sessions, CastSession::class.java)
            // The app was closed and opened again, and the device played on.
            val session = it.sessionManager.currentCastSession
            if (session?.isConnected == true) connected(session, resumed = true)
        }
    }

    // The Cast devices around, for the app's own list (OutputSheet.jsx), while
    // it is open. Main thread only, as MediaRouter is.
    private var looking = false
    private val castDevices: MediaRouteSelector = MediaRouteSelector.Builder()
        .addControlCategory(
            CastMediaControlIntent.categoryForCast(CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID)
        ).build()

    private val around = object : MediaRouter.Callback() {
        override fun onRouteAdded(router: MediaRouter, route: MediaRouter.RouteInfo) = sendRoutes()
        override fun onRouteRemoved(router: MediaRouter, route: MediaRouter.RouteInfo) = sendRoutes()
        override fun onRouteChanged(router: MediaRouter, route: MediaRouter.RouteInfo) = sendRoutes()
    }

    private fun routes() = MediaRouter.getInstance(context).routes
        .filter { !it.isDefault && it.isEnabled && it.matchesSelector(castDevices) }

    private fun sendRoutes() {
        val list = JSArray()
        for (route in routes()) {
            val tv = route.deviceType == MediaRouter.RouteInfo.DEVICE_TYPE_TV
            list.put(JSObject().put("id", route.id).put("name", route.name).put("tv", tv))
        }
        notifyListeners("routes", JSObject().put("routes", list), true)
    }

    private fun stopLooking() {
        if (looking) MediaRouter.getInstance(context).removeCallback(around)
        looking = false
    }

    /** Looks for Cast devices, telling "routes" of each change, until stopRoutes. */
    @PluginMethod
    fun findRoutes(call: PluginCall) {
        cast.addOnSuccessListener {
            activity.runOnUiThread {
                if (!looking) {
                    MediaRouter.getInstance(context)
                        .addCallback(castDevices, around, MediaRouter.CALLBACK_FLAG_REQUEST_DISCOVERY)
                }
                looking = true
                sendRoutes()
                call.resolve()
            }
        }.addOnFailureListener { call.reject("Cast isn't available on this device.") }
    }

    @PluginMethod
    fun stopRoutes(call: PluginCall) {
        activity.runOnUiThread {
            stopLooking()
            call.resolve()
        }
    }

    /** Connects to one of them; "session" says how it went. */
    @PluginMethod
    fun selectRoute(call: PluginCall) {
        val id = call.getString("id")
        activity.runOnUiThread {
            val route = routes().find { it.id == id } ?: return@runOnUiThread call.reject("It's gone")
            route.select()
            call.resolve()
        }
    }

    /** Stops the Cast device and gives the sound back to the phone. */
    @PluginMethod
    fun disconnect(call: PluginCall) {
        activity.runOnUiThread {
            manager()?.endCurrentSession(true)
            call.resolve()
        }
    }

    override fun handleOnDestroy() {
        stopLooking()
        // The session can outlive the activity (casting on after it closes):
        // it mustn't keep this plugin, and the page it talks to, alive.
        client()?.unregisterCallback(status)
        manager()?.removeSessionManagerListener(sessions, CastSession::class.java)
    }

    private fun manager(): SessionManager? = if (cast.isSuccessful) cast.result.sessionManager else null

    private fun client(): RemoteMediaClient? = manager()?.currentCastSession?.remoteMediaClient

    private fun connected(session: CastSession, resumed: Boolean = false) {
        val device = session.castDevice?.friendlyName ?: ""
        notifyListeners("session", JSObject().put("connected", true).put("resumed", resumed).put("device", device), true)
        val client = session.remoteMediaClient ?: return
        client.unregisterCallback(status) // Once only, however often it comes back.
        client.registerCallback(status)
        client.requestStatus()
    }

    private fun ended(failed: Boolean = false) =
        notifyListeners("session", JSObject().put("connected", false).put("failed", failed), true)

    /** The picker, or (once casting) the device's own sheet, to stop. */
    @PluginMethod
    fun prompt(call: PluginCall) {
        cast.addOnSuccessListener {
            if (it.sessionManager.currentCastSession?.isConnected == true) {
                MediaRouteControllerDialog(activity).show()
            } else {
                val chooser = MediaRouteChooserDialog(activity)
                it.mergedSelector?.let { castDevices -> chooser.routeSelector = castDevices }
                chooser.show()
            }
            call.resolve()
        }.addOnFailureListener { call.reject("Cast isn't available on this device.") }
    }

    /** Plays a stream on the Cast device: live, so no seek bar on the TV. */
    @PluginMethod
    fun load(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("No stream")
        val metadata = MediaMetadata(MediaMetadata.MEDIA_TYPE_MUSIC_TRACK).apply {
            putString(MediaMetadata.KEY_TITLE, call.getString("title") ?: "WXPN")
            putString(MediaMetadata.KEY_ARTIST, call.getString("subtitle") ?: "")
            call.getString("image")?.takeIf { it.startsWith("https://") }?.let { addImage(WebImage(Uri.parse(it))) }
        }
        val media = MediaInfo.Builder(url)
            .setStreamType(MediaInfo.STREAM_TYPE_LIVE)
            .setContentType("audio/mpeg")
            .setMetadata(metadata)
            .build()
        activity.runOnUiThread {
            val client = client() ?: return@runOnUiThread call.reject("Not casting")
            client.load(MediaLoadRequestData.Builder().setMediaInfo(media).setAutoplay(true).build())
            call.resolve()
        }
    }

    @PluginMethod
    fun pause(call: PluginCall) {
        activity.runOnUiThread {
            client()?.pause()
            call.resolve()
        }
    }
}
