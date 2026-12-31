// What the app and its widget extension share, compiled into both targets:
// the stations (as in streams.js), the names of what the widget reads, and
// the radio alarm's type.

import AlarmKit
import Foundation

/// The streams, as the app's tabs name them, with the line under each name
/// in the car's list. Artwork: the image sets "car-<id>" in Assets.xcassets.
enum Stations {
    struct Station {
        let id: String
        let label: String
        let detail: String
        /// Its name on a small key (streams.js, shortMark).
        let shortMark: String
    }

    static let all = [
        Station(id: "xpn", label: "WXPN", detail: "88.5 FM · Public Radio", shortMark: "xpn"),
        Station(id: "xpn2", label: "XPN2", detail: "XPoNential Radio", shortMark: "xpn2"),
        Station(id: "homegrown", label: "Homegrown", detail: "Philadelphia’s local music", shortMark: "HG"),
    ]
    /// The line shown when nothing more is known.
    static let tagline = all[0].detail
}

/// The app group the widget reads, and the widget's links into the app.
enum WidgetShared {
    static let group = "group.org.xpn.wxpn"
    static let key = "nowPlaying"
    static let artFile = "widget-art.jpg"
    static let open = URL(string: "org.xpn.wxpn://widget/open")!
    static let toggle = URL(string: "org.xpn.wxpn://widget/toggle")!
    static func play(_ id: String) -> URL { URL(string: "org.xpn.wxpn://widget/play/\(id)")! }
    /// Share: the song the widget shows, from the app's share sheet.
    static func share(title: String, artist: String, station: String) -> URL {
        var link = URLComponents(string: "org.xpn.wxpn://widget/share")!
        link.queryItems = [
            URLQueryItem(name: "title", value: title),
            URLQueryItem(name: "artist", value: artist),
            URLQueryItem(name: "station", value: station),
        ]
        return link.url!
    }
    /// The heart: the song the widget shows, into Favorites (car.js "save").
    static func save(title: String, artist: String, artwork: String) -> URL {
        var link = URLComponents(string: "org.xpn.wxpn://widget/save")!
        link.queryItems = [
            URLQueryItem(name: "title", value: title),
            URLQueryItem(name: "artist", value: artist),
            URLQueryItem(name: "img", value: artwork),
        ]
        return link.url!
    }

    static var defaults: UserDefaults? { UserDefaults(suiteName: group) }
    static var artURL: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appendingPathComponent(artFile)
    }
}

/// The radio alarm's own details, of which there are none: iOS matches the
/// alarm (RadioAlarmPlugin) to its look (RadioAlarmActivity) by this type.
@available(iOS 26.0, *)
struct RadioAlarmMetadata: AlarmMetadata {}
