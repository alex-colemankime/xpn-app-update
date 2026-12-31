// CarPlay: what Listen offers on a tablet, in the car's own templates.
//   - The first screen: WXPN (with the show on the air), XPN2 and Homegrown,
//     then the songs that just played, each with its heart.
//   - Now Playing, which opens as a station is chosen: the song from the lock
//     screen's information, and under it a heart, a key for each station and
//     "···"; at the top, Recently played. Its play and skip buttons reach the
//     app through the media session it already sets up.
//   - "···": the show's past episodes, following it, and every show's.
// What they say comes from the app (car.js, carScreens), and every choice goes
// back to it (CarAudioPlugin).
//
// Needs Apple's CarPlay audio entitlement (com.apple.developer.carplay-audio,
// requested at developer.apple.com/contact/carplay, then added to
// App.entitlements); the scene is set up in Info.plist. See README ›
// CarPlay and Android Auto.

import CarPlay
import UIKit

class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate,
    CPNowPlayingTemplateObserver
{
    private var interfaceController: CPInterfaceController?
    private let nowPlaying = CPNowPlayingTemplate.shared
    private var home: CPListTemplate?
    /// The lists opened from Now Playing, while they are on screen, and what
    /// fills each.
    private weak var recentList: CPListTemplate?
    private weak var moreList: CPListTemplate?

    private var screens: CarScreens { CarAudioPlugin.screens }
    private var stationId: String {
        CarAudioPlugin.lastNowPlaying?["stationId"] as? String ?? ""
    }
    private var playing: Bool { CarAudioPlugin.lastNowPlaying?["playing"] as? Bool ?? false }

    func templateApplicationScene(
        _ scene: CPTemplateApplicationScene,
        didConnect interfaceController: CPInterfaceController
    ) {
        self.interfaceController = interfaceController
        // Started from the car with the phone app closed: load the app's web
        // view (where the audio plays) without showing it.
        AppLauncher.ensureWebAppLoaded()

        let list = CPListTemplate(title: "Listen live", sections: homeSections())
        list.tabImage = UIImage(systemName: "dot.radiowaves.left.and.right")
        home = list
        interfaceController.setRootTemplate(list, animated: false, completion: nil)

        nowPlaying.add(self)
        nowPlaying.upNextTitle = "Recently played"
        updateKeys()

        NotificationCenter.default.addObserver(
            self, selector: #selector(changed), name: .wxpnCarNowPlaying, object: nil)
        NotificationCenter.default.addObserver(
            self, selector: #selector(changed), name: .wxpnCarScreens, object: nil)
        CarAudioPlugin.connected = true
        send("connected")
    }

    func templateApplicationScene(
        _ scene: CPTemplateApplicationScene,
        didDisconnectInterfaceController interfaceController: CPInterfaceController
    ) {
        NotificationCenter.default.removeObserver(self, name: .wxpnCarNowPlaying, object: nil)
        NotificationCenter.default.removeObserver(self, name: .wxpnCarScreens, object: nil)
        nowPlaying.remove(self)
        CarAudioPlugin.connected = false
        send("disconnected")
        self.interfaceController = nil
        home = nil
    }

    /// A choice, to the app (car.js, carCommand).
    private func send(_ action: String, _ detail: [String: String] = [:]) {
        NotificationCenter.default.post(
            name: .wxpnCarCommand, object: nil,
            userInfo: detail.merging(["action": action]) { _, new in new })
    }

    // The app says when anything here is different.
    @objc private func changed() {
        home?.updateSections(homeSections())
        recentList?.updateSections([CPListSection(items: recentItems())])
        moreList?.updateSections([CPListSection(items: moreItems())])
        updateKeys()
    }

    // MARK: The first screen

    private func homeSections() -> [CPListSection] {
        let listItems = Stations.all.map { station -> CPListItem in
            let onAir = station.id == "xpn" ? screens.onAir : ""
            let item = CPListItem(
                text: station.label, detailText: onAir.isEmpty ? station.detail : onAir,
                image: UIImage(named: "car-\(station.id)"))
            // The playing station shows the playing indicator.
            item.isPlaying = playing && station.id == stationId
            item.handler = { [weak self] _, completion in
                self?.send("play", ["stationId": station.id])
                self?.showNowPlaying()
                completion()
            }
            return item
        }
        let room = max(0, CPListTemplate.maximumItemCount - listItems.count)
        let songs = Array(recentItems().prefix(room))
        let stations = CPListSection(items: listItems)
        guard !songs.isEmpty else { return [stations] }
        return [
            stations,
            CPListSection(items: songs, header: screens.recentTitle, sectionIndexTitle: nil),
        ]
    }

    /// The songs before this one. Choosing one saves it, or lets it go: its
    /// heart says which.
    private func recentItems() -> [CPListItem] {
        screens.recent.prefix(CPListTemplate.maximumItemCount).map { song in
            let item = row(song, accessory: heart(song.saved ?? false))
            item.handler = { [weak self] _, completion in
                self?.send("heart", ["id": song.id])
                completion()
            }
            return item
        }
    }

    // MARK: Now Playing

    // Now Playing once: pushing it again while it's in the stack would be
    // refused by CarPlay, so the lists over it close instead.
    private func showNowPlaying() {
        guard let controller = interfaceController, controller.topTemplate !== nowPlaying else {
            return
        }
        if controller.templates.contains(where: { $0 === nowPlaying }) {
            controller.pop(to: nowPlaying, animated: true, completion: nil)
        } else {
            controller.pushTemplate(nowPlaying, animated: true, completion: nil)
        }
    }

    /// What the keys last showed, so they are replaced only when it changes.
    private var keysShown = ""

    // The row under the song: CarPlay allows five keys, and sets their places.
    private func updateKeys() {
        let screens = self.screens
        let hasMore = screens.show != nil || !screens.episodes.isEmpty
        let shown = "\(screens.canSave) \(screens.saved) \(stationId) \(hasMore)"
        nowPlaying.isUpNextButtonEnabled = !screens.recent.isEmpty
        guard shown != keysShown || nowPlaying.nowPlayingButtons.isEmpty else { return }
        keysShown = shown

        let save = CPNowPlayingImageButton(image: heart(screens.saved)) { [weak self] _ in
            self?.send("heart")
        }
        save.isEnabled = screens.canSave
        let stations = Stations.all.map { station -> CPNowPlayingButton in
            let key = CPNowPlayingImageButton(image: lettering(station)) { [weak self] _ in
                self?.send("play", ["stationId": station.id])
            }
            key.isSelected = station.id == stationId
            return key
        }
        let more = CPNowPlayingMoreButton { [weak self] _ in self?.openMore() }
        more.isEnabled = hasMore
        nowPlaying.updateNowPlayingButtons([save] + stations + [more])
    }

    func nowPlayingTemplateUpNextButtonTapped(_ nowPlayingTemplate: CPNowPlayingTemplate) {
        let list = CPListTemplate(
            title: "Recently played", sections: [CPListSection(items: recentItems())])
        // Homegrown and a station just chosen may have none.
        list.emptyViewTitleVariants = ["No songs to show yet"]
        recentList = list
        interfaceController?.pushTemplate(list, animated: true, completion: nil)
    }

    // MARK: More

    private func openMore() {
        send("browse")
        let list = CPListTemplate(title: "More", sections: [CPListSection(items: moreItems())])
        moreList = list
        interfaceController?.pushTemplate(list, animated: true, completion: nil)
    }

    private func moreItems() -> [CPListItem] {
        var items: [CPListItem] = []
        if let show = screens.show {
            let picture = CarArt.image(show.artwork)
            if !screens.showEpisodes.isEmpty {
                let past = CPListItem(
                    text: "Past episodes of \(show.name)", detailText: nil, image: picture,
                    accessoryImage: nil, accessoryType: .disclosureIndicator)
                past.handler = { [weak self] _, completion in
                    guard let self else { return completion() }
                    self.openEpisodes(title: show.name, self.screens.showEpisodes)
                    completion()
                }
                items.append(past)
            }
            let follow = CPListItem(
                text: show.followed ? "Following \(show.name)" : "Follow \(show.name)",
                detailText: "With your shows in the app’s Favorites", image: picture,
                accessoryImage: heart(show.followed), accessoryType: .none)
            follow.handler = { [weak self] _, completion in
                self?.send("follow", ["id": show.id])
                completion()
            }
            items.append(follow)
        }
        if !screens.episodes.isEmpty {
            let all = CPListItem(
                text: "Latest episodes", detailText: "The archive, newest first",
                image: UIImage(systemName: "clock.arrow.circlepath"),
                accessoryImage: nil, accessoryType: .disclosureIndicator)
            all.handler = { [weak self] _, completion in
                guard let self else { return completion() }
                self.openEpisodes(title: "Latest episodes", self.screens.episodes)
                completion()
            }
            items.append(all)
        }
        return items
    }

    private func openEpisodes(title: String, _ episodes: [CarScreens.Row]) {
        let items = episodes.prefix(CPListTemplate.maximumItemCount).map { episode -> CPListItem in
            let item = row(episode, accessory: nil)
            item.handler = { [weak self] _, completion in
                self?.send("episode", ["id": episode.id])
                self?.showNowPlaying()
                completion()
            }
            return item
        }
        let list = CPListTemplate(title: title, sections: [CPListSection(items: Array(items))])
        interfaceController?.pushTemplate(list, animated: true, completion: nil)
    }

    // MARK: Rows and pictures

    private func row(_ row: CarScreens.Row, accessory: UIImage?) -> CPListItem {
        let item = CPListItem(
            text: row.title, detailText: row.detail.isEmpty ? nil : row.detail,
            image: CarArt.image(row.artwork) ?? CarArt.blank,
            accessoryImage: accessory, accessoryType: .none)
        CarArt.load(row.artwork) { [weak item] picture in item?.setImage(picture) }
        return item
    }

    private func heart(_ saved: Bool) -> UIImage {
        let image = UIImage(systemName: saved ? "heart.fill" : "heart") ?? UIImage()
        image.accessibilityLabel = saved ? "Saved" : "Save"
        return image
    }

    /// The letters on the stations' keys: one size for all, the largest at which
    /// the longest name fits. Narrow, so four letters are still easy to read.
    private static let letters: UIFont = {
        let size = CPNowPlayingButtonMaximumImageSize
        let font = UIFont.systemFont(ofSize: size.height, weight: .bold, width: .compressed)
        let widest = Stations.all.map {
            ($0.shortMark as NSString).size(withAttributes: [.font: font]).width
        }.max() ?? size.width
        return font.withSize(size.height * min(0.8, 0.9 * size.width / widest))
    }()

    /// A station's key: its name in letters. One color, which CarPlay chooses.
    private func lettering(_ station: Stations.Station) -> UIImage {
        let size = CPNowPlayingButtonMaximumImageSize
        let words = station.shortMark
        let font = Self.letters
        let drawn = (words as NSString).size(withAttributes: [.font: font])
        let image = UIGraphicsImageRenderer(size: size).image { _ in
            (words as NSString).draw(
                at: CGPoint(
                    x: (size.width - drawn.width) / 2, y: (size.height - drawn.height) / 2),
                withAttributes: [.font: font, .foregroundColor: UIColor.white])
        }.withRenderingMode(.alwaysTemplate)
        image.accessibilityLabel = station.label
        return image
    }
}

/// The pictures in the car's lists: the app's own from the build, a song's
/// cover from the web, small and kept while the app runs.
private enum CarArt {
    private static let kept = NSCache<NSString, UIImage>()

    /// Holds a cover's place until it is here.
    static let blank: UIImage = UIGraphicsImageRenderer(
        size: CPListItem.maximumImageSize
    ).image { context in
        UIColor.systemGray4.setFill()
        context.fill(CGRect(origin: .zero, size: CPListItem.maximumImageSize))
    }

    /// The picture if it is at hand: kept already, or in the build.
    static func image(_ address: String) -> UIImage? {
        if let image = kept.object(forKey: address as NSString) { return image }
        guard !address.isEmpty, !address.hasPrefix("https:"),
            let file = Bundle.main.url(forResource: "public/\(address)", withExtension: nil),
            let image = UIImage(contentsOfFile: file.path)
        else { return nil }
        return keep(image, address)
    }

    /// One from the web, on the main queue once it is here.
    static func load(_ address: String, then: @escaping (UIImage) -> Void) {
        guard address.hasPrefix("https:"), image(address) == nil, let url = URL(string: address)
        else { return }
        URLSession.shared.dataTask(with: url) { data, _, _ in
            guard let data, let image = UIImage(data: data) else { return }
            DispatchQueue.main.async { then(keep(image, address)) }
        }.resume()
    }

    @discardableResult
    private static func keep(_ image: UIImage, _ address: String) -> UIImage {
        let size = CPListItem.maximumImageSize
        let small = UIGraphicsImageRenderer(size: size).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        kept.setObject(small, forKey: address as NSString)
        return small
    }
}

/// The app's one web view (Main.storyboard's Capacitor bridge), shared by the
/// phone's window and CarPlay. CarPlay can start the app with the phone app
/// closed: the web view is loaded offscreen then, so the station can play,
/// and the phone's window adopts that same one when it opens. Two would mean
/// two players and two sets of native callbacks. Kept for as long as the app
/// runs, so audio carries on if the phone's window is let go in the background.
enum AppLauncher {
    private static var shared: UIViewController?

    /// The web app's view controller, made the first time it's asked for.
    static func webApp() -> UIViewController {
        if let shared { return shared }
        let made = UIStoryboard(name: "Main", bundle: nil).instantiateInitialViewController()
            ?? MainViewController()
        shared = made
        return made
    }

    static func ensureWebAppLoaded() {
        _ = webApp().view  // loads the Capacitor bridge and the app, once
    }
}
