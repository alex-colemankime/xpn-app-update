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
// Large: the cover with the keys standing beside it, then the same words,
// and the streams. The larger two sit on the cover blurred.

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
    /// How strongly it lies over the cover on the larger widgets, for those
    /// words to read (also the app's: a pale cover needs more). 0 to 1.
    var veil = 0.42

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
        now.veil = saved["veil"] as? Double ?? now.veil
        if let url = FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: WidgetShared.group)?
            .appendingPathComponent(WidgetShared.artFile)
        {
            now.art = UIImage(contentsOfFile: url.path)
        }
        return now
    }

    /// Words for the grey outline a phone draws of a widget still loading.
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

    /// Also for the widget gallery, where people first meet it: what's on now,
    /// or the station until the app has been opened.
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry(date: Date(), now: .load()))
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
}

/// WXPN's own logo (Assets.xcassets, from tools/logo-assets.mjs), white, its
/// w a step fainter. The station's picture says "xpn" until there's a cover,
/// and from then on the logo by the words does, so it's always there once.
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

/// The song's artwork, or before one is known the station's picture, the app
/// icon's own drawing (Assets.xcassets, from tools/app-icon.mjs).
///
/// On a tinted or clear home screen (iOS 18 and later) the phone draws a
/// widget all in white, solid where it's solid, so a picture asks to keep its
/// own colors.
struct Artwork: View {
    let image: UIImage?
    var body: some View {
        inColor((image.map(Image.init(uiImage:)) ?? Image(decorative: "StationArt")).resizable())
            .aspectRatio(contentMode: .fill)
            .cutToFit()
    }

    @ViewBuilder private func inColor(_ image: Image) -> some View {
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

/// Play, the heart and share as one control: a single grey glass pill, lying
/// or standing, with hairlines between the keys. With no song it's play
/// alone, a circle.
struct Keys: View {
    let now: NowPlaying
    var standing = false
    var body: some View {
        Group {
            if standing { VStack(spacing: 0) { keys } } else { HStack(spacing: 0) { keys } }
        }
        .padding(standing ? .vertical : .horizontal, now.canSave ? 2 : 0)
        .background(
            Capsule().fill(Color.white.opacity(0.2))
                .overlay(Capsule().strokeBorder(Color.white.opacity(0.28), lineWidth: 0.6))
        )
    }

    @ViewBuilder private var keys: some View {
        PlayKey(now: now)
        if now.canSave {
            hairline
            HeartKey(now: now)
            hairline
            ShareKey(now: now)
        }
    }

    private var hairline: some View {
        Rectangle().fill(Color.white.opacity(0.25))
            .frame(width: standing ? 18 : 0.6, height: standing ? 0.6 : 18)
    }
}

/// One quiet line above the song: what's on, as a radio says it. The logo
/// says "WXPN", then comes the show, or the stream where it has none. Before
/// a song the title is the stream's name, so this doesn't say it as well.
struct OnAir: View {
    let now: NowPlaying
    var body: some View {
        if now.art == nil {
            let on = [now.title == now.station ? "" : now.station, now.show].filter { !$0.isEmpty }
            if !on.isEmpty { words(on.joined(separator: " · ")) }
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
    /// False where the phone takes a widget's background away: in StandBy, and
    /// on a tinted or clear home screen.
    @Environment(\.showsWidgetContainerBackground) var hasBackground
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
            // the lettering most covers have there.) Without a background the
            // cover stands above them. Too narrow for the streams: the
            // stream's name.
            VStack(alignment: .leading, spacing: 1) {
                if hasBackground { Spacer(minLength: 0) } else { cover.padding(.bottom, 8) }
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
            // As on Listen, the cover is whole and the words start at its left
            // edge. The keys stand in the room a square leaves beside it.
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .bottom, spacing: 12) {
                    cover.frame(maxWidth: .infinity, alignment: .leading)
                    Keys(now: now, standing: true)
                }
                VStack(alignment: .leading, spacing: 6) {
                    OnAir(now: now)
                    Song(now: now, titleSize: 20)
                }
                // Room here for the other streams, a tap on one playing it.
                StationSwitcher(now: now)
            }
        default:
            HStack(spacing: 14) {
                cover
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

    /// The whole cover, as large as the room for it lets a square be.
    private var cover: some View {
        Artwork(image: now.art)
            .aspectRatio(1, contentMode: .fit)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .shadow(color: .black.opacity(0.18), radius: 6, y: 2)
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
            let shade = now.darkWash ?? .shade
            let veil = now.art == nil ? 0.42 : now.veil
            ZStack {
                if let art = now.art {
                    // The app counts on this blur and these colors when it
                    // works out the veil (art-tint.js, widgetVeil).
                    Image(uiImage: art).resizable().aspectRatio(contentMode: .fill)
                        .blur(radius: 28).scaleEffect(1.4).saturation(1.5)
                        .cutToFit()
                } else {
                    Color.ember
                }
                // The cover's deep color over it, enough at the top for white
                // words on any cover, and deeper toward the foot.
                LinearGradient(
                    colors: [shade.opacity(veil), shade.opacity((1 + veil) / 2)],
                    startPoint: .top, endPoint: .bottom
                )
            }
        case .art(let now):
            let shade = now.darkWash ?? .shade
            ZStack(alignment: .bottom) {
                Artwork(image: now.art)
                // White words keep 4.5:1 on the fade's lower part: the song's
                // dark wash, or near black, near full strength there. The
                // logo, higher on a title of two lines, keeps 3:1 on a white
                // cover. The station's picture has only the stream's name over
                // it, so the fade stays below its lettering.
                LinearGradient(
                    stops: [
                        .init(color: shade.opacity(0), location: 0),
                        .init(color: shade.opacity(0.52), location: 0.32),
                        .init(color: shade.opacity(0.86), location: 0.62),
                        .init(color: shade, location: 1),
                    ],
                    startPoint: .top, endPoint: .bottom
                )
                .frame(height: now.art == nil ? 82 : 124)
            }
        }
    }
}

private extension View {
    /// Takes the room there is, a picture that fills it cut to it. Without
    /// this a square one in a wide space counts as tall as it's drawn, and
    /// pushes what's around it off the widget.
    func cutToFit() -> some View {
        Color.clear.overlay(self).clipped()
    }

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
