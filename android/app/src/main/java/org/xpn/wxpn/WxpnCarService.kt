// Android Auto: the car's view of the app, what Listen offers on a tablet in
// the car's own screens.
//   - Two tabs. Listen: WXPN (with the show on the air), XPN2 and Homegrown,
//     each with its tile. Past shows: the episodes of the show on the air,
//     then every show's, newest first.
//   - Now Playing: the song, its album and the show, with a heart, skip keys
//     that change the station, and a key that follows the show. Its queue is
//     the songs that just played: choosing one saves it, or lets it go.
// Every choice goes to the app (CarBridge), which acts on it; what's playing
// and what the lists hold come back from the app (car.js).
//
// The phone's notification and lock-screen controls stay with the media
// session plugin; this session is only active while a car is connected.
//
// If the car starts the app with the phone app closed, the app is opened in
// the background so its audio can play. Android may block that on some
// phones; try it with the Desktop Head Unit before release.

package org.xpn.wxpn

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.support.v4.media.MediaBrowserCompat.MediaItem
import android.support.v4.media.MediaDescriptionCompat
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.media.MediaBrowserServiceCompat
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class WxpnCarService : MediaBrowserServiceCompat() {
    private lateinit var session: MediaSessionCompat

    /** Each station's tile (tools/car-art.mjs), for the list and before a song's artwork. */
    private fun resourceUri(id: Int): Uri = Uri.parse("android.resource://$packageName/$id")

    private fun tile(stationId: String): Bitmap? =
        BitmapFactory.decodeResource(resources, Stations.byId(stationId).tile)

    // The song's artwork, fetched off the main thread and kept for the song.
    private val fetcher = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var artUrl = ""
    private var art: Bitmap? = null

    override fun onCreate() {
        super.onCreate()
        session = MediaSessionCompat(this, "WxpnCar").apply {
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlayFromMediaId(mediaId: String?, extras: Bundle?) {
                    val id = mediaId ?: return
                    if (id.startsWith(EPISODE)) {
                        // Listed under the show and under every show's: one episode.
                        send("episode", mapOf("id" to id.removePrefix(EPISODE).substringAfter(':')))
                    } else {
                        send("play", mapOf("stationId" to id))
                    }
                }
                // Voice ("Hey Google, play XPN2 on WXPN"): the station named,
                // or with no station named, what the player bar has. Android
                // for Cars asks every media app to take voice searches.
                override fun onPlayFromSearch(query: String?, extras: Bundle?) {
                    val station = Stations.forSearch(query)
                    if (station == null) send("play")
                    else send("play", mapOf("stationId" to station.id))
                }
                override fun onPlay() = send("play")
                override fun onPause() = send("pause")
                override fun onStop() = send("pause")
                override fun onSkipToNext() = send("next")
                override fun onSkipToPrevious() = send("previous")
                override fun onSkipToQueueItem(id: Long) {
                    val songId = queueIds.entries.firstOrNull { it.value == id }?.key ?: return
                    CarBridge.send("heart", mapOf("id" to songId))
                }
                override fun onCustomAction(action: String?, extras: Bundle?) {
                    when (action) {
                        HEART -> CarBridge.send("heart")
                        FOLLOW -> CarBridge.screens.show?.let {
                            CarBridge.send("follow", mapOf("id" to it.id))
                        }
                    }
                }
            })
        }
        sessionToken = session.sessionToken
        CarBridge.onNowPlaying = { show(it) }
        CarBridge.onScreens = { showScreens(it) }
        shown = CarBridge.screens
        showQueue(shown)
        show(CarBridge.nowPlaying)
    }

    override fun onDestroy() {
        CarBridge.onNowPlaying = null
        CarBridge.onScreens = null
        fetcher.shutdownNow()
        session.release()
        super.onDestroy()
    }

    /** A choice in the car, to the app; opens the app first if it isn't running. */
    private fun send(action: String, detail: Map<String, String> = emptyMap()) {
        CarBridge.send(action, detail)
        if (CarBridge.onCommand == null) {
            startActivity(
                Intent(this, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION),
            )
        }
    }

    /** The lists as the car last had them. */
    private var shown = CarBridge.Screens()

    private fun showScreens(screens: CarBridge.Screens) {
        val before = shown
        shown = screens
        if (screens.onAir != before.onAir) notifyChildrenChanged(LISTEN)
        if (screens.show != before.show || screens.episodes != before.episodes ||
            screens.showEpisodes != before.showEpisodes
        ) {
            notifyChildrenChanged(PAST)
        }
        if (screens.recent != before.recent) showQueue(screens)
        show(CarBridge.nowPlaying)
    }

    // The car can send a selection just after the playlist changes. A row keeps
    // its number when it moves. Never reuse a departed song's number.
    private var nextQueueId = 1L
    private var queueIds = emptyMap<String, Long>()

    /** Recently played, as the queue behind Now Playing's own key. */
    private fun showQueue(screens: CarBridge.Screens) {
        queueIds = screens.recent.associate { song ->
            song.id to (queueIds[song.id] ?: nextQueueId++)
        }
        session.setQueueTitle("Recently played: choose to save")
        session.setQueue(
            screens.recent.map { song ->
                val detail = if (song.saved) "${song.detail} · Saved" else song.detail
                MediaSessionCompat.QueueItem(
                    describe("song:${song.id}", song.title, detail, song.artwork).build(),
                    queueIds.getValue(song.id),
                )
            },
        )
    }

    private fun show(now: CarBridge.NowPlaying) {
        // The song's artwork once it's here; the station's tile until then.
        if (now.artwork != artUrl) {
            artUrl = now.artwork
            art = null
            if (now.artwork.isNotEmpty() && !now.artwork.startsWith("https:")) {
                art = own(now.artwork)
            } else if (now.artwork.isNotEmpty()) {
                fetcher.execute {
                    val fetched = fetch(now.artwork) ?: return@execute
                    main.post {
                        if (artUrl != now.artwork) return@post
                        art = fetched
                        show(CarBridge.nowPlaying)
                    }
                }
            }
        }
        session.setMetadata(
            MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, now.stationId)
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, now.title)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, now.artist)
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, now.album)
                .putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, art ?: tile(now.stationId))
                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, -1) // live
                .build(),
        )
        val screens = CarBridge.screens
        val keys = PlaybackStateCompat.Builder()
        if (screens.canSave) {
            keys.addCustomAction(
                HEART,
                if (screens.saved) "Saved" else "Save",
                if (screens.saved) R.drawable.ic_car_heart_filled else R.drawable.ic_car_heart,
            )
        }
        screens.show?.let {
            keys.addCustomAction(
                FOLLOW,
                if (it.followed) "Following ${it.name}" else "Follow ${it.name}",
                if (it.followed) R.drawable.ic_car_check else R.drawable.ic_car_add,
            )
        }
        session.setPlaybackState(
            keys
                .setActions(
                    PlaybackStateCompat.ACTION_PLAY or PlaybackStateCompat.ACTION_PAUSE or
                        PlaybackStateCompat.ACTION_PLAY_PAUSE or PlaybackStateCompat.ACTION_STOP or
                        PlaybackStateCompat.ACTION_PLAY_FROM_MEDIA_ID or
                        PlaybackStateCompat.ACTION_PLAY_FROM_SEARCH or
                        PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
                        PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or
                        PlaybackStateCompat.ACTION_SKIP_TO_QUEUE_ITEM,
                )
                .setState(
                    if (now.playing) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED,
                    PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN,
                    1f,
                )
                .build(),
        )
    }

    // Any car (Android Auto) may browse. It draws the root's children as tabs,
    // so they are folders: a station of its own there wouldn't show.
    override fun onGetRoot(clientPackageName: String, clientUid: Int, rootHints: Bundle?): BrowserRoot {
        session.isActive = true
        CarBridge.send("browse")
        return BrowserRoot("root", null)
    }

    override fun onLoadChildren(parentId: String, result: Result<MutableList<MediaItem>>) {
        val screens = CarBridge.screens
        val items = when (parentId) {
            "root" -> listOf(
                folder(LISTEN, "Listen", R.drawable.ic_stat_wxpn),
                folder(PAST, "Past shows", R.drawable.ic_car_past),
            )
            LISTEN -> Stations.all.map { station ->
                val detail = if (station.id == "xpn") screens.onAir else ""
                MediaItem(
                    MediaDescriptionCompat.Builder()
                        .setMediaId(station.id)
                        .setTitle(station.label)
                        .setSubtitle(detail.ifEmpty { station.detail })
                        // By address, not as a picture: three 360px pictures in one
                        // list can pass Android's 1 MB limit on what one call carries.
                        .setIconUri(resourceUri(Stations.byId(station.id).tile))
                        .build(),
                    MediaItem.FLAG_PLAYABLE,
                )
            }
            // An episode can be in both groups, and an id only once in a list.
            PAST -> screens.showEpisodes.map { episode(it, "show", screens.show?.name ?: "") } +
                screens.episodes.map { episode(it, "all", "Latest episodes") }
            else -> emptyList()
        }
        result.sendResult(items.toMutableList())
    }

    private fun folder(id: String, title: String, icon: Int) =
        MediaItem(
            MediaDescriptionCompat.Builder()
                .setMediaId(id)
                .setTitle(title)
                .setIconUri(Uri.parse("android.resource://$packageName/$icon"))
                .build(),
            MediaItem.FLAG_BROWSABLE,
        )

    private fun episode(row: CarBridge.Row, group: String, heading: String) =
        MediaItem(
            describe("$EPISODE$group:${row.id}", row.title, row.detail, row.artwork)
                .setExtras(Bundle().apply { putString(GROUP_TITLE, heading) })
                .build(),
            MediaItem.FLAG_PLAYABLE,
        )

    private fun describe(id: String, title: String, detail: String, artwork: String) =
        MediaDescriptionCompat.Builder()
            .setMediaId(id)
            .setTitle(title)
            .setSubtitle(detail)
            .apply {
                if (artwork.isNotEmpty()) {
                    setIconUri(CarArtProvider.address(this@WxpnCarService, artwork))
                }
            }

    /** One of the app's own pictures, by its path in the build (public/). */
    private fun own(path: String): Bitmap? =
        try {
            assets.open("public/$path").use { BitmapFactory.decodeStream(it) }
        } catch (e: Exception) {
            null
        }

    /** An artwork address as a picture small enough for a car's screen. */
    private fun fetch(url: String): Bitmap? =
        try {
            val connection = URL(url).openConnection() as HttpURLConnection
            connection.connectTimeout = 10000
            connection.readTimeout = 10000
            connection.inputStream.use { stream ->
                BitmapFactory.decodeStream(stream)?.let { Bitmap.createScaledBitmap(it, 480, 480, true) }
            }
        } catch (e: Exception) {
            null
        }

    private companion object {
        const val LISTEN = "listen"
        const val PAST = "past"
        const val EPISODE = "episode:"
        const val HEART = "org.xpn.wxpn.HEART"
        const val FOLLOW = "org.xpn.wxpn.FOLLOW"

        /** Android Auto's heading over the rows that share it. */
        const val GROUP_TITLE = "android.media.browse.CONTENT_STYLE_GROUP_TITLE_HINT"
    }
}
