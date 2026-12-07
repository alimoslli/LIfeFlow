import Foundation
import Capacitor
import HealthKit
import Security

/// Apple Health, read only. Reads exactly the eight daily totals the server's ingest accepts (steps, active energy, exercise minutes,
/// sleep, resting heart rate, weight, walking and running distance, mindful minutes) and posts them to /api/apple-health/ingest with the
/// person's own key. Nothing is written to Health, nothing else is read, and the data goes nowhere but that one address.
///
/// The key reaches this plugin once, from the signed-in web page over the Capacitor bridge (a native message, not a URL), and lives only in
/// the Keychain (this device, after first unlock). It is never returned to the page, logged or printed. Syncing runs when the app opens,
/// and when it comes back to the front; background delivery is not used.
@objc(NativeHealthPlugin)
public class NativeHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeHealthPlugin"
    public let jsName = "NativeHealth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAccess", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disconnect", returnType: CAPPluginReturnPromise),
    ]

    /// The sites the app may send Health data to: the same two as the universal links (src/lib/ios-app.ts; a test keeps them equal).
    static let hosts = ["app.skylingsapp.com", "skylingsapp.com", "lifeflowweb.com"]
    static let firstDays = 30
    static let maxDays = 62
    static let perRequest = 31
    static let minGap: TimeInterval = 600

    private let defaults = UserDefaults.standard
    private let store = HKHealthStore()

    // MARK: bridge

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["available": HKHealthStore.isHealthDataAvailable(), "connected": HealthStore.readKey() != nil && HealthStore.url() != nil])
    }

    /// The system's own Health question (what is read is listed there). Resolves when the person has answered it.
    @objc func requestAccess(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { call.reject("Health isn't available on this device"); return }
        Task {
            do {
                try await store.requestAuthorization(toShare: [], read: NativeHealthPlugin.readTypes)
                call.resolve()
            } catch {
                call.reject("Couldn't ask for Health access")
            }
        }
    }

    @objc func connect(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), NativeHealthPlugin.looksLikeKey(key),
              let raw = call.getString("origin"), let url = URL(string: raw), url.scheme == "https", let host = url.host,
              NativeHealthPlugin.hosts.contains(host) else {
            call.reject("Bad request")
            return
        }
        guard HealthStore.saveKey(key) else { call.reject("Couldn't keep the key"); return }
        defaults.set(host, forKey: "health.host")
        defaults.removeObject(forKey: "health.lastSyncDay")
        defaults.removeObject(forKey: "health.lastSyncAt")
        Task { call.resolve(await runSync(force: true)) }
    }

    @objc func sync(_ call: CAPPluginCall) {
        // The site may move to a new address one day: the web view's current origin (only one of our own two hosts, over https) replaces the stored host.
        if HealthStore.readKey() != nil, let raw = call.getString("origin"), let url = URL(string: raw), url.scheme == "https", let host = url.host, NativeHealthPlugin.hosts.contains(host) {
            defaults.set(host, forKey: "health.host")
        }
        Task { call.resolve(await runSync(force: false)) }
    }

    @objc func disconnect(_ call: CAPPluginCall) {
        HealthStore.wipe()
        call.resolve()
    }

    // MARK: key and place (HealthStore, below)

    static func looksLikeKey(_ k: String) -> Bool { HealthStore.looksLikeKey(k) }

    // MARK: what is read (the server's ingest accepts exactly these)

    static var readTypes: Set<HKObjectType> {
        [
            HKQuantityType(.stepCount), HKQuantityType(.activeEnergyBurned), HKQuantityType(.appleExerciseTime), HKQuantityType(.distanceWalkingRunning),
            HKQuantityType(.restingHeartRate), HKQuantityType(.bodyMass), HKCategoryType(.mindfulSession), HKCategoryType(.sleepAnalysis),
        ]
    }

    /// The server refuses a whole post when one value is past its limit (services/health.ts HEALTH_METRICS), so a value past it is left out.
    static let limits: [String: Double] = [
        "steps": 200_000, "activeEnergy": 20_000, "exerciseMinutes": 1440, "sleepHours": 24, "restingHeartRate": 250, "weightKg": 700, "distanceKm": 1000, "mindfulMinutes": 1440,
    ]

    private static func dayString(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }

    private enum Pick { case sum, average, latest }

    private func daily(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, _ pick: Pick, from: Date, to: Date) async -> [String: Double] {
        let options: HKStatisticsOptions = pick == .sum ? .cumulativeSum : (pick == .average ? .discreteAverage : .discreteMostRecent)
        return await withCheckedContinuation { cont in
            let q = HKStatisticsCollectionQuery(
                quantityType: HKQuantityType(id),
                quantitySamplePredicate: HKQuery.predicateForSamples(withStart: from, end: to),
                options: options,
                anchorDate: Calendar.current.startOfDay(for: from),
                intervalComponents: DateComponents(day: 1)
            )
            q.initialResultsHandler = { _, results, _ in
                var out = [String: Double]()
                results?.enumerateStatistics(from: from, to: to) { stat, _ in
                    let quantity = pick == .sum ? stat.sumQuantity() : (pick == .average ? stat.averageQuantity() : stat.mostRecentQuantity())
                    if let quantity = quantity { out[NativeHealthPlugin.dayString(stat.startDate)] = quantity.doubleValue(for: unit) }
                }
                cont.resume(returning: out)
            }
            self.store.execute(q)
        }
    }

    private func samples(_ type: HKCategoryType, from: Date, to: Date) async -> [HKCategorySample] {
        await withCheckedContinuation { cont in
            let q = HKSampleQuery(
                sampleType: type,
                predicate: HKQuery.predicateForSamples(withStart: from, end: to),
                limit: HKObjectQueryNoLimit,
                sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]
            ) { _, found, _ in cont.resume(returning: (found as? [HKCategorySample]) ?? []) }
            store.execute(q)
        }
    }

    /// Minutes with the intervals joined, so a watch and a phone that both logged the same night count it once.
    private static func joinedMinutes(_ spans: [(Date, Date)]) -> Double {
        var total = 0.0
        var current: (Date, Date)?
        for s in spans.sorted(by: { $0.0 < $1.0 }) {
            if let c = current, s.0 <= c.1 { current = (c.0, max(c.1, s.1)) } else {
                if let c = current { total += c.1.timeIntervalSince(c.0) }
                current = s
            }
        }
        if let c = current { total += c.1.timeIntervalSince(c.0) }
        return total / 60
    }

    /// Asleep time (not in-bed or awake), counted on the day the sleep ended.
    private func sleepHours(from: Date, to: Date) async -> [String: Double] {
        let asleep: Set<Int> = [
            HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue, HKCategoryValueSleepAnalysis.asleepCore.rawValue,
            HKCategoryValueSleepAnalysis.asleepDeep.rawValue, HKCategoryValueSleepAnalysis.asleepREM.rawValue,
        ]
        var byDay = [String: [(Date, Date)]]()
        for s in await samples(HKCategoryType(.sleepAnalysis), from: from, to: to) where asleep.contains(s.value) {
            byDay[NativeHealthPlugin.dayString(s.endDate), default: []].append((s.startDate, s.endDate))
        }
        return byDay.mapValues { NativeHealthPlugin.joinedMinutes($0) / 60 }
    }

    private func mindfulMinutes(from: Date, to: Date) async -> [String: Double] {
        var byDay = [String: [(Date, Date)]]()
        for s in await samples(HKCategoryType(.mindfulSession), from: from, to: to) {
            byDay[NativeHealthPlugin.dayString(s.startDate), default: []].append((s.startDate, s.endDate))
        }
        return byDay.mapValues { NativeHealthPlugin.joinedMinutes($0) }
    }

    // MARK: sync

    private func runSync(force: Bool) async -> [String: Any] {
        guard HKHealthStore.isHealthDataAvailable(), let key = HealthStore.readKey(), let url = HealthStore.url() else { return ["sent": 0, "connected": false] }
        let now = Date()
        if !force, let at = defaults.object(forKey: "health.lastSyncAt") as? Date, now.timeIntervalSince(at) < NativeHealthPlugin.minGap {
            return ["sent": 0, "connected": true, "skipped": true]
        }
        let cal = Calendar.current
        let today = cal.startOfDay(for: now)
        var back = NativeHealthPlugin.firstDays
        if let last = defaults.string(forKey: "health.lastSyncDay") {
            let f = DateFormatter()
            f.calendar = Calendar(identifier: .gregorian)
            f.locale = Locale(identifier: "en_US_POSIX")
            f.dateFormat = "yyyy-MM-dd"
            if let d = f.date(from: last), let n = cal.dateComponents([.day], from: d, to: today).day { back = min(NativeHealthPlugin.maxDays, max(2, n + 1)) }
        }
        let from = cal.date(byAdding: .day, value: -(back - 1), to: today) ?? today

        var days = [String: [String: Double]]()
        func put(_ metric: String, _ values: [String: Double]) {
            for (day, v) in values where v > 0 && v <= (NativeHealthPlugin.limits[metric] ?? 0) {
                days[day, default: [:]][metric] = (v * 10).rounded() / 10
            }
        }
        put("steps", await daily(.stepCount, .count(), .sum, from: from, to: now))
        put("activeEnergy", await daily(.activeEnergyBurned, .kilocalorie(), .sum, from: from, to: now))
        put("exerciseMinutes", await daily(.appleExerciseTime, .minute(), .sum, from: from, to: now))
        put("distanceKm", (await daily(.distanceWalkingRunning, .meter(), .sum, from: from, to: now)).mapValues { $0 / 1000 })
        put("restingHeartRate", await daily(.restingHeartRate, HKUnit.count().unitDivided(by: .minute()), .average, from: from, to: now))
        put("weightKg", await daily(.bodyMass, .gramUnit(with: .kilo), .latest, from: from, to: now))
        put("sleepHours", await sleepHours(from: from, to: now))
        put("mindfulMinutes", await mindfulMinutes(from: from, to: now))

        let entries = days.keys.sorted().map { ["date": $0, "metrics": days[$0]!] as [String: Any] }
        if entries.isEmpty {
            defaults.set(now, forKey: "health.lastSyncAt")
            return ["sent": 0, "connected": true]
        }
        var sent = 0
        var start = 0
        while start < entries.count {
            let chunk = Array(entries[start..<min(entries.count, start + NativeHealthPlugin.perRequest)])
            switch await post(["days": chunk], key: key, url: url) {
            case .ok: sent += chunk.count
            case .keyGone:
                HealthStore.wipe() // the key was revoked (disconnected elsewhere, or the account ended): stop
                return ["sent": sent, "connected": false]
            case .later: return ["sent": sent, "connected": true] // rate limited or offline: the next open tries again
            }
            start += NativeHealthPlugin.perRequest
        }
        defaults.set(now, forKey: "health.lastSyncAt")
        defaults.set(NativeHealthPlugin.dayString(now), forKey: "health.lastSyncDay")
        return ["sent": sent, "connected": true]
    }

    private enum Outcome { case ok, keyGone, later }

    private func post(_ body: [String: Any], key: String, url: URL) async -> Outcome {
        guard let data = try? JSONSerialization.data(withJSONObject: body) else { return .later }
        var req = URLRequest(url: url, timeoutInterval: 30)
        req.httpMethod = "POST"
        req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = data
        let session = URLSession(configuration: .ephemeral) // no cookies, no cache, nothing kept
        // A redirect is never followed (the key would go along in the Authorization header): it counts as "try later", never as "key gone".
        guard let (_, response) = try? await session.data(for: req, delegate: NoRedirect()), let http = response as? HTTPURLResponse else { return .later }
        switch http.statusCode {
        case 200: return .ok
        case 401: return .keyGone // a real 401 from our own host: the key was revoked
        default: return .later // 3xx, 429, 5xx, anything else
        }
    }
}

