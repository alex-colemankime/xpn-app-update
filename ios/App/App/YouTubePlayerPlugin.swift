// A separate WKWebView for the official YouTube player. Capacitor's local
// capacitor:// origin cannot send the identification YouTube now requires.
// See YouTube API Services - Required Minimum Functionality, Set the Referer.
import Capacitor
import UIKit
import WebKit

@objc(YouTubePlayerPlugin)
public class YouTubePlayerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "YouTubePlayerPlugin"
    public let jsName = "YouTubePlayer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
    ]

    @objc func open(_ call: CAPPluginCall) {
        guard let id = call.getString("videoId"),
              id.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil,
              let bundle = Bundle.main.bundleIdentifier,
              let referer = URL(string: "https://\(bundle.lowercased())/") else {
            call.reject("Invalid YouTube video or application identifier")
            return
        }
        DispatchQueue.main.async {
            guard let host = self.bridge?.viewController, host.presentedViewController == nil else {
                call.reject("A player cannot be opened right now")
                return
            }
            let start = min(86400, max(0, call.getInt("startSeconds") ?? 0))
            let player = YouTubeVideoController(videoId: id, referer: referer, start: start) {
                call.resolve()
            }
            let navigation = UINavigationController(rootViewController: player)
            navigation.modalPresentationStyle = .fullScreen
            navigation.overrideUserInterfaceStyle = .dark
            host.present(navigation, animated: true)
        }
    }
}

private final class YouTubeVideoController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let videoId: String
    private let referer: URL
    private let start: Int
    private let onClose: () -> Void
    private var webView: WKWebView?
    private var closed = false

    init(videoId: String, referer: URL, start: Int, onClose: @escaping () -> Void) {
        self.videoId = videoId
        self.referer = referer
        self.start = start
        self.onClose = onClose
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }

    override func viewDidLoad() {
        super.viewDidLoad()
        title = "YouTube"
        view.backgroundColor = .black
        navigationItem.leftBarButtonItem = UIBarButtonItem(barButtonSystemItem: .done, target: self, action: #selector(done))
        navigationItem.rightBarButtonItem = UIBarButtonItem(title: "Open YouTube", style: .plain, target: self, action: #selector(openYouTube))
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = .all
        let player = WKWebView(frame: .zero, configuration: config)
        player.navigationDelegate = self
        player.uiDelegate = self
        player.isOpaque = false
        player.backgroundColor = .black
        player.scrollView.backgroundColor = .black
        player.scrollView.isScrollEnabled = false
        player.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(player)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            player.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            player.trailingAnchor.constraint(equalTo: area.trailingAnchor),
            player.topAnchor.constraint(equalTo: area.topAnchor),
            player.bottomAnchor.constraint(equalTo: area.bottomAnchor),
        ])
        webView = player
        NotificationCenter.default.addObserver(self, selector: #selector(appBackgrounded), name: UIApplication.didEnterBackgroundNotification, object: nil)
        var address = URLComponents(string: "https://www.youtube.com/embed/\(videoId)")!
        address.queryItems = [URLQueryItem(name: "playsinline", value: "1"), URLQueryItem(name: "rel", value: "0")]
        if start > 0 { address.queryItems?.append(URLQueryItem(name: "start", value: String(start))) }
        if let url = address.url {
            // Official direct WebView integration. No spoofed website identity,
            // no autoplay, no hiding YouTube controls or advertisements.
            var request = URLRequest(url: url)
            request.setValue(referer.absoluteString, forHTTPHeaderField: "Referer")
            player.load(request)
        }
    }

    @objc private func done() { finish() }
    @objc private func appBackgrounded() { finish() }
    @objc private func openYouTube() {
        guard let url = URL(string: "https://www.youtube.com/watch?v=\(videoId)\(start > 0 ? "&t=\(start)s" : "")") else { return }
        finish { UIApplication.shared.open(url) }
    }
    private func finish(completion: (() -> Void)? = nil) {
        guard !closed else { return }
        closed = true
        NotificationCenter.default.removeObserver(self)
        webView?.stopLoading()
        webView?.navigationDelegate = nil
        webView?.uiDelegate = nil
        webView?.removeFromSuperview()
        webView = nil
        dismiss(animated: true) { [onClose] in
            onClose()
            completion?()
        }
    }

    // A network failure should not leave a permanent black screen. The
    // navigation bar's Open YouTube action stays available.
    private func showLoadFailure() {
        guard let player = webView, player.superview != nil else { return }
        player.stopLoading()
        player.removeFromSuperview()
        let message = UILabel()
        message.text = "Couldn’t load the YouTube player. Try opening YouTube."
        message.textColor = .white
        message.font = .preferredFont(forTextStyle: .body)
        message.adjustsFontForContentSizeCategory = true
        message.textAlignment = .center
        message.numberOfLines = 0
        message.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(message)
        NSLayoutConstraint.activate([
            message.centerYAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerYAnchor),
            message.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 24),
            message.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -24),
        ])
        UIAccessibility.post(notification: .layoutChanged, argument: message)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { showLoadFailure() }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { showLoadFailure() }
    }

    // A user can follow a YouTube player's own links; they open outside the
    // player. Do not suppress its ads, controls, or normal subframe requests.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard action.targetFrame?.isMainFrame == true, action.navigationType == .linkActivated,
              let url = action.request.url, url.scheme == "https" else {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        finish { UIApplication.shared.open(url) }
    }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if action.navigationType == .linkActivated, let url = action.request.url, url.scheme == "https" {
            finish { UIApplication.shared.open(url) }
        }
        return nil
    }
}
