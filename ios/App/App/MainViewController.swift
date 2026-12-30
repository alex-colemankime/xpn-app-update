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

            // iOS 26.0 says that the bar over the keyboard (arrows and a check
            // mark) is still there once the keyboard has gone, so WebKit keeps
            // the player and the tabs 68 points too high (its bug 301857,
            // reported fixed in iOS 26.1). This tells it that nothing is left.
            if #unavailable(iOS 26.1) {
                NotificationCenter.default.addObserver(
                    forName: UIResponder.keyboardDidHideNotification, object: nil, queue: nil
                ) { _ in
                    NotificationCenter.default.post(
                        name: UIResponder.keyboardDidChangeFrameNotification, object: nil,
                        userInfo: [UIResponder.keyboardFrameEndUserInfoKey: CGRect.zero])
                }
            }
        }
    }
}
