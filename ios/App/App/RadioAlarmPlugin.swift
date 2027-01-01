// The radio alarm as one of the iPhone's own alarms (Apple's AlarmKit, iOS 26
// and later), which ring through silent mode and a Focus. The plugin the web
// app talks to (phone-alarm.js, "RadioAlarm"): it asks to be allowed, keeps
// the phone's alarms as the web app plans them, and says when one is answered,
// so the station starts. iOS draws the alarm itself, with Stop and Listen;
// over an unlocked phone it needs WXPNWidget.swift's RadioAlarmActivity too.
//
// Registered by MainViewController. A simulator shows the alarm but never
// asks for permission: turn on Settings › Apps › WXPN › Alarms there.

import AlarmKit
import AppIntents
import Capacitor
import SwiftUI

extension Notification.Name {
    /// Listen was pressed on the alarm.
    static let wxpnAlarmListen = Notification.Name("WXPNAlarmListen")
}

@objc(RadioAlarmPlugin)
public class RadioAlarmPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RadioAlarmPlugin"
    public let jsName = "RadioAlarm"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
    ]

    /// When an alarm was last answered. Main queue only.
    private var answeredAt = Date.distantPast

    override public func load() {
        guard #available(iOS 26.0, *) else { return }
        NotificationCenter.default.addObserver(
            forName: .wxpnAlarmListen, object: nil, queue: .main
        ) { [weak self] _ in self?.answered() }
        // A tap on the alarm's banner, outside its buttons, only brings the
        // app forward, still ringing.
        NotificationCenter.default.addObserver(
            forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.answerRinging() }
        // Over the app itself iOS rings but shows nothing to press, so the
        // station starts straight away.
        Task { @MainActor [weak self] in
            for await _ in AlarmManager.shared.alarmUpdates
            where UIApplication.shared.applicationState != .background {
                self?.answerRinging()
            }
        }
    }

    /// "granted", "denied", "prompt" (never asked), or "none" before iOS 26.
    @objc func status(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *) else { return call.resolve(["permission": "none"]) }
        call.resolve(["permission": Self.permission])
    }

    /// Asks, the first time; after that it answers what was chosen.
    @objc func request(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *) else { return call.resolve(["permission": "none"]) }
        Task {
            _ = try? await AlarmManager.shared.requestAuthorization()
            call.resolve(["permission": Self.permission])
        }
    }

    /// Makes the phone's alarms match `alarms` (alarm.js, alarmPlan): each
    /// { id, at, on? }, where `on` { weekday, hour, minute } rings every week
    /// and `at` alone once (a snooze). One already set for its time is left
    /// as it is: it may be ringing. Answers with the ids set as planned, and
    /// with any other left on the phone because it wouldn't go (`left`).
    @objc func set(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *) else { return call.resolve(["set": [], "left": []]) }
        var planned: [UUID: Alarm.Schedule] = [:]
        for alarm in call.getArray("alarms", JSObject.self) ?? [] {
            guard let id = alarm["id"] as? Int, let schedule = Self.schedule(alarm) else { continue }
            planned[Self.uuid(id)] = schedule
        }
        let wanted = planned
        Task {
            let phone = AlarmManager.shared
            do {
                // One that is gone by now (it rang, once) can't be cancelled; that's
                // fine. One that is still there afterwards is in `left`.
                for alarm in try phone.alarms where wanted[alarm.id] != alarm.schedule {
                    try? phone.cancel(id: alarm.id)
                }
                let kept = Set(try phone.alarms.map(\.id))
                for (id, schedule) in wanted where !kept.contains(id) {
                    _ = try await phone.schedule(id: id, configuration: Self.configuration(schedule))
                }
                let now = try phone.alarms
                let set = now.filter { wanted[$0.id] == $0.schedule }
                let left = now.filter { wanted[$0.id] != $0.schedule }
                call.resolve([
                    "set": set.map { Self.number($0.id) },
                    "left": left.map { Self.number($0.id) },
                ])
            } catch {
                call.reject("The alarm could not be set: \(error)")
            }
        }
    }

    @available(iOS 26.0, *)
    private func answerRinging() {
        if Self.ringing().contains(where: Self.isRecent) { answered() }
    }

    /// The alarm has done its job: it stops, and the web app starts the
    /// station (at once, or as soon as it's listening). Pressing Listen also
    /// brings the app forward, so this can be asked for twice.
    @available(iOS 26.0, *)
    private func answered() {
        for alarm in Self.ringing() { try? AlarmManager.shared.stop(id: alarm.id) }
        guard answeredAt.timeIntervalSinceNow < -5 else { return }
        answeredAt = Date()
        notifyListeners("answered", data: [:], retainUntilConsumed: true)
    }
}

