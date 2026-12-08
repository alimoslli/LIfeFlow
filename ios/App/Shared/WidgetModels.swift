import Foundation

/// What the widget reads from GET /api/widget/day (contract v1). Strict: a wrong version, an unknown kind or skyling, too many items or an
/// over-long string means the whole answer is refused (the widget then keeps what it had). Compiled into both targets.
struct WidgetDay: Codable, Equatable, Sendable {
    struct Skyling: Codable, Equatable, Sendable {
        var key: String
        var name: String
    }

    struct Item: Codable, Equatable, Sendable, Identifiable {
        var id: String
        var kind: String
        var title: String
        var homeTitle: String?
        var icon: String
        var startsAt: Date
        var endsAt: Date?
        var done: Bool
        var tickable: Bool
    }

    struct Todo: Codable, Equatable, Sendable, Identifiable {
        var id: String
        var title: String
        var homeTitle: String?
        var due: String
        var done: Bool
    }

    struct Clash: Codable, Equatable, Sendable {
        var headline: String
        var detail: String
        var fixUrl: String
    }

    struct Tomorrow: Codable, Equatable, Sendable {
        var title: String
        var startsAt: Date
    }

    var v: Int
    var asOf: Date
    var tz: String
    var skyling: Skyling
    var moneyLock: Bool
    var items: [Item]
    var next: Int?
    var now: Int?
    var todos: [Todo]
    var starWaiting: Bool
    var clash: Clash?
    var tomorrowFirst: Tomorrow?
    var then: String?

    /// The words the Home Screen widgets show (the item's own words when the server sent them). The Lock Screen, the inline widget and the
    /// Live Activity never use these: they show `title` only.
    static func homeText(title: String, homeTitle: String?) -> String { homeTitle ?? title }

    static let kinds: Set<String> = ["class", "shift", "event", "assignment", "task", "due"]
    static let skylingKeys: Set<String> = ["ray", "dawn", "goldie", "star", "moon"]
    static let maxItems = 16
    static let maxTodos = 3
    static let maxText = 120

    static func decoder() -> JSONDecoder {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .custom { decoder in
            let s = try decoder.singleValueContainer().decode(String.self)
            let f = ISO8601DateFormatter()
            f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let date = f.date(from: s) { return date }
            f.formatOptions = [.withInternetDateTime]
            if let date = f.date(from: s) { return date }
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "bad date"))
        }
        return d
    }

    /// Decodes and checks; nil when anything is off.
    static func parse(_ data: Data) -> WidgetDay? {
        guard data.count <= 200_000, let day = try? decoder().decode(WidgetDay.self, from: data), day.isValid else { return nil }
        return day
    }

    private static func ok(_ s: String, _ max: Int = maxText) -> Bool { s.count <= max }

    var isValid: Bool {
        guard v == 1, TimeZone(identifier: tz) != nil, WidgetDay.skylingKeys.contains(skyling.key), WidgetDay.ok(skyling.name, 40),
              items.count <= WidgetDay.maxItems, todos.count <= WidgetDay.maxTodos else { return false }
        for i in items {
            guard WidgetDay.kinds.contains(i.kind), WidgetDay.ok(i.title), WidgetDay.ok(i.homeTitle ?? ""), WidgetDay.ok(i.icon, 40), WidgetDay.ok(i.id, 200) else { return false }
        }
        for t in todos { guard WidgetDay.ok(t.title), WidgetDay.ok(t.homeTitle ?? ""), WidgetDay.ok(t.due, 30), WidgetDay.ok(t.id, 200) else { return false } }
        if let n = next, !(0..<items.count).contains(n) { return false }
        if let n = now, !(0..<items.count).contains(n) { return false }
        if let c = clash {
            guard WidgetDay.ok(c.headline), WidgetDay.ok(c.detail), WidgetDay.ok(c.fixUrl, 500), c.fixUrl.hasPrefix("/"), !c.fixUrl.hasPrefix("//"),
                  !c.fixUrl.contains("\\") else { return false }
        }
        if let t = tomorrowFirst, !WidgetDay.ok(t.title) { return false }
        if let t = then, !WidgetDay.ok(t) { return false }
        return true
    }
}

/// The manifest the web page hands over with the frames (contract): which picture shows which face, size and moment.
struct FramesManifest: Codable, Equatable, Sendable {
    struct Frame: Codable, Equatable, Sendable {
        var face: String
        var size: String
        var at: Date
        var name: String
    }

    /// A pixel icon for a stop: `key` is the stop's icon key, `name` its PNG (`icon-<key>.png`; the white Lock Screen one is `icon-<key>-white.png`).
    struct Icon: Codable, Equatable, Sendable {
        var key: String
        var name: String
    }

    var v: Int
    var asOf: Date
    var frames: [Frame]
    var icons: [Icon]?

    static let faces: Set<String> = ["wheel", "line"]
    static let sizes: Set<String> = ["small", "medium", "large"]
    static let maxFrames = 48 * 6 + 16

    /// A file name is plain: letters, digits, dot, dash, underscore, never a path.
    static func safeName(_ s: String) -> Bool {
        guard !s.isEmpty, s.count <= 80, !s.contains("..") else { return false }
        return s.unicodeScalars.allSatisfy {
            ($0.value >= 48 && $0.value <= 57) || ($0.value >= 65 && $0.value <= 90) || ($0.value >= 97 && $0.value <= 122) || $0 == "." || $0 == "-" || $0 == "_"
        }
    }

    static func parse(_ data: Data) -> FramesManifest? {
        guard data.count <= 200_000, let m = try? WidgetDay.decoder().decode(FramesManifest.self, from: data), m.v == 1, m.frames.count <= maxFrames, (m.icons?.count ?? 0) <= maxIcons else { return nil }
        for f in m.frames { guard faces.contains(f.face), sizes.contains(f.size), safeName(f.name) else { return nil } }
        for i in m.icons ?? [] { guard i.key.count <= 40, !i.key.isEmpty, safeName(i.name), safeName(whiteName(i.name)) else { return nil } }
        return m
    }

    static let maxIcons = 64

    /// `icon-x.png` -> `icon-x-white.png`.
    static func whiteName(_ name: String) -> String {
        name.hasSuffix(".png") ? String(name.dropLast(4)) + "-white.png" : name + "-white"
    }

    /// The icon file for a stop's icon key, if one was handed over.
    func iconName(_ key: String, white: Bool) -> String? {
        guard let i = icons?.first(where: { $0.key == key }) else { return nil }
        return white ? FramesManifest.whiteName(i.name) : i.name
    }

    /// The nearest frame at or before `time` for this face and size, no more than an hour older; nil means "draw the plain sky".
    func pick(face: String, size: String, at time: Date) -> Frame? {
        let best = frames.filter { $0.face == face && $0.size == size && $0.at <= time }.max { $0.at < $1.at }
        guard let b = best, time.timeIntervalSince(b.at) <= 3600 else { return nil }
        return b
    }
}

/// Which face the widget shows and which stop it has been stepped to; a step resets after ten minutes.
struct WidgetUIState: Codable, Equatable, Sendable {
    var face: String = "wheel"
    var stepIndex: Int?
    var stepSetAt: Date?
    static let stepLife: TimeInterval = 10 * 60

    /// The step that still counts at `date`.
    func step(at date: Date) -> Int? {
        guard let i = stepIndex, let set = stepSetAt, date >= set, date.timeIntervalSince(set) < WidgetUIState.stepLife else { return nil }
        return i
    }
}