/// Refuses every redirect, so the person's key is never sent to an address the app didn't choose.
final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

/// Where the Apple Health key and its address live: the Keychain (this device, after first unlock) and the app's own defaults. Static, so
/// the account plugin can forget it all when the signed-in account changes.
enum HealthStore {
    private static let service = "com.skylingsapp.app.health"
    private static let account = "ingest-key"
    private static var query: [String: Any] { [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account] }

    static func looksLikeKey(_ k: String) -> Bool { k.range(of: "^lfh_[A-Za-z0-9_-]{32}$", options: .regularExpression) != nil }

    static func url() -> URL? {
        guard let host = UserDefaults.standard.string(forKey: "health.host"), NativeHealthPlugin.hosts.contains(host) else { return nil }
        return URL(string: "https://\(host)/api/apple-health/ingest")
    }

    static func saveKey(_ key: String) -> Bool {
        SecItemDelete(query as CFDictionary)
        var q = query
        q[kSecValueData as String] = Data(key.utf8)
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    static func readKey() -> String? {
        var q = query
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data, let k = String(data: d, encoding: .utf8), looksLikeKey(k) else { return nil }
        return k
    }

    /// The key, its address and the sync marks: gone.
    static func wipe() {
        SecItemDelete(query as CFDictionary)
        for k in ["health.host", "health.lastSyncDay", "health.lastSyncAt"] { UserDefaults.standard.removeObject(forKey: k) }
    }
}
