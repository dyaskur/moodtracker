import Capacitor
import Foundation

@objc(AppearancePlugin)
public final class AppearancePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppearancePlugin"
    public let jsName = "Appearance"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setTheme", returnType: CAPPluginReturnPromise)
    ]

    @objc func setTheme(_ call: CAPPluginCall) {
        let theme = call.getString("theme") ?? "system"
        DispatchQueue.main.async { [weak self] in
            (self?.bridge?.viewController as? AppViewController)?.applyTheme(theme)
            call.resolve()
        }
    }
}
