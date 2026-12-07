import UIKit
import WebKit

/// The fallback for rendering the wheel and timeline pictures: one offscreen web view, with the app's own session and user agent, loads each
/// `/widget-frame...` page, waits for `window.__widgetFrameReady === true`, takes a snapshot at the frame's scale and stages the PNG in
/// frames-new/. All on the main actor; the web view is removed at the end.
@MainActor
enum FrameRenderer {
    struct Spec {
        let name: String
        let path: String
        let width: Double
        let height: Double
        let scale: Double
    }

    static let maxFrames = 48

    static func render(host: String, specs: [Spec], userAgent: String?, anchor: UIView?) async -> Int {
        guard let staging = WidgetStore.stagingDir, let window = anchor?.window ?? keyWindow() else { return 0 }
        let fm = FileManager.default
        try? fm.removeItem(at: staging)
        guard (try? fm.createDirectory(at: staging, withIntermediateDirectories: true)) != nil else { return 0 }

        let config = WKWebViewConfiguration()
        config.websiteDataStore = WKWebsiteDataStore.default() // the session cookie is there
        if let userAgent, !userAgent.isEmpty { config.applicationNameForUserAgent = userAgent }
        let web = WKWebView(frame: CGRect(x: -10000, y: -10000, width: 100, height: 100), configuration: config)
        web.isUserInteractionEnabled = false
        web.isOpaque = false
        window.addSubview(web)
        defer { web.removeFromSuperview() }

        let screenScale = window.traitCollection.displayScale
        var done = 0
        for spec in specs {
            guard let url = URL(string: "https://\(host)\(spec.path)") else { continue }
            web.frame = CGRect(x: -10000, y: -10000, width: spec.width, height: spec.height)
            web.load(URLRequest(url: url))
            guard await ready(web) else { continue }
            let snap = WKSnapshotConfiguration()
            snap.rect = CGRect(x: 0, y: 0, width: spec.width, height: spec.height)
            snap.snapshotWidth = NSNumber(value: spec.width * spec.scale / screenScale) // points on this screen, so the file is width x scale pixels
            guard let image = try? await web.takeSnapshot(configuration: snap) else { continue }
            let scaled = image.cgImage.map { UIImage(cgImage: $0, scale: spec.scale, orientation: .up) } ?? image
            guard let png = scaled.pngData(), (try? png.write(to: staging.appendingPathComponent(spec.name), options: .atomic)) != nil else { continue }
            done += 1
        }
        return done
    }

    /// Polls every 100 ms, up to 5 seconds.
    private static func ready(_ web: WKWebView) async -> Bool {
        for _ in 0..<50 {
            try? await Task.sleep(nanoseconds: 100_000_000)
            if let ok = try? await web.evaluateJavaScript("window.__widgetFrameReady === true") as? Bool, ok { return true }
        }
        return false
    }

    private static func keyWindow() -> UIWindow? {
        UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows).first { $0.isKeyWindow }
    }
}
