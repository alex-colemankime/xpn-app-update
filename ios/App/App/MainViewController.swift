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
        bridge?.registerPluginInstance(RadioAlarmPlugin())
        bridge?.registerPluginInstance(YouTubePlayerPlugin())

        // Until the page has drawn: its color (styles/base.css, --paper) in
        // the phone's theme, so nothing light flashes past in the dark. The
        // launch screen has the same.
        let page = UIColor(named: "Page")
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
