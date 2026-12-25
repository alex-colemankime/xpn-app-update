// The app's own plugins, registered with Capacitor, what shows behind the
// page and the clock, and the launch screen until the page is there.
// Main.storyboard's view controller is this class (module App), so this runs.

import Capacitor
import UIKit
import WebKit

class MainViewController: CAPBridgeViewController {
    private var launchScreen: UIView?

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppearancePlugin())
        bridge?.registerPluginInstance(AppIconPlugin())
        bridge?.registerPluginInstance(CarAudioPlugin())
        bridge?.registerPluginInstance(HomeWidgetPlugin())

        // Until the page has drawn: its color (styles/base.css, --paper) in
        // the phone's theme, so nothing light flashes past in the dark.
        let page = UIColor { traits in
            traits.userInterfaceStyle == .dark
                ? UIColor(red: 17 / 255, green: 17 / 255, blue: 17 / 255, alpha: 1)
                : UIColor(red: 245 / 255, green: 245 / 255, blue: 243 / 255, alpha: 1)
        }
        webView?.backgroundColor = page
        webView?.scrollView.backgroundColor = page

        // The page draws its own shade behind the clock, in its own color
        // (StatusScrim.jsx). iOS 26 adds one as well, which is pale over the
        // dark theme.
        if #available(iOS 26.0, *) {
            webView?.scrollView.topEdgeEffect.isHidden = true
        }

        holdLaunchScreen()
    }

    /// iOS takes the launch screen (LaunchScreen.storyboard) away before the
    /// page has drawn. The same picture stays in front until the page is
    /// there, so nothing empty comes between the two, but never more than
    /// three seconds.
    private func holdLaunchScreen() {
        let picture = UIImageView(image: UIImage(named: "Splash"))
        picture.contentMode = .scaleAspectFill
        picture.frame = webView?.bounds ?? .zero
        picture.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView?.addSubview(picture)
        launchScreen = picture
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in self?.endLaunchScreen() }
    }

    /// The page is there: AppearancePlugin's first word from it.
    func endLaunchScreen() {
        guard let picture = launchScreen else { return }
        launchScreen = nil
        UIView.animate(withDuration: 0.2) {
            picture.alpha = 0
        } completion: { _ in
            picture.removeFromSuperview()
        }
    }
}
