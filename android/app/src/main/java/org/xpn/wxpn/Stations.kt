// The streams, as the app's tabs name them (streams.js), for the car and the
// home screen widget: one list, so the two never disagree.
package org.xpn.wxpn

object Stations {
    data class Station(val id: String, val label: String, val detail: String, val tile: Int)

    val all = listOf(
        Station("xpn", "WXPN", "88.5 FM · Public Radio", R.drawable.car_xpn),
        Station("xpn2", "XPN2", "XPoNential Radio", R.drawable.car_xpn2),
        Station("homegrown", "Homegrown", "Philadelphia’s local music", R.drawable.car_homegrown),
    )

    /** The line shown when nothing more is known. */
    val tagline = all[0].detail

    fun byId(id: String): Station = all.firstOrNull { it.id == id } ?: all[0]

    /**
     * The station a voice search names ("XPN 2", "ex pee en two", "homegrown"),
     * or null when it names none (an empty search means "play something").
     */
    private val XPN2_SPOKEN = Regex("xpn ?(2|two)|(ex|x) ?p ?(ee|e)? ?(en|n) ?(2|two)|ponential")

    fun forSearch(query: String?): Station? {
        val words = query.orEmpty().lowercase().replace(Regex("[^a-z0-9]+"), " ")
        val squashed = words.replace(" ", "")
        return when {
            squashed.isEmpty() -> null
            "homegrown" in squashed || "home grown" in words -> byId("homegrown")
            XPN2_SPOKEN.containsMatchIn(words) -> byId("xpn2")
            "xpn" in squashed || "885" in squashed || "88 5" in words -> byId("xpn")
            else -> null
        }
    }
}
