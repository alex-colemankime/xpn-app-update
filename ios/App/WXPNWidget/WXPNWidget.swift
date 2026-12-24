// The home screen widget, iOS side: a block with the streams (the one
// you're listening to marked), the song's artwork, title and artist, the
// show on the air, and a play key. What it shows comes from the app
// (HomeWidgetPlugin.swift, widget.js) through the app group. A tap on it
// opens the app; the play key opens it and plays or pauses, and a stream's
// name opens it playing that stream (SceneDelegate hands both to the web
// app as the car's commands).
//
// Small: the cover, WXPN's logo and the song over its foot. Medium: the
// cover beside one line of what's on, after the logo, the song and play.
// Large: the cover across the top, then the same, and the streams. The
// larger two sit on the cover blurred.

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
    /// The song's deep color (from its artwork, worked out by the app), or
    /// nil, in either theme: the widget is the cover, darkened, under white
    /// words.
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
        now.darkWash = Color.hex(saved["washDark"] as? String)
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

extension Color {
    /// A color from the app's "#rrggbb", or nil when there's none.
    static func hex(_ value: String?) -> Color? {
        guard let value, value.count == 7, value.hasPrefix("#"),
            let rgb = UInt32(value.dropFirst(), radix: 16)
        else { return nil }
        return Color(
            red: Double((rgb >> 16) & 0xFF) / 255, green: Double((rgb >> 8) & 0xFF) / 255,
            blue: Double(rgb & 0xFF) / 255)
    }
    /// Under the words where the song has no color of its own.
    static let shade = Color(red: 0x1B / 255, green: 0x1B / 255, blue: 0x1B / 255)
    /// Behind the larger widgets before a cover arrives: the station's
    /// orange, deepened so white words read on it.
    static let ember = Color(red: 0x3C / 255, green: 0x20 / 255, blue: 0x10 / 255)
    /// Words on the cover: white, and white a little faded.
    static let ink = Color.white
    static let muted = Color.white.opacity(0.72)
    static let station = Color(red: 0xEA / 255, green: 0x74 / 255, blue: 0x21 / 255)
}

/// WXPN's own logo (Assets.xcassets, from tools/logo-assets.mjs), white, its
/// w a step fainter. The station's tile carries it until there's a cover, and
/// from then on the words do, so it's always there once.
struct Logo: View {
    let height: CGFloat
    var body: some View {
        Image("Logo")
            .renderingMode(.template)
            .resizable()
            .aspectRatio(contentMode: .fit)
            .frame(height: height)
            .foregroundColor(.ink)
            // Beside words it stands on their line: its letters end 42 of its
            // 62 units down, and the p hangs below.
            .alignmentGuide(.firstTextBaseline) { $0.height * 42 / 62 }
            .accessibilityLabel("WXPN")
    }
}

/// The song's artwork, or the station's own tile before one is known.
///
/// On a tinted or clear home screen (iOS 18 and later) the phone draws a
/// widget all in white, solid where it's solid. So the cover asks to keep its
/// own colors there, and the tile goes faint for its logo to show.
struct Artwork: View {
    @Environment(\.widgetRenderingMode) var rendering
    let image: UIImage?
    var body: some View {
        if let image {
            cover(Image(uiImage: image).resizable()).aspectRatio(contentMode: .fill)
        } else {
            ZStack {
                Color.station.opacity(rendering == .fullColor ? 1 : 0.2)
                Logo(height: 28).accessibilityHidden(true)
            }
        }
    }

