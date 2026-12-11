// The home screen widget, iOS side: a block with the streams (the one
// you're listening to marked), the song's artwork, title and artist, the
// show on the air, and a play key. What it shows comes from the app
// (HomeWidgetPlugin.swift, widget.js) through the app group. A tap on it
// opens the app; the play key opens it and plays or pauses, and a stream's
// name opens it playing that stream (SceneDelegate hands both to the web
// app as the car's commands).
//
// Small: the cover, the song over its foot. Medium: the cover beside one
// line of what's on, the song and play. Large: the cover across the top,
// then the same, and the streams. The larger two sit on the cover blurred.

import SwiftUI
import WidgetKit

// The stations and the names shared with the app: Shared.swift, compiled
// into this extension too.

struct NowPlaying {
    var stationId = "xpn"
    var station = "WXPN"
    var title = "WXPN"
    var artist = Stations.tagline
    var show = ""
    var playing = false
    var canSave = false
    var saved = false
    var artwork = ""
    var art: UIImage?
    /// The song's colors (from its artwork, worked out by the app), or nil.
    /// The song's deep color (the app's dark wash, from its artwork), in
    /// either theme: the widget is the cover, darkened, under white words.
    var darkWash: Color?

    static func load() -> NowPlaying {
        var now = NowPlaying()
        guard let saved = UserDefaults(suiteName: WidgetShared.group)?.dictionary(forKey: WidgetShared.key) else {
            return now
        }
        now.stationId = saved["stationId"] as? String ?? ""
        now.station = saved["station"] as? String ?? now.station
        now.title = saved["title"] as? String ?? now.title
        now.artist = saved["artist"] as? String ?? ""
        now.show = saved["show"] as? String ?? ""
        now.playing = saved["playing"] as? Bool ?? false
        now.canSave = saved["canSave"] as? Bool ?? false
        now.saved = saved["saved"] as? Bool ?? false
        now.artwork = saved["artwork"] as? String ?? ""
        now.darkWash = Color.pair(saved["washDark"] as? String, saved["washDark"] as? String)
        if let url = FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: WidgetShared.group)?
            .appendingPathComponent(WidgetShared.artFile)
        {
            now.art = UIImage(contentsOfFile: url.path)
        }
        return now
    }

    /// For the widget gallery.
    static let sample = NowPlaying(
        stationId: "xpn", station: "WXPN", title: "Motion Sickness",
        artist: "Phoebe Bridgers", show: "World Cafe", playing: true, canSave: true)
}

struct Entry: TimelineEntry {
    let date: Date
    let now: NowPlaying
}

/// Redrawn when the app says so (WidgetCenter), never on a timer.
struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), now: .sample) }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry(date: Date(), now: context.isPreview ? .sample : .load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        completion(Timeline(entries: [Entry(date: Date(), now: .load())], policy: .never))
    }
}

/// The app's colors (styles/base.css), light and dark.
extension Color {
    static func app(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(
                red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
        })
    }
    /// A color for each theme from the app's "#rrggbb" pair, or nil if
    /// either is missing.
    static func pair(_ light: String?, _ dark: String?) -> Color? {
        func value(_ hex: String?) -> UInt32? {
            guard let hex, hex.count == 7, hex.hasPrefix("#") else { return nil }
            return UInt32(hex.dropFirst(), radix: 16)
        }
        guard let l = value(light), let d = value(dark) else { return nil }
        return app(l, d)
    }
    /// Under the words where the song has no color of its own.
    static let shade = Color(red: 0x1B / 255, green: 0x1B / 255, blue: 0x1B / 255)
    /// Behind the larger widgets before a cover arrives: the station's
    /// orange, deepened so white words read on it.
    static let ember = Color(red: 0x3D / 255, green: 0x1F / 255, blue: 0x14 / 255)
    /// Words on the cover: white, and white a little faded.
    static let ink = Color.white
    static let muted = Color.white.opacity(0.72)
    static let station = Color(red: 0xEF / 255, green: 0x71 / 255, blue: 0x49 / 255)
}

