import Capacitor
import Foundation
import WidgetKit

@objc(HomeWidgetPlugin)
public final class HomeWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HomeWidgetPlugin"
    public let jsName = "HomeWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "add", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise)
    ]

    private static let suiteName = "group.lc.gj.moodtracker"
    private static let dateKey = "date"
    private static let moodKey = "mood"
    private static let widgetKind = "MoodWidget"

    @objc func add(_ call: CAPPluginCall) {
        call.resolve(["asked": false])
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        call.resolve()
    }

    /// Stores only today's date (YYYY-MM-DD or empty) and mood (0 = hidden or none, 1...5 = shown).
    @objc func show(_ call: CAPPluginCall) {
        let rawDate = call.getString("date") ?? ""
        let date = Self.isDayKey(rawDate) ? rawDate : ""
        let rawMood = call.getInt("mood") ?? 0
        let mood = date.isEmpty ? 0 : max(0, min(5, rawMood))

        if let defaults = UserDefaults(suiteName: Self.suiteName) {
            let previousDate = defaults.string(forKey: Self.dateKey)
            let previousMood = defaults.object(forKey: Self.moodKey) as? Int
            let changed = previousDate != date || previousMood != mood
            defaults.set(date, forKey: Self.dateKey)
            defaults.set(mood, forKey: Self.moodKey)
            if changed {
                WidgetCenter.shared.reloadTimelines(ofKind: Self.widgetKind)
            }
        }
        call.resolve()
    }

    private static func isDayKey(_ value: String) -> Bool {
        value.count == 10 && value.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil
    }
}
