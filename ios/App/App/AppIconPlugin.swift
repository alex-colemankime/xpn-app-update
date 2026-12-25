// The app's icon in the coloring chosen in Settings (icon-choice.js,
// "AppIcon"). Each is an Icon Composer file beside this one: AppIcon, and
// AppIcon-<id> for the others (tools/app-icon.mjs). iOS keeps the choice, and
// says itself that the icon changed.
//
// Registered by MainViewController.

import Capacitor
import UIKit

@objc(AppIconPlugin)
public class AppIconPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppIconPlugin"
    public let jsName = "AppIcon"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
    ]

    private static let prefix = "AppIcon-"

    /// The icon's id, or "" for the app's own.
    @objc func get(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let name = UIApplication.shared.alternateIconName ?? ""
            call.resolve(["icon": name.replacingOccurrences(of: Self.prefix, with: "")])
        }
    }

    /// `icon` is an id, or "" for the app's own.
    @objc func set(_ call: CAPPluginCall) {
        let id = call.getString("icon") ?? ""
        let name = id.isEmpty ? nil : Self.prefix + id
        DispatchQueue.main.async {
            guard UIApplication.shared.alternateIconName != name else { return call.resolve() }
            UIApplication.shared.setAlternateIconName(name) { error in
                if let error = error {
                    call.reject(error.localizedDescription)
                } else {
                    call.resolve()
                }
            }
        }
    }
}
