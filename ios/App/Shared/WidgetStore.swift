import Foundation
import Security

/// Everything the widget and the app share through the App Group: the widget's own key (Keychain, access group = the App Group; Apple
/// allows an app group's name as a keychain access group name), the server's address (set by the app from the page's own origin, never
/// written in code), the last day, the face and step the person left it on, optimistic ticks, and the `frames/` folder of pictures.
enum WidgetStore {
    private static var defaults: UserDefaults? { UserDefaults(suiteName: SkylingsShared.group) }
    private static let hostKey = "widget.host"
    private static let dayKey = "widget.day"
    private static let uiKey = "widget.ui"
    private static let ticksKey = "widget.ticks"
    private static let keychainService = "skylings.widget.key"

    // MARK: key (Keychain only, never UserDefaults)

    static func isKeyShape(_ s: String) -> Bool {
        guard s.count == 47, s.hasPrefix("lfw_") else { return false }
        return s.dropFirst(4).unicodeScalars.allSatisfy {
            ($0.value >= 48 && $0.value <= 57) || ($0.value >= 65 && $0.value <= 90) || ($0.value >= 97 && $0.value <= 122) || $0 == "-" || $0 == "_"
        }
    }

    private static func baseQuery() -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: keychainService, kSecAttrAccount as String: "widget",
            kSecAttrAccessGroup as String: SkylingsShared.group,
        ]
    }

    @discardableResult
    static func saveKey(_ key: String) -> Bool {
        guard isKeyShape(key) else { return false }
        deleteKey()
        var q = baseQuery()
        q[kSecValueData as String] = Data(key.utf8)
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly // a Lock Screen widget refreshes while locked; the key never leaves this phone
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    static func loadKey() -> String? {
        var q = baseQuery()
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data, let s = String(data: data, encoding: .utf8), isKeyShape(s) else {
            return nil
        }
        migrateAccessibility()
        return s
    }

    /// An item saved before "this device only" is moved to it once (the key must not travel in a backup to another phone).
    private static func migrateAccessibility() {
        guard defaults?.bool(forKey: "widget.keyDeviceOnly") != true else { return }
        let update: [String: Any] = [kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        if SecItemUpdate(baseQuery() as CFDictionary, update as CFDictionary) == errSecSuccess { defaults?.set(true, forKey: "widget.keyDeviceOnly") }
    }

    static func deleteKey() {
        SecItemDelete(baseQuery() as CFDictionary)
    }

    // MARK: server address

    /// A bare host name from a host or an https URL; nothing else (no port, user or path), so the key can only go to a plain https host.
    static func cleanHost(_ raw: String) -> String? {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if s.contains("://") {
            guard let url = URL(string: s), url.scheme == "https", url.user == nil, url.port == nil, let h = url.host else { return nil }
            s = h
        }
        guard s.count >= 3, s.count <= 100, s.contains("."), !s.hasPrefix("."), !s.hasSuffix("."), !s.contains("..") else { return nil }
        guard s.unicodeScalars.allSatisfy({ ($0.value >= 48 && $0.value <= 57) || ($0.value >= 97 && $0.value <= 122) || $0 == "." || $0 == "-" }) else { return nil }
        return s
    }

    static func saveHost(_ host: String) {
        defaults?.set(host, forKey: hostKey)
    }

    static func loadHost() -> String? {
        guard let h = defaults?.string(forKey: hostKey) else { return nil }
        return cleanHost(h)
    }

    /// What a tap on a widget opens: `skylings://open?path=<url-encoded path>`. The app takes only a path that starts with a single "/" and
    /// loads it on the saved host; nothing else travels in the link. (An https link would open Safari: the link file doesn't list these paths.)
    static func link(_ path: String) -> URL? {
        guard loadHost() != nil, isAllowedOpenPath(path),
              let enc = path.addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { return nil }
        return URL(string: "skylings://open?path=\(enc)")
    }

    static func stopLink(_ id: String) -> URL? {
        link(isStopId(id) ? "/today?stop=\(id)" : "/today")
    }

    /// A stop's id as the widget sends it: letters, digits, colon, underscore, dash; at most 120.
    static func isStopId(_ id: String) -> Bool {
        guard !id.isEmpty, id.count <= 120 else { return false }
        return id.unicodeScalars.allSatisfy { ($0.value >= 48 && $0.value <= 58) || ($0.value >= 65 && $0.value <= 90) || ($0.value >= 97 && $0.value <= 122) || $0 == "_" || $0 == "-" }
    }

    /// The only paths a widget tap may open: Today, one stop on Today, and the voice chat.
    static func isAllowedOpenPath(_ p: String) -> Bool {
        if p == "/today" || p == "/jarvis?voice=1" { return true }
        let stop = "/today?stop="
        return p.hasPrefix(stop) && isStopId(String(p.dropFirst(stop.count)))
    }

    /// The path a `skylings://open` link carries, when it is a plain path on our own site; nil for anything else.
    static func pathFromOpenLink(_ url: URL) -> String? {
        guard url.scheme == "skylings", url.host == "open", let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              let raw = items.first(where: { $0.name == "path" })?.value, isAllowedOpenPath(raw) else { return nil }
        return raw
    }

    /// Where the renderer stages pictures before they are swapped in.
    static var stagingDir: URL? { containerURL?.appendingPathComponent("frames-new", isDirectory: true) }

    // MARK: day, face, ticks

    static func saveDay(_ data: Data) {
        defaults?.set(data, forKey: dayKey)
    }

    static func loadDay() -> WidgetDay? {
        guard let d = defaults?.data(forKey: dayKey) else { return nil }
        return WidgetDay.parse(d)
    }

    static func loadUI() -> WidgetUIState {
        guard let d = defaults?.data(forKey: uiKey), let s = try? JSONDecoder().decode(WidgetUIState.self, from: d) else { return WidgetUIState() }
        return s
    }

    static func saveUI(_ s: WidgetUIState) {
        if let d = try? JSONEncoder().encode(s) { defaults?.set(d, forKey: uiKey) }
    }

    static func loadTicks() -> [String: Bool] {
        (defaults?.dictionary(forKey: ticksKey) as? [String: Bool]) ?? [:]
    }

    static func setTick(_ id: String, _ done: Bool?) {
        var t = loadTicks()
        if let done { t[id] = done } else { t.removeValue(forKey: id) }
        defaults?.set(t, forKey: ticksKey)
    }

    static func clearTicks() {
        defaults?.removeObject(forKey: ticksKey)
    }

    /// Sign-out and a refused key: key, address, day, frames, face and ticks all go.
    static func clearAll() {
        deleteKey()
        for k in [dayKey, uiKey, ticksKey, hostKey, "widget.keyDeviceOnly"] { defaults?.removeObject(forKey: k) }
        SkylingsShared.clear()
        try? FileManager.default.removeItem(at: framesDir)
    }

    // MARK: frames

    static var containerURL: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: SkylingsShared.group) }
    static var framesDir: URL { (containerURL ?? FileManager.default.temporaryDirectory).appendingPathComponent("frames", isDirectory: true) }

    static func loadManifest() -> FramesManifest? {
        guard let d = try? Data(contentsOf: framesDir.appendingPathComponent("manifest.json")) else { return nil }
        return FramesManifest.parse(d)
    }

    static func frameURL(_ name: String) -> URL? {
        FramesManifest.safeName(name) ? framesDir.appendingPathComponent(name) : nil
    }

    /// The skyling's face picture the web page handed over (`face.png`, and `face-white.png` for the Lock Screen).
    static func faceURL(white: Bool) -> URL? {
        let u = framesDir.appendingPathComponent(white ? "face-white.png" : "face.png")
        return FileManager.default.fileExists(atPath: u.path) ? u : nil
    }

    /// The pixel icon the web page handed over for a stop's icon key (nil: the view draws a small dot).
    static func iconURL(_ key: String, white: Bool) -> URL? {
        guard let name = loadManifest()?.iconName(key, white: white), let u = frameURL(name), FileManager.default.fileExists(atPath: u.path) else { return nil }
        return u
    }

    /// Replaces the whole set at once: written to `frames-new/`, then swapped in.
    static func replaceFrames(manifest: Data, files: [(name: String, data: Data)]) -> Bool {
        guard let root = containerURL else { return false }
        let fm = FileManager.default
        let fresh = root.appendingPathComponent("frames-new", isDirectory: true)
        let old = root.appendingPathComponent("frames-old", isDirectory: true)
        do {
            // Files already staged in frames-new (by the native renderer) are kept; the manifest's files must all be there.
            try fm.createDirectory(at: fresh, withIntermediateDirectories: true)
            for f in files { try f.data.write(to: fresh.appendingPathComponent(f.name), options: .atomic) }
            try manifest.write(to: fresh.appendingPathComponent("manifest.json"), options: .atomic)
            if let m = FramesManifest.parse(manifest) {
                let names = m.frames.map(\.name) + (m.icons ?? []).map(\.name)
                guard names.allSatisfy({ fm.fileExists(atPath: fresh.appendingPathComponent($0).path) }) else { throw CocoaError(.fileNoSuchFile) }
            }
            try? fm.removeItem(at: old)
            if fm.fileExists(atPath: framesDir.path) { try fm.moveItem(at: framesDir, to: old) }
            try fm.moveItem(at: fresh, to: framesDir)
            try? fm.removeItem(at: old)
            return true
        } catch {
            try? fm.removeItem(at: fresh)
            return false
        }
    }
}
