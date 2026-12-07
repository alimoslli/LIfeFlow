import Foundation
import ActivityKit
import Capacitor

/// The Live Activity for a class or a shift. The web page starts one when the app is open during one (or within 15 minutes of its start),
/// updates it and ends it at its end. This plugin also reports the tokens the server needs to start and update one by push: the
/// push-to-start token (`pushToStartToken`) and each running activity's update token (`updateToken`); the page posts them to the server.
@objc(NativeLivePlugin)
public class NativeLivePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeLivePlugin"
    public let jsName = "NativeLive"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
    ]

    private var watching = Set<String>()

    override public func load() {
        Task { [weak self] in
            for await data in Activity<SkylingsActivityAttributes>.pushToStartTokenUpdates {
                self?.notifyListeners("pushToStartToken", data: ["token": Self.hex(data)])
            }
        }
        Task { [weak self] in
            for await activity in Activity<SkylingsActivityAttributes>.activityUpdates {
                self?.watch(activity)
            }
        }
        for activity in Activity<SkylingsActivityAttributes>.activities { watch(activity) }
    }

    private static func hex(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }

    private func watch(_ activity: Activity<SkylingsActivityAttributes>) {
        guard watching.insert(activity.id).inserted else { return }
        let id = activity.id
        Task { [weak self] in
            for await data in activity.pushTokenUpdates {
                self?.notifyListeners("updateToken", data: ["activityId": id, "token": Self.hex(data)])
            }
        }
    }

    private static func state(_ call: CAPPluginCall) -> SkylingsActivityAttributes.ContentState? {
        guard let s = call.getString("startsAt"), let e = call.getString("endsAt"), let start = parse(s), let end = parse(e), end > start else { return nil }
        let key = call.getString("skylingKey") ?? "ray"
        guard WidgetDay.skylingKeys.contains(key) else { return nil }
        let then = call.getString("then")
        if let then, then.count > WidgetDay.maxText { return nil }
        return .init(startsAt: start, endsAt: end, then: then, skylingKey: key, ended: call.getBool("ended") ?? false, icon: call.getString("icon").flatMap { $0.count <= 40 ? $0 : nil })
    }

    private static func parse(_ text: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: text) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: text)
    }

    /// { kind: "class" | "shift", title, startsAt, endsAt, then?, skylingKey } -> { activityId }
    @objc func start(_ call: CAPPluginCall) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            call.reject("Live Activities are off")
            return
        }
        guard let kind = call.getString("kind"), kind == "class" || kind == "shift", let title = call.getString("title"), !title.isEmpty,
              title.count <= WidgetDay.maxText, let state = Self.state(call) else {
            call.reject("Bad activity")
            return
        }
        if let running = Activity<SkylingsActivityAttributes>.activities.first(where: { $0.activityState == .active }) {
            call.resolve(["activityId": running.id]) // one at a time
            return
        }
        do {
            let activity = try Activity.request(
                attributes: SkylingsActivityAttributes(kind: kind, title: title),
                content: .init(state: state, staleDate: state.endsAt.addingTimeInterval(15 * 60)),
                pushType: .token
            )
            watch(activity)
            call.resolve(["activityId": activity.id])
        } catch {
            call.reject("Could not start")
        }
    }

    @objc func update(_ call: CAPPluginCall) {
        guard let state = Self.state(call) else {
            call.reject("Bad activity")
            return
        }
        let id = call.getString("activityId")
        let targets = Activity<SkylingsActivityAttributes>.activities.filter { id == nil || $0.id == id }
        Task {
            for a in targets { await a.update(.init(state: state, staleDate: state.endsAt.addingTimeInterval(15 * 60))) }
            call.resolve()
        }
    }

    /// Ends the activity; with `ended: true` and the end moment's words it stays a few minutes so the person can tap to catch the star.
    @objc func end(_ call: CAPPluginCall) {
        let id = call.getString("activityId")
        let final = Self.state(call)
        let targets = Activity<SkylingsActivityAttributes>.activities.filter { id == nil || $0.id == id }
        Task {
            for a in targets {
                if let final {
                    await a.end(.init(state: final, staleDate: nil), dismissalPolicy: .after(Date().addingTimeInterval(20 * 60)))
                } else {
                    await a.end(nil, dismissalPolicy: .immediate)
                }
            }
            call.resolve()
        }
    }

    /// Whether one is running (so the page starts none twice) and whether the person allows them.
    @objc func status(_ call: CAPPluginCall) {
        let running = Activity<SkylingsActivityAttributes>.activities.filter { $0.activityState == .active }
        call.resolve(["enabled": ActivityAuthorizationInfo().areActivitiesEnabled, "running": running.count, "activityId": running.first?.id ?? ""])
    }

    /// Sign-out: every running one ends at once.
    static func endAll() async {
        for a in Activity<SkylingsActivityAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
    }
}
