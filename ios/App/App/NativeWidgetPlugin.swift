import Foundation
import Capacitor
import WidgetKit

/// Gives the home-screen widget its one line. The web page (signed in) fetches /api/widget/next and passes the answer here; this
/// plugin checks it, keeps it in the App Group and asks the widget to redraw. It makes no network call and holds no credential.
@objc(NativeWidgetPlugin)
public class NativeWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeWidgetPlugin"
    public let jsName = "NativeWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setNext", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
    ]

    @objc func setNext(_ call: CAPPluginCall) {
        guard let next = SkylingsShared.parse(
            line: call.getString("line"), state: call.getString("state"), validUntil: call.getString("validUntil"), asOf: call.getString("asOf")
        ) else {
            call.reject("Bad widget line")
            return
        }
        if SkylingsShared.load() != next {
            SkylingsShared.save(next)
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve()
    }

    /// On sign-out: the widget goes back to asking to open the app.
    @objc func clear(_ call: CAPPluginCall) {
        SkylingsShared.clear()
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
