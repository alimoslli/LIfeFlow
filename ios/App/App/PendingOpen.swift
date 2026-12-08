import WebKit

/// A widget tap that arrives before the app's web view has finished its first load (the usual case: the app was closed). The validated path
/// waits here and is opened once, when the web view has loaded the site; then it is cleared. If the person isn't signed in, the site's own
/// redirect to sign-in handles it.
@MainActor
enum PendingOpen {
    static var path: String?

    /// Opens `path` now when the web view is already showing our site and idle; otherwise keeps it for `deliver`.
    static func open(_ path: String, in web: WKWebView?) {
        guard let host = WidgetStore.loadHost() else { return }
        if let web, !web.isLoading, web.url?.host == host, let url = URL(string: "https://\(host)\(path)") {
            web.load(URLRequest(url: url))
        } else {
            Self.path = path
        }
    }

    /// Called whenever the web view stops loading: once it shows our site, the waiting path is opened and forgotten.
    static func deliver(to web: WKWebView) {
        guard let path, let host = WidgetStore.loadHost(), web.url?.host == host, let url = URL(string: "https://\(host)\(path)") else { return }
        self.path = nil
        web.load(URLRequest(url: url))
    }
}