    @ViewBuilder private func cover(_ image: Image) -> some View {
        if #available(iOS 18.0, *) {
            image.widgetAccentedRenderingMode(.fullColor)
        } else {
            image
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

/// One key's tap area inside the pill: the glyph, white, centered.
private extension Image {
    func key(_ size: CGFloat, _ weight: Font.Weight = .semibold) -> some View {
        font(.system(size: size, weight: weight))
            .foregroundColor(.white)
            .frame(width: 44, height: 40)
    }
}

struct PlayKey: View {
    let now: NowPlaying
    var body: some View {
        Link(destination: WidgetShared.toggle) {
            Image(systemName: now.playing ? "pause.fill" : "play.fill").key(17, .bold)
        }
        .accessibilityLabel(now.playing ? "Pause \(now.station)" : "Play \(now.station)")
    }
}

/// The heart: the song into Favorites. Like play, it opens the app, which
/// saves it; filled once saved.
struct HeartKey: View {
    let now: NowPlaying
    var body: some View {
        Link(destination: WidgetShared.save(title: now.title, artist: now.artist, artwork: now.artwork)) {
            Image(systemName: now.saved ? "heart.fill" : "heart").key(16)
        }
        .accessibilityLabel(now.saved ? "\(now.title), in Favorites" : "Save \(now.title) to Favorites")
    }
}

/// Share: the song, from the app's share sheet.
struct ShareKey: View {
    let now: NowPlaying
    var body: some View {
        Link(destination: WidgetShared.share(title: now.title, artist: now.artist, station: now.station)) {
            Image(systemName: "square.and.arrow.up").key(15)
                .offset(y: -1) // the glyph's arrow sits high; this centers its box
        }
        .accessibilityLabel("Share \(now.title)")
    }
}

/// Play, the heart and share as one control: a single grey glass pill with
/// hairlines between the keys. With no song it's play alone, a circle.
struct Keys: View {
    let now: NowPlaying
    var body: some View {
        HStack(spacing: 0) {
            PlayKey(now: now)
            if now.canSave {
                Hairline()
                HeartKey(now: now)
                Hairline()
                ShareKey(now: now)
            }
        }
        .padding(.horizontal, now.canSave ? 2 : 0)
        .background(
            Capsule().fill(Color.white.opacity(0.2))
                .overlay(Capsule().strokeBorder(Color.white.opacity(0.28), lineWidth: 0.6))
        )
    }
}

struct Hairline: View {
    var body: some View {
        Rectangle().fill(Color.white.opacity(0.25)).frame(width: 0.6, height: 18)
    }
}

/// One quiet line above the song: what's on, as a radio says it. The logo
/// says "WXPN", then comes the show, or the stream where it has none.
struct OnAir: View {
    let now: NowPlaying
    var body: some View {
        if now.art == nil {
            words(now.show.isEmpty ? now.station : "\(now.station) · \(now.show)")
        } else {
            let on = now.show.isEmpty ? now.station : now.show
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Logo(height: 12)
                if on != "WXPN" { words(on) }
            }
            .accessibilityElement(children: .combine)
        }
    }

    private func words(_ text: String) -> some View {
        Text(text)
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
            // The artwork is the widget (its background, below); the logo
            // and the song sit at its foot, in white, over a fade into the
            // song's own dark color. (Up in a corner the logo would lie over
            // the lettering most covers have there.) Too narrow for the
            // streams: the stream's name.
            VStack(alignment: .leading, spacing: 1) {
                Spacer(minLength: 0)
                if now.art != nil { Logo(height: 13).padding(.bottom, 4) }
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
                // cover's top, the keys at its foot, so the words and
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
            let shade = now.darkWash ?? .shade
            ZStack(alignment: .bottom) {
                if now.art != nil {
                    Artwork(image: now.art)
                    // White words keep 4.5:1 on the fade's lower part: the
                    // song's dark wash, or near black, near full strength
                    // there. The logo, higher on a title of two lines, keeps
                    // 3:1 on a white cover.
                    LinearGradient(
                        stops: [
                            .init(color: shade.opacity(0), location: 0),
                            .init(color: shade.opacity(0.52), location: 0.32),
                            .init(color: shade.opacity(0.86), location: 0.62),
                            .init(color: shade, location: 1),
                        ],
                        startPoint: .top, endPoint: .bottom
                    )
                    .frame(height: 124)
                } else {
                    // No cover yet: the station's tile, its logo clear of the
                    // stream's name.
                    ZStack(alignment: .topLeading) {
                        Color.station
                        Logo(height: 22).padding(16).accessibilityHidden(true)
                    }
                    LinearGradient(
                        colors: [shade.opacity(0), shade.opacity(0.75), shade], startPoint: .top, endPoint: .bottom
                    )
                    .frame(height: 86)
                }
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
