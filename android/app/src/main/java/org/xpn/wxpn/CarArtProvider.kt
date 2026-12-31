// The pictures in the car's lists (WxpnCarService): Android Auto loads them
// only from a content address, not from the web, so this fetches a song's cover
// the first time the car asks for it and keeps it in the cache. The app's own
// pictures come from the build (public/).
//
// Any app may ask, since the car's does; it only gives out the pictures the
// lists hold, so nothing else can be read or fetched through it.

package org.xpn.wxpn

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import java.io.File
import java.io.FileNotFoundException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

class CarArtProvider : ContentProvider() {
    companion object {
        /** What the lists hold: each picture's name here, and where it is. */
        private val listed = ConcurrentHashMap<String, String>()
        private const val KEPT = 100

        /** A picture's address for the car: https, or a path in public/. */
        fun address(context: Context, artwork: String): Uri {
            val name = MessageDigest.getInstance("SHA-256").digest(artwork.toByteArray())
                .joinToString("") { "%02x".format(it) }
            listed[name] = artwork
            return Uri.Builder()
                .scheme("content")
                .authority("${context.packageName}.carart")
                .appendPath(name)
                .build()
        }
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        val context = context ?: throw FileNotFoundException()
        val name = uri.lastPathSegment ?: throw FileNotFoundException()
        val artwork = listed[name] ?: throw FileNotFoundException()
        val folder = File(context.cacheDir, "car-art").apply { mkdirs() }
        val file = File(folder, name)
        if (!file.exists()) {
            // Whole before it has its name: two asks at once never read half.
            val part = File.createTempFile("part", null, folder)
            try {
                open(context, artwork).use { from -> part.outputStream().use { from.copyTo(it) } }
                if (!part.renameTo(file)) throw FileNotFoundException()
            } catch (e: Exception) {
                throw FileNotFoundException(e.message)
            } finally {
                part.delete()
            }
            folder.listFiles()?.sortedByDescending { it.lastModified() }?.drop(KEPT)
                ?.forEach { it.delete() }
        }
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    private fun open(context: Context, artwork: String) =
        if (artwork.startsWith("https:")) {
            (URL(artwork).openConnection() as HttpURLConnection).run {
                connectTimeout = 10000
                readTimeout = 10000
                inputStream
            }
        } else {
            context.assets.open("public/$artwork")
        }

    override fun onCreate() = true
    override fun getType(uri: Uri) = "image/*"
    override fun query(
        uri: Uri, projection: Array<String>?, selection: String?,
        selectionArgs: Array<String>?, sortOrder: String?,
    ): Cursor? = null
    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun update(
        uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<String>?,
    ) = 0
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<String>?) = 0
}
