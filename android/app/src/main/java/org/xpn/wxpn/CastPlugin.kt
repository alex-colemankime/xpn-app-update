// Google Cast on Android (the iPhone app has AirPlay): the web app asks for
// the device picker and sends the station; the Cast device plays the stream
// itself, so the phone can sleep. Google's Default Media Receiver plays the
// StreamGuys MP3 as it is, so there's no receiver app of our own.

package org.xpn.wxpn

import android.content.Context
import android.net.Uri
import androidx.mediarouter.app.MediaRouteChooserDialog
import androidx.mediarouter.app.MediaRouteControllerDialog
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
import com.google.android.gms.cast.framework.SessionManagerListener
import com.google.android.gms.cast.framework.SessionProvider
import com.google.android.gms.cast.framework.media.RemoteMediaClient
import com.google.android.gms.common.images.WebImage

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
    // Null without Google Play services (some tablets, Fire devices): no Cast.
    private var cast: CastContext? = null

    private val status = object : RemoteMediaClient.Callback() {
        override fun onStatusUpdated() {
            val state = client()?.playerState ?: return
            val playing = state == MediaStatus.PLAYER_STATE_PLAYING || state == MediaStatus.PLAYER_STATE_BUFFERING
            notifyListeners("status", JSObject().put("playing", playing))
        }
    }

    private val sessions = object : SessionManagerListener<CastSession> {
        override fun onSessionStarted(session: CastSession, sessionId: String) = connected(session)
        override fun onSessionResumed(session: CastSession, wasSuspended: Boolean) = connected(session)
        override fun onSessionEnded(session: CastSession, error: Int) = ended()
        override fun onSessionStartFailed(session: CastSession, error: Int) = ended()
        override fun onSessionStarting(session: CastSession) {}
        override fun onSessionEnding(session: CastSession) {}
        override fun onSessionResuming(session: CastSession, sessionId: String) {}
        override fun onSessionResumeFailed(session: CastSession, error: Int) {}
        override fun onSessionSuspended(session: CastSession, reason: Int) {}
    }

    override fun load() {
        cast = try {
            CastContext.getSharedInstance(context)
        } catch (e: Exception) {
            null
        }
        cast?.sessionManager?.addSessionManagerListener(sessions, CastSession::class.java)
    }

    override fun handleOnDestroy() {
        cast?.sessionManager?.removeSessionManagerListener(sessions, CastSession::class.java)
    }

    private fun client(): RemoteMediaClient? = cast?.sessionManager?.currentCastSession?.remoteMediaClient

    private fun connected(session: CastSession) {
        session.remoteMediaClient?.registerCallback(status)
        notifyListeners("session", JSObject().put("connected", true).put("device", session.castDevice?.friendlyName ?: ""), true)
    }

    private fun ended() = notifyListeners("session", JSObject().put("connected", false), true)

    @PluginMethod
    fun isAvailable(call: PluginCall) {
        val session = cast?.sessionManager?.currentCastSession
        call.resolve(
            JSObject().put("available", cast != null)
                .put("connected", session?.isConnected == true)
                .put("device", session?.castDevice?.friendlyName ?: ""),
        )
    }

    /** The picker, or (once casting) the device's own sheet, to stop. */
    @PluginMethod
    fun prompt(call: PluginCall) {
        val cast = cast ?: return call.reject("Cast isn't available on this device.")
        activity.runOnUiThread {
            if (cast.sessionManager.currentCastSession?.isConnected == true) {
                MediaRouteControllerDialog(activity).show()
            } else {
                MediaRouteChooserDialog(activity).apply { routeSelector = cast.mergedSelector!! }.show()
            }
            call.resolve()
        }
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

    @PluginMethod
    fun play(call: PluginCall) {
        activity.runOnUiThread {
            client()?.play()
            call.resolve()
        }
    }
}