@available(iOS 26.0, *)
extension RadioAlarmPlugin {
    private static var permission: String {
        switch AlarmManager.shared.authorizationState {
        case .authorized: return "granted"
        case .denied: return "denied"
        default: return "prompt"
        }
    }

    private static func ringing() -> [Alarm] {
        ((try? AlarmManager.shared.alarms) ?? []).filter { $0.state == .alerting }
    }

    /// Went off in the last half hour. iOS can go on calling an alarm that was
    /// waved away "ringing", and opening the app hours later must stay quiet.
    private static func isRecent(_ alarm: Alarm) -> Bool {
        var at: Date?
        switch alarm.schedule {
        case .fixed(let date): at = date
        case .relative(let weekly):
            at = Calendar.current.nextDate(
                after: Date(),
                matching: DateComponents(hour: weekly.time.hour, minute: weekly.time.minute),
                matchingPolicy: .nextTime, direction: .backward)
        default: break
        }
        return at.map { $0.timeIntervalSinceNow > -30 * 60 } ?? false
    }

    /// AlarmKit names alarms by UUID: the web app's small number, written as one.
    private static func uuid(_ id: Int) -> UUID {
        // Kept to twelve digits and never negative, so the text is always a UUID.
        UUID(uuidString: String(format: "00000000-0000-0000-0000-%012d", min(max(id, 0), 999_999_999_999)))!
    }
    private static func number(_ id: UUID) -> Int { Int(id.uuidString.suffix(12)) ?? 0 }

    private static func schedule(_ alarm: JSObject) -> Alarm.Schedule? {
        // Capacitor's weekdays: 1 is Sunday.
        let days: [Locale.Weekday] = [
            .sunday, .monday, .tuesday, .wednesday, .thursday, .friday, .saturday,
        ]
        if let on = alarm["on"] as? JSObject {
            guard let day = on["weekday"] as? Int, (1...7).contains(day),
                let hour = on["hour"] as? Int, let minute = on["minute"] as? Int
            else { return nil }
            return .relative(.init(
                time: .init(hour: hour, minute: minute), repeats: .weekly([days[day - 1]])))
        }
        return (alarm["at"] as? Double).map { .fixed(Date(timeIntervalSince1970: $0 / 1000)) }
    }

    private static func configuration(
        _ schedule: Alarm.Schedule
    ) -> AlarmManager.AlarmConfiguration<RadioAlarmMetadata> {
        let alert = AlarmPresentation.Alert(
            title: "Alarm", // longer is cut short in the banner; iOS adds "WXPN"
            stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.fill"),
            secondaryButton: AlarmButton(
                text: "Listen", textColor: .white, systemImageName: "play.fill"),
            secondaryButtonBehavior: .custom)
        return .alarm(
            schedule: schedule,
            attributes: AlarmAttributes(
                presentation: AlarmPresentation(alert: alert),
                // The station's orange (styles/base.css, --action).
                tintColor: Color(red: 217 / 255, green: 62 / 255, blue: 1 / 255)),
            secondaryIntent: ListenIntent())
    }
}

/// Listen, on the alarm: opens the app, which starts the station.
@available(iOS 26.0, *)
struct ListenIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Listen to WXPN"
    static let isDiscoverable = false // not one for Shortcuts
    static let supportedModes: IntentModes = .foreground(.immediate)

    @MainActor
    func perform() async throws -> some IntentResult {
        AppLauncher.ensureWebAppLoaded() // and the plugin with it
        NotificationCenter.default.post(name: .wxpnAlarmListen, object: nil)
        return .result()
    }
}
