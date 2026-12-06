import Foundation
import Capacitor
import WidgetKit

/// Which account the app holds things for. The web page tells the app, on every open, who it is signed in as (a short hash of the user id,
/// never the email) or that nobody is. When that is not the account the Apple Health key, the widget line and the notification choice
/// were made for, the app forgets them, so a session that ended without the Sign out button (it expired, "sign out everywhere", a
/// suspension, a password reset) never leaves the next person on this phone with someone else's connection.
///
/// It also keeps, in the phone's own storage rather than the web page's (which the system may clear), the notification "off" mark and the
/// marks for removals the server hasn't confirmed yet, so they are retried on the next open.
@objc(NativeAccountPlugin)
public class NativeAccountPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeAccountPlugin"
    public let jsName = "NativeAccount"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "bind", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "flags", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPushOff", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPending", returnType: CAPPluginReturnPromise),
    ]

    private static let d = UserDefaults.standard
    private static let accountKey = "account.id"
    private static let pushOffKey = "push.off"
    private static let pending = ["push": "pending.push", "health": "pending.health"]

    private static func valid(_ s: String?) -> String? {
        guard let s = s, s.range(of: "^[0-9a-f]{16,64}$", options: .regularExpression) != nil else { return nil }
        return s
    }

    /// `account` is the hash, or nothing when signed out. A different account (or none) forgets what the last one connected.
    @objc func bind(_ call: CAPPluginCall) {
        let next = NativeAccountPlugin.valid(call.getString("account"))
        let prev = NativeAccountPlugin.d.string(forKey: NativeAccountPlugin.accountKey)
        var wiped = false
        if prev != next {
            // what the last account connected is still owed a removal at the server (its Apple Health key, this phone's notification token);
            // it is done when that account is signed in again here
            if let prev = prev {
                if HealthStore.readKey() != nil { NativeAccountPlugin.d.set(prev, forKey: NativeAccountPlugin.pending["health"]!) }
                NativeAccountPlugin.d.set(prev, forKey: NativeAccountPlugin.pending["push"]!)
            }
            HealthStore.wipe()
            SkylingsShared.clear()
            WidgetCenter.shared.reloadAllTimelines()
            NativeAccountPlugin.d.set(true, forKey: NativeAccountPlugin.pushOffKey) // the next account asks for itself
            wiped = true
        }
        if let next = next {
            NativeAccountPlugin.d.set(next, forKey: NativeAccountPlugin.accountKey)
            // a removal still owed for another account can't be done under this one's session
            for key in NativeAccountPlugin.pending.values where NativeAccountPlugin.d.string(forKey: key) != next { NativeAccountPlugin.d.removeObject(forKey: key) }
        } else {
            NativeAccountPlugin.d.removeObject(forKey: NativeAccountPlugin.accountKey) // signed out: marks owed to the last account wait for it to come back
        }
        call.resolve(["wiped": wiped])
    }

    /// "pushOff": notifications turned off here; "pending": removals the server hasn't confirmed, only those owed for the account now signed in.
    @objc func flags(_ call: CAPPluginCall) {
        let me = NativeAccountPlugin.d.string(forKey: NativeAccountPlugin.accountKey)
        var owed = [String: Bool]()
        for (what, key) in NativeAccountPlugin.pending { owed[what] = me != nil && NativeAccountPlugin.d.string(forKey: key) == me }
        call.resolve(["pushOff": NativeAccountPlugin.d.bool(forKey: NativeAccountPlugin.pushOffKey), "pending": owed])
    }

    @objc func setPushOff(_ call: CAPPluginCall) {
        NativeAccountPlugin.d.set(call.getBool("off") ?? false, forKey: NativeAccountPlugin.pushOffKey)
        call.resolve()
    }

    /// A removal (the notification token on the server, the Apple Health key on the server) is owed for the account signed in now, or done.
    @objc func setPending(_ call: CAPPluginCall) {
        guard let what = call.getString("what"), let key = NativeAccountPlugin.pending[what] else { call.reject("Bad request"); return }
        if call.getBool("on") ?? false, let me = NativeAccountPlugin.d.string(forKey: NativeAccountPlugin.accountKey) {
            NativeAccountPlugin.d.set(me, forKey: key)
        } else {
            NativeAccountPlugin.d.removeObject(forKey: key)
        }
        call.resolve()
    }
}
