// The app's own plugins, registered with Capacitor, and what shows behind
// the page and the clock. Main.storyboard's view controller is this class
// (module App), so this runs.

import Capacitor
import UIKit
import WebKit

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppearancePlugin())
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
    }
}
