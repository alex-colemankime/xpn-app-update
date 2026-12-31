// CarPlay and Android Auto, iOS side: the plugin the web app talks to
// (car.js, "CarAudio"). The car screen (CarPlaySceneDelegate.swift) posts
// the listener's choices here; the app acts on them, and sends back what the
// car's lists and keys show.
//
// Registered by MainViewController. Try it in Xcode's CarPlay simulator
// (I/O › External Displays › CarPlay) before release.

import Capacitor
import Foundation

extension Notification.Name {
    /// From the car screen: userInfo ["action": String, "stationId" or "id": String?]
    /// (car.js, carCommand, lists them)
    static let wxpnCarCommand = Notification.Name("WXPNCarCommand")
    /// To the car screen: what is playing (userInfo ["stationId": String, "playing": Bool])
    static let wxpnCarNowPlaying = Notification.Name("WXPNCarNowPlaying")
    /// To the car screen: its lists have changed (CarAudioPlugin.screens)
    static let wxpnCarScreens = Notification.Name("WXPNCarScreens")
}

/// What the car's lists and keys show, as car.js sends it (carScreens).
struct CarScreens: Decodable, Equatable {
    struct Row: Decodable, Equatable {
        let id: String
        let title: String
        let detail: String
        let artwork: String
        var saved: Bool?
    }
    struct Show: Decodable, Equatable {
        let id: String
        let name: String
        let artwork: String
        let followed: Bool
    }
    var onAir = ""
    var canSave = false
    var saved = false
    var recentTitle = ""
    var recent: [Row] = []
    var show: Show?
    var showEpisodes: [Row] = []
    var episodes: [Row] = []
}

@objc(CarAudioPlugin)
public class CarAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CarAudioPlugin"
    public let jsName = "CarAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setNowPlaying", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setScreens", returnType: CAPPluginReturnPromise),
    ]

    /// Choices made in the car before the web app was listening (CarPlay can
    /// start the app), the latest of each kind; delivered once it is.
    private var pending: [[String: Any]] = []

    override public func load() {
        NotificationCenter.default.addObserver(
            forName: .wxpnCarCommand, object: nil, queue: .main
        ) { [weak self] note in
            guard let self, let info = note.userInfo as? [String: Any] else { return }
            if self.hasListeners("command") {
                self.notifyListeners("command", data: info)
            } else {
                self.pending.removeAll { $0["action"] as? String == info["action"] as? String }
                self.pending.append(info)
            }
        }
    }

    override public func addListener(_ call: CAPPluginCall) {
        super.addListener(call)
        guard call.getString("eventName") == "command" else { return }
        // `pending` is only touched on the main queue (see load()); plugin
        // calls arrive on Capacitor's own queue.
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            // CarPlay may have connected before this plugin was there to hear.
            if CarAudioPlugin.connected,
                !self.pending.contains(where: { $0["action"] as? String == "connected" })
            {
                self.pending.insert(["action": "connected"], at: 0)
            }
            let waiting = self.pending
            self.pending = []
            for info in waiting { self.notifyListeners("command", data: info) }
        }
    }

    /// What the app last said, for a car screen that connects later
    /// (CarPlaySceneDelegate), and whether one is connected. Main queue only.
    static var lastNowPlaying: [String: Any]?
    static var screens = CarScreens()
    static var connected = false

    /// The song and station come to CarPlay from the lock screen's
    /// information (MPNowPlayingInfoCenter); this only marks which station
    /// in the car's list is playing.
    @objc func setNowPlaying(_ call: CAPPluginCall) {
        let info: [String: Any] = [
            "stationId": call.getString("stationId") ?? "xpn",
            "playing": call.getBool("playing") ?? false,
        ]
        // Plugin calls run on Capacitor's queue, and observers run on the
        // posting thread: post on main, since the car screen updates its
        // CarPlay templates in response, which UIKit allows only there.
        DispatchQueue.main.async {
            CarAudioPlugin.lastNowPlaying = info
            NotificationCenter.default.post(name: .wxpnCarNowPlaying, object: nil, userInfo: info)
        }
        call.resolve()
    }

    @objc func setScreens(_ call: CAPPluginCall) {
        do {
            let sent = try JSONSerialization.data(withJSONObject: call.options ?? [:])
            let screens = try JSONDecoder().decode(CarScreens.self, from: sent)
            DispatchQueue.main.async {
                CarAudioPlugin.screens = screens
                NotificationCenter.default.post(name: .wxpnCarScreens, object: nil)
            }
            call.resolve()
        } catch {
            call.reject("The car's lists couldn't be read", nil, error)
        }
    }
}
