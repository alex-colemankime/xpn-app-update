// The app's own plugins, registered with Capacitor, and the color behind the
// page. Main.storyboard's view controller is this class (module App), so
// this runs.

import Capacitor
import UIKit
import WebKit

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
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
    }
}
