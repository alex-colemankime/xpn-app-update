// Light or dark for what iOS draws over the page: the keyboard, menus and
// pickers. They follow the phone unless they are told the listener's own
// choice in Settings (hooks/useAppearance.js, "Appearance"). The page tells
// it as soon as it is there, which also ends the launch screen.
//
// Registered by MainViewController.

import Capacitor
import UIKit

@objc(AppearancePlugin)
public class AppearancePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppearancePlugin"
    public let jsName = "Appearance"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
    ]

    /// "light", "dark", or "system" for the phone's own.
    @objc func set(_ call: CAPPluginCall) {
        let styles: [String: UIUserInterfaceStyle] = ["light": .light, "dark": .dark]
        let style = styles[call.getString("appearance") ?? ""] ?? .unspecified
        DispatchQueue.main.async {
            self.bridge?.viewController?.overrideUserInterfaceStyle = style
            (self.bridge?.viewController as? MainViewController)?.endLaunchScreen()
            call.resolve()
        }
    }
}
