import Foundation
import Capacitor
import WidgetKit

/// Hands the widgets what they need through the App Group. The signed-in web page gives it the widget's own key and the site's host
/// (`setKey`: the key goes into the Keychain, shared with the widget through the App Group's access group), the day (`setDay`), and the
/// pictures of the wheel and the timeline its engine rendered (`setFrames`). Everything is checked before it is kept; this plugin makes no
/// network call. `clear` (sign-out) removes the key, the day, the pictures and the face, and ends any Live Activity.
@objc(NativeWidgetPlugin)
public class NativeWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeWidgetPlugin"
    public let jsName = "NativeWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setNext", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setKey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setDay", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setFrames", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "renderFrames", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
    ]

    private static let maxFrameBytes = 8 * 1024 * 1024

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

    /// The widget's key and the site's host (the page's own origin, which is the Capacitor server URL).
    @objc func setKey(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), WidgetStore.isKeyShape(key), let host = WidgetStore.cleanHost(call.getString("host") ?? "") else {
            call.reject("Bad widget key")
            return
        }
        guard WidgetStore.saveKey(key) else {
            call.reject("Could not keep the key")
            return
        }
        WidgetStore.saveHost(host)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    /// The day as the server's JSON text (checked strictly); the widget redraws from it.
    @objc func setDay(_ call: CAPPluginCall) {
        var data: Data?
        if let text = call.getString("json") {
            data = text.data(using: .utf8)
        } else if let object = call.getObject("json") {
            data = try? JSONSerialization.data(withJSONObject: object)
        }
        guard let data, WidgetDay.parse(data) != nil else {
            call.reject("Bad widget day")
            return
        }
        WidgetStore.saveDay(data)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    /// { manifest, files: [{ name, base64 }] }: the whole set replaces the old one at once.
    @objc func setFrames(_ call: CAPPluginCall) {
        guard let manifestObject = call.getObject("manifest"), let manifestData = try? JSONSerialization.data(withJSONObject: manifestObject),
              let manifest = FramesManifest.parse(manifestData), let list = call.getArray("files", JSObject.self) else {
            call.reject("Bad frames")
            return
        }
        var files: [(name: String, data: Data)] = []
        var total = 0
        var seen = Set<String>()
        for f in list {
            guard let name = f["name"] as? String, FramesManifest.safeName(name), name != "manifest.json", seen.insert(name).inserted,
                  let b64 = f["base64"] as? String, let data = Data(base64Encoded: b64) else {
                call.reject("Bad frame file")
                return
            }
            total += data.count
            guard total <= NativeWidgetPlugin.maxFrameBytes else {
                call.reject("Frames too large")
                return
            }
            files.append((name, data))
        }
        guard WidgetStore.replaceFrames(manifest: manifestData, files: files) else {
            call.reject("Could not keep the frames")
            return
        }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    /// { origin, frames: [{ name, path, width, height, scale }] }: draws each page (`/widget-frame...`) offscreen in a web view that shares the
    /// session, and stages the pictures in frames-new/. The page then calls setFrames({ manifest, files: [] }) to swap them in.
    @objc func renderFrames(_ call: CAPPluginCall) {
        guard let origin = call.getString("origin"), let host = WidgetStore.cleanHost(origin), host == WidgetStore.loadHost(),
              let list = call.getArray("frames", JSObject.self), list.count <= FrameRenderer.maxFrames else {
            call.reject("Bad frames")
            return
        }
        var specs: [FrameRenderer.Spec] = []
        for f in list {
            guard let name = f["name"] as? String, FramesManifest.safeName(name), name != "manifest.json", let path = f["path"] as? String,
                  path.hasPrefix("/widget-frame"), PushCenter.safePath(path) != nil, let w = (f["width"] as? NSNumber)?.doubleValue,
                  let h = (f["height"] as? NSNumber)?.doubleValue, let s = (f["scale"] as? NSNumber)?.doubleValue, (20...1200).contains(w),
                  (20...1200).contains(h), (1...3).contains(s) else {
                call.reject("Bad frame")
                return
            }
            specs.append(.init(name: name, path: path, width: w, height: h, scale: s))
        }
        let user = bridge?.config.appendedUserAgentString
        let anchor = bridge?.webView
        Task { @MainActor in
            let n = await FrameRenderer.render(host: host, specs: specs, userAgent: user, anchor: anchor)
            call.resolve(["ok": n == specs.count, "rendered": n])
        }
    }

    /// On sign-out: the widgets go back to asking to open the app, and nothing of the person stays in the App Group or the Keychain.
    @objc func clear(_ call: CAPPluginCall) {
        let revoke = WidgetAPI.revokeRequest() // best effort: tell the server first, never wait for it
        WidgetStore.clearAll()
        WidgetCenter.shared.reloadAllTimelines()
        if let revoke { Task.detached { await WidgetAPI.fire(revoke) } }
        Task {
            await NativeLivePlugin.endAll()
            call.resolve()
        }
    }
}
