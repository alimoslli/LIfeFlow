import Foundation

/// What the app hands the home-screen widget through the App Group: one line, when it stops being true and when it was worked out.
/// No session, no key, no money, no place: the widget holds nothing it could be asked to give away. Compiled into both targets.
enum SkylingsShared {
    static let group = "group.com.skylingsapp.app" // src/lib/ios-app.ts IOS_APP_GROUP (a test keeps them equal)
    private static let key = "widget.next"
    static let states: Set<String> = ["next", "now", "later", "none"]
    static let maxLine = 300

    struct Next: Codable, Equatable {
        var line: String
        var state: String
        var validUntil: Date?
        var asOf: Date
    }

    private static var defaults: UserDefaults? { UserDefaults(suiteName: group) }

    static func load() -> Next? {
        guard let data = defaults?.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(Next.self, from: data)
    }

    static func save(_ next: Next) {
        guard let data = try? JSONEncoder().encode(next) else { return }
        defaults?.set(data, forKey: key)
    }

    static func clear() {
        defaults?.removeObject(forKey: key)
    }

    /// Only a short plain line in a known state is kept; anything else is refused.
    static func parse(line: String?, state: String?, validUntil: String?, asOf: String?) -> Next? {
        guard let line = line?.trimmingCharacters(in: .whitespacesAndNewlines), !line.isEmpty, line.count <= maxLine,
              let state = state, states.contains(state), let asOfText = asOf else { return nil }
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let plain = ISO8601DateFormatter()
        func date(_ s: String) -> Date? { f.date(from: s) ?? plain.date(from: s) }
        guard let asOfDate = date(asOfText) else { return nil }
        var until: Date?
        if let v = validUntil {
            guard let d = date(v) else { return nil }
            until = d
        }
        return Next(line: line, state: state, validUntil: until, asOf: asOfDate)
    }
}
