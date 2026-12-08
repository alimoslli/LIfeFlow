import Foundation

/// The widget's own calls to the server, with its own key. Only to the host the app saved; a 401 means the key is gone, and everything the
/// widget held is cleared. Compiled into both targets.
enum WidgetAPI {
    enum DayResult {
        case day(WidgetDay)
        case unauthorized
        case failed
    }

    private static func request(_ path: String, method: String, body: Data? = nil) -> URLRequest? {
        guard let host = WidgetStore.loadHost(), let key = WidgetStore.loadKey(), let url = URL(string: "https://\(host)\(path)") else { return nil }
        var r = URLRequest(url: url, timeoutInterval: 10)
        r.httpMethod = method
        r.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            r.httpBody = body
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        return r
    }

    private static func send(_ r: URLRequest) async -> (Data, HTTPURLResponse)? {
        let c = URLSessionConfiguration.ephemeral
        c.httpCookieStorage = nil
        c.httpShouldSetCookies = false
        c.urlCache = nil
        let session = URLSession(configuration: c)
        guard let (data, resp) = try? await session.data(for: r), let http = resp as? HTTPURLResponse else { return nil }
        return (data, http)
    }

    /// The sign-out call, built while the key still exists (the caller wipes right after and fires it without waiting).
    static func revokeRequest() -> URLRequest? { request("/api/native/widget-key", method: "DELETE") }

    static func fire(_ r: URLRequest) async { _ = await send(r) }

    static func fetchDay() async -> DayResult {
        guard let r = request("/api/widget/day", method: "GET") else { return .failed }
        guard let (data, http) = await send(r) else { return .failed }
        if http.statusCode == 401 {
            WidgetStore.clearAll()
            return .unauthorized
        }
        guard http.statusCode == 200, let day = WidgetDay.parse(data) else { return .failed }
        WidgetStore.saveDay(data)
        WidgetStore.clearTicks()
        return .day(day)
    }

    /// The server's answer for a tick (whether it is done now), or nil when it could not be reached or refused.
    static func tick(id: String, done: Bool) async -> Bool? {
        guard let body = try? JSONSerialization.data(withJSONObject: ["id": id, "done": done]),
              let r = request("/api/widget/tick", method: "POST", body: body) else { return nil }
        guard let (data, http) = await send(r) else { return nil }
        if http.statusCode == 401 {
            WidgetStore.clearAll()
            return nil
        }
        guard http.statusCode == 200, let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any], obj["ok"] as? Bool == true else { return nil }
        return obj["done"] as? Bool ?? done
    }
}
