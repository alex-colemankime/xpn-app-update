# Optional YouTube collections in Watch

The app can read the latest public, embeddable uploads from both station channels
alongside its existing Brightcove collections. The YouTube shelves are distinct
because matching titles across two providers is not reliable enough to collapse
different edits or performances. IDs are provider-specific (`yt:<id>`); saved
videos keep those IDs.

The station needs one Google Cloud project with YouTube Data API v3 enabled,
and a server-only API key restricted to that API. No listener or channel-owner
OAuth is required for public uploads. The station should verify the channel IDs,
then configure a scheduled job on its existing server:

```sh
YOUTUBE_API_KEY=... node tools/fetch-youtube-videos.mjs /path/to/youtube-videos.json
```

Optionally set `YOUTUBE_WORLD_CAFE_CHANNEL` and `YOUTUBE_WXPN_CHANNEL` to exact
channel IDs rather than the default handles. The script reads at most 50 uploads
per channel, checks video ownership and current public/embeddable availability,
omits live/upcoming or age/region-restricted videos and atomically replaces the
output only if both channels refreshed. It downloads no media. The app rejects
feeds older than seven days. Schedule at least daily and alert on job failure.
Serve the resulting JSON over HTTPS with CORS for the web preview and configure
`VITE_YOUTUBE_VIDEOS_URL` to that URL at build time. For GitHub builds, add it
as a repository Actions variable (not a secret) with that exact name: the
Release, Native apps and Deploy preview workflows pass it to Vite. Leave blank
to keep the existing app behavior. The API key belongs only on the feed
generator server, never in GitHub's Vite variables, the feed or app bundle.
CI and automated browser fixtures do not use the live metadata endpoint.

The app uses the official YouTube player for the actual playback, not media
URLs, and a browser fallback remains necessary for some devices/videos.
Review YouTube's terms, rate limits and data-retention requirements before
enabling. Test on real iPhone/Android hardware before shipping. No live API
credentials or live playback were tested in this branch.

## iPhone playback spike

The iOS Watch page opens a native `WKWebView` through `YouTubePlayerPlugin`,
using the installed bundle identifier as the explicit HTTP Referer, following
[Google's embedded-player client identification requirements](https://developers.google.com/youtube/terms/required-minimum-functionality).
The app retains its Watch information, saved state, and Up next list underneath.
The official player has its own visible controls and the native header provides
Done and Open YouTube. No automatic audio playback or hidden player is used.

This is a native feasibility spike, not proof of iPhone delivery: the browser
tests exercise the route and native bridge with a silent fixture; device tests
must verify the actual player, external fallback, audio handoff, orientation,
background behavior and unavailable videos. The release needs a station-owned
metadata endpoint and a restricted, server-side YouTube Data API key before
public channel shelves are enabled. Retain the Brightcove library throughout.

## Videos within articles

Story embeds use the same native player on iOS (falling back to the browser
if the native plugin cannot open), and the official inline player on the web.
The story renderer recognizes the ordinary iframe, lazy iframe attributes,
Elementor `youtube_url`, Gutenberg embed wrappers, standalone YouTube URLs
and `lite-youtube`, including embedded YouTube playlists. It preserves a valid playback timestamp. Only one story
video can open at a time, the station audio pauses while it plays, and a
separate Open in YouTube link remains available for videos that cannot embed.
This doesn't require the Watch metadata feed or API key. An audit of 40 recent
public WXPN post records found 12 with YouTube references, including standard
iframes, Elementor settings, Gutenberg blocks and an embedded playlist. Offline
replay of those 12 stories rendered all 63 distinct video/playlist references
identified across the posts. Only HTML metadata was read; no media played.