/// The song's artwork, or the station's own tile before one is known.
struct Artwork: View {
    let image: UIImage?
    var body: some View {
        if let image {
            Image(uiImage: image).resizable().aspectRatio(contentMode: .fill)
        } else {
            ZStack {
                Color.station
                Text("wxpn")
                    .font(.system(size: 30, weight: .heavy))
                    .tracking(-1.5)
                    .foregroundColor(.white)
            }
        }
    }
}

/// The streams (the large widget): the one playing bold and underlined; a
/// tap on another opens the app playing it.
struct StationSwitcher: View {
    let now: NowPlaying
    var body: some View {
        HStack(spacing: 14) {
            ForEach(Stations.all, id: \.id) { station in
                let (id, label) = (station.id, station.label)
                let on = id == now.stationId
                Link(destination: WidgetShared.play(id)) {
                    Text(label)
                        .font(.system(size: 13, weight: on ? .bold : .regular))
                        .underline(on, color: .ink)
                        .foregroundColor(on ? .ink : .muted)
                }
                .accessibilityLabel(on ? "\(label), playing" : "Play \(label)")
            }
        }
        .lineLimit(1)
    }
}

/// Play or pause, as music widgets draw it: a white disc, the glyph in the
/// cover's own deep color. It opens the app, which plays or pauses.
/// The keys' backing: grey glass over the cover, with a faint light rim.
struct Glass: View {
    var strength = 0.18
    var body: some View {
        Circle().fill(Color.white.opacity(strength))
            .overlay(Circle().strokeBorder(Color.white.opacity(0.28), lineWidth: 0.6))
    }
}

struct PlayKey: View {
    let now: NowPlaying
    var body: some View {
        Link(destination: WidgetShared.toggle) {
            Image(systemName: now.playing ? "pause.fill" : "play.fill")
                .font(.system(size: 17, weight: .bold))
                .foregroundColor(.white)
                .frame(width: 42, height: 42)
                .background(Glass(strength: 0.3)) // a touch brighter: the main key
        }
        .accessibilityLabel(now.playing ? "Pause \(now.station)" : "Play \(now.station)")
    }
}

/// The heart, beside play: the song into Favorites. Like play, it opens the
/// app, which saves it; filled once saved.
struct HeartKey: View {
    let now: NowPlaying
    var body: some View {
        Link(destination: WidgetShared.save(title: now.title, artist: now.artist, artwork: now.artwork)) {
            Image(systemName: now.saved ? "heart.fill" : "heart")
                .font(.system(size: 17, weight: .semibold))
                .foregroundColor(.white)
                .frame(width: 42, height: 42)
                .background(Glass())
        }
        .accessibilityLabel(now.saved ? "\(now.title), in Favorites" : "Save \(now.title) to Favorites")
    }
}

/// Share, beside the heart: the song, from the app's share sheet.
struct ShareKey: View {
    let now: NowPlaying
    var body: some View {
        Link(destination: WidgetShared.share(title: now.title, artist: now.artist, station: now.station)) {
            Image(systemName: "square.and.arrow.up")
                .font(.system(size: 16, weight: .semibold))
                .foregroundColor(.white)
                .offset(y: -1) // the glyph's arrow sits high; this centers its box
                .frame(width: 42, height: 42)
                .background(Glass())
        }
        .accessibilityLabel("Share \(now.title)")
    }
}

/// Play, then the heart and share when there's a song.
struct Keys: View {
    let now: NowPlaying
    var body: some View {
        HStack(spacing: 10) {
            PlayKey(now: now)
            if now.canSave {
                HeartKey(now: now)
                ShareKey(now: now)
            }
        }
    }
}

/// One quiet line above the song: what's on, as a radio says it.
struct OnAir: View {
    let now: NowPlaying
    var body: some View {
        Text(now.show.isEmpty ? now.station : "\(now.station) · \(now.show)")
            .font(.system(size: 12, weight: .medium))
            .foregroundColor(.muted)
            .lineLimit(1)
    }
}

struct Song: View {
    let now: NowPlaying
    var titleSize: CGFloat = 17
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(now.title)
                .font(.system(size: titleSize, weight: .bold))
                .foregroundColor(.ink)
                .lineLimit(2)
            if !now.artist.isEmpty {
                Text(now.artist).font(.system(size: 14)).foregroundColor(.muted).lineLimit(1)
            }
        }
    }
}

