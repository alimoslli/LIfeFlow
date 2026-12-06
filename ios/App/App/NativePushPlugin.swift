import Foundation
import Capacitor
import UIKit
import UserNotifications

extension Notification.Name {
    static let skylingsDidRegisterForPush = Notification.Name("SkylingsDidRegisterForPush")
    static let skylingsDidFailToRegisterForPush = Notification.Name("SkylingsDidFailToRegisterForPush")
    static let skylingsOpenedNotification = Notification.Name("SkylingsOpenedNotification")
}

/// What is kept between the system's callbacks and the web page: the phone's latest token and a tapped notification's path.
/// A path is kept only if it is a path on our own site (starts with a single "/"), so a push can never send the app elsewhere.
final class PushCenter: NSObject, UNUserNotificationCenterDelegate {
    static let shared = PushCenter()
    var token: String?
    private var pendingPath: String?

    /// "sandbox" for a build run from Xcode (debug), "production" for an archive (TestFlight and the store), matching the
    /// aps-environment Xcode signs the build with. The server sends to Apple's matching host.
    static var environment: String {
        #if DEBUG
        return "sandbox"
        #else
        return "production"
        #endif
    }

    static func safePath(_ raw: Any?) -> String? {
        guard let s = raw as? String, !s.isEmpty, s.count <= 500, s.hasPrefix("/"), !s.hasPrefix("//"), !s.contains("\\") else { return nil }
        if s.unicodeScalars.contains(where: { $0.value < 0x20 || $0.value == 0x7f }) { return nil }
        return s
    }

    func take() -> String? {
        let p = pendingPath
        pendingPath = nil
        return p
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        if let path = PushCenter.safePath(response.notification.request.content.userInfo["url"]) {
            pendingPath = path
            NotificationCenter.default.post(name: .skylingsOpenedNotification, object: nil)
        }
        completionHandler()
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }
}

/// Notifications in the app: the permission question (only when the web page's calm ask calls for it), the APNs token and a tapped
/// notification's path. The token goes to the server from the web page, over the signed-in session; this plugin never calls out.
@objc(NativePushPlugin)
public class NativePushPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativePushPlugin"
    public let jsName = "NativePush"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "register", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takeOpenedPath", returnType: CAPPluginReturnPromise),
    ]

    override public func load() {
        UNUserNotificationCenter.current().delegate = PushCenter.shared
        NotificationCenter.default.addObserver(self, selector: #selector(gotToken), name: .skylingsDidRegisterForPush, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(wasOpened), name: .skylingsOpenedNotification, object: nil)
    }

    @objc private func gotToken() {
        notifyListeners("token", data: ["token": PushCenter.shared.token ?? "", "environment": PushCenter.environment])
    }

    @objc private func wasOpened() {
        notifyListeners("open", data: [:])
    }

    private static func permissionName(_ s: UNAuthorizationStatus) -> String {
        switch s {
        case .authorized, .provisional, .ephemeral: return "granted"
        case .denied: return "denied"
        default: return "prompt"
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            var out: [String: Any] = ["permission": NativePushPlugin.permissionName(settings.authorizationStatus), "environment": PushCenter.environment]
            if let t = PushCenter.shared.token { out["token"] = t }
            call.resolve(out)
        }
    }

    @objc func requestPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound]) { granted, _ in
            call.resolve(["permission": granted ? "granted" : "denied"])
        }
    }

    /// Asks the system for the token (no question to the person); it comes back as the "token" event and in `status`.
    @objc func register(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            UIApplication.shared.registerForRemoteNotifications()
            call.resolve()
        }
    }

    @objc func takeOpenedPath(_ call: CAPPluginCall) {
        if let p = PushCenter.shared.take() { call.resolve(["path": p]) } else { call.resolve() }
    }
}