struct WidgetView: View {
    @Environment(\.widgetFamily) var family
    let now: NowPlaying

    var body: some View {
        content
            .widgetURL(WidgetShared.open)
            .appBackground(family == .systemSmall ? .art(now) : .blurred(now))
    }

    @ViewBuilder var content: some View {
        switch family {
        case .systemSmall:
            // The artwork is the widget (its background, below); the song
            // sits at its foot, in white, over a fade into the song's own
            // dark color. Too narrow for the streams: the stream's name.
            VStack(alignment: .leading, spacing: 1) {
                Spacer(minLength: 0)
                Text(now.title)
                    .font(.system(size: 15, weight: .bold))
                    .lineLimit(2)
                Text(now.artist.isEmpty ? now.station : now.artist)
                    .font(.system(size: 12))
                    .opacity(0.85)
                    .lineLimit(1)
            }
            .foregroundColor(.white)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
        case .systemLarge:
            VStack(alignment: .leading, spacing: 12) {
                Artwork(image: now.art)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                HStack(alignment: .center) {
                    VStack(alignment: .leading, spacing: 6) {
                        OnAir(now: now)
                        Song(now: now, titleSize: 20)
                    }
                    Spacer(minLength: 12)
                    Keys(now: now)
                }
                // Room here for the other streams, a tap on one playing it.
                StationSwitcher(now: now)
            }
        default:
            HStack(spacing: 14) {
                Artwork(image: now.art)
                    .aspectRatio(1, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .shadow(color: .black.opacity(0.18), radius: 6, y: 2)
                // As music widgets keep it: what's on and the song at the
                // cover's top, play and the heart at its foot, so the words and
                // keys span the cover's height with nothing left over.
                VStack(alignment: .leading, spacing: 3) {
                    OnAir(now: now)
                    Song(now: now)
                    Spacer(minLength: 8)
                    Keys(now: now)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

/// Behind the widget: on the small one, the cover itself; on the larger
/// ones, the cover blurred into a field of its own colors, with the sharp
/// cover beside the words.
enum Backdrop {
    case art(NowPlaying)
    case blurred(NowPlaying)
}

struct BackdropView: View {
    let backdrop: Backdrop
    var body: some View {
        switch backdrop {
        case .blurred(let now):
            ZStack {
                if let art = now.art {
                    Image(uiImage: art).resizable().aspectRatio(contentMode: .fill)
                        .blur(radius: 28).scaleEffect(1.4).saturation(1.5)
                } else {
                    Color.ember
                }
                // The cover's deep color over it, enough for white words (checked
                // on pale covers too), deepest at the foot, where the show sits.
                LinearGradient(
                    colors: [(now.darkWash ?? .shade).opacity(0.42), (now.darkWash ?? .shade).opacity(0.7)],
                    startPoint: .top, endPoint: .bottom
                )
            }
        case .art(let now):
            ZStack(alignment: .bottom) {
                if now.art != nil {
                    Artwork(image: now.art)
                } else {
                    // No cover yet: the station's tile, its name clear of the song's.
                    ZStack(alignment: .topLeading) {
                        Color.station
                        Text("wxpn")
                            .font(.system(size: 22, weight: .heavy))
                            .tracking(-1)
                            .foregroundColor(.white)
                            .padding(16)
                    }
                }
                // White words keep 4.5:1 on the fade's lower half: the
                // song's dark wash, or near black, at full strength there.
                let shade = now.darkWash ?? .shade
                LinearGradient(
                    colors: [.clear, shade.opacity(0.75), shade], startPoint: .top, endPoint: .bottom
                )
                .frame(height: 86)
            }
        }
    }
}

private extension View {
    @ViewBuilder func appBackground(_ backdrop: Backdrop) -> some View {
        if #available(iOS 17.0, *) {
            containerBackground(for: .widget) { BackdropView(backdrop: backdrop) }
        } else {
            padding().background(BackdropView(backdrop: backdrop))
        }
    }
}

@main
struct WXPNWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "WXPNNowPlaying", provider: Provider()) { entry in
            WidgetView(now: entry.now)
        }
        .configurationDisplayName("WXPN")
        .description("What's playing on WXPN, XPN2 or Homegrown, with play.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
