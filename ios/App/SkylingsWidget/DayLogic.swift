import SwiftUI
import WidgetKit

/// One moment of the widget: the saved day, which face and step are showing, and the ticks made on the widget that the server hasn't confirmed yet.
struct DayEntry: TimelineEntry {
    let date: Date
    let day: WidgetDay?
    let ui: WidgetUIState
    let ticks: [String: Bool]

    var step: Int? {
        guard let day, let s = ui.step(at: date), day.items.indices.contains(s) else { return nil }
        return s
    }

    /// The moment the picture shows: now, or the start of the stop the person stepped to.
    var shownTime: Date {
        if let day, let s = step { return day.items[s].startsAt }
        return date
    }
}

/// The words of one widget: a small label, the name, a clock time first, and a soft second line only when the thing is still ahead.
struct Words {
    var head: String
    var title: String
    var time: String
    var softDate: Date?
    var index: Int?
}

enum DayLogic {
    static let accent = Color(hex: 0xF5A524) // the app's sun-path orange
    static let night = Color(hex: 0x152643) // the app's night colour

    static func clock(_ d: Date, tz: String?) -> String {
        let f = DateFormatter()
        f.dateStyle = .none
        f.timeStyle = .short
        f.timeZone = tz.flatMap { TimeZone(identifier: $0) } ?? .current
        return f.string(from: d)
    }

    /// "9 PM" on the hour, "10:50 AM" otherwise (the Dynamic Island's small words).
    static func short(_ d: Date) -> String {
        let minute = Calendar.current.component(.minute, from: d)
        return minute == 0 ? d.formatted(.dateTime.hour()) : d.formatted(.dateTime.hour().minute())
    }

    static func current(_ day: WidgetDay, at date: Date) -> Int? {
        day.items.indices.first { i in
            let it = day.items[i]
            guard !it.done, it.startsAt <= date, let end = it.endsAt else { return false }
            return end > date
        }
    }

    static func upcoming(_ day: WidgetDay, at date: Date) -> Int? {
        day.items.indices.first { !day.items[$0].done && day.items[$0].startsAt > date }
    }

    /// Where a step starts from: the thing happening now, else the next one, else the last of the day.
    static func baseIndex(_ day: WidgetDay, at date: Date) -> Int? {
        current(day, at: date) ?? upcoming(day, at: date) ?? day.items.indices.last
    }

    static func isDue(_ it: WidgetDay.Item) -> Bool { it.kind == "due" || it.kind == "assignment" }

    static func timeText(_ it: WidgetDay.Item, at date: Date, tz: String) -> String {
        if let end = it.endsAt, it.startsAt <= date, end > date { return (it.kind == "shift" ? "off at " : "until ") + clock(end, tz: tz) }
        return (isDue(it) ? "due " : "") + clock(it.startsAt, tz: tz)
    }

    /// The words of the widget. `home` is true only for the Home Screen widgets, which may show an item's own words (`homeTitle`); the Lock
    /// Screen and the Live Activity call it with `home: false` and get `title` only.
    static func words(_ e: DayEntry, home: Bool = false) -> Words {
        guard let day = e.day else { return Words(head: "Skylings", title: "Open Skylings", time: "to see your day") }
        func name(_ it: WidgetDay.Item) -> String { home ? WidgetDay.homeText(title: it.title, homeTitle: it.homeTitle) : it.title }
        if let s = e.step {
            let it = day.items[s]
            let live = it.startsAt <= e.shownTime && (it.endsAt ?? .distantPast) > e.shownTime
            return Words(head: live ? "Now" : "Stop \(s + 1)", title: name(it), time: timeText(it, at: it.startsAt, tz: day.tz), softDate: nil, index: s)
        }
        if let c = current(day, at: e.date) {
            return Words(head: "Now", title: name(day.items[c]), time: timeText(day.items[c], at: e.date, tz: day.tz), softDate: nil, index: c)
        }
        if let n = upcoming(day, at: e.date) {
            let it = day.items[n]
            return Words(head: "Next", title: name(it), time: timeText(it, at: e.date, tz: day.tz), softDate: it.startsAt, index: n)
        }
        if let t = day.tomorrowFirst {
            return Words(head: "Tomorrow", title: t.title, time: clock(t.startsAt, tz: day.tz), softDate: nil, index: nil)
        }
        return Words(head: "All clear", title: "Nothing else today", time: "", softDate: nil, index: nil)
    }

    /// The moments the picture changes honestly: now, every 15 minutes, each start and end ahead, and when a step runs out.
    static func entries(day: WidgetDay?, ui: WidgetUIState, ticks: [String: Bool], now: Date) -> [DayEntry] {
        var moments: Set<TimeInterval> = [now.timeIntervalSince1970]
        for k in 1...24 { moments.insert(now.addingTimeInterval(Double(k) * 15 * 60).timeIntervalSince1970) }
        if let day {
            let horizon = now.addingTimeInterval(12 * 3600)
            for it in day.items {
                for d in [it.startsAt, it.endsAt].compactMap({ $0 }) where d > now && d < horizon { moments.insert(d.timeIntervalSince1970) }
            }
        }
        if let set = ui.stepSetAt {
            let end = set.addingTimeInterval(WidgetUIState.stepLife)
            if end > now { moments.insert(end.timeIntervalSince1970) }
        }
        return moments.sorted().prefix(40).map { t in
            let date = Date(timeIntervalSince1970: t)
            var u = ui
            if u.step(at: date) == nil {
                u.stepIndex = nil
                u.stepSetAt = nil
            }
            return DayEntry(date: date, day: day, ui: u, ticks: ticks)
        }
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

struct DayProvider: TimelineProvider {
    private struct Done: @unchecked Sendable {
        let call: (Timeline<DayEntry>) -> Void
    }

    func placeholder(in context: Context) -> DayEntry {
        DayEntry(date: Date(), day: nil, ui: WidgetUIState(), ticks: [:])
    }

    func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
        completion(DayEntry(date: Date(), day: context.isPreview ? nil : Self.fresh(WidgetStore.loadDay(), Date()), ui: WidgetStore.loadUI(), ticks: WidgetStore.loadTicks()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
        let done = Done(call: completion)
        Task {
            let now = Date()
            var day = WidgetStore.loadDay()
            // A flip or a step reuses what is stored; only a day older than five minutes is fetched again.
            if WidgetStore.loadKey() != nil, day == nil || now.timeIntervalSince(day!.asOf) > 300 {
                switch await WidgetAPI.fetchDay() {
                case .day(let d): day = d
                case .unauthorized: day = nil
                case .failed: break
                }
            }
            let entries = DayLogic.entries(day: Self.fresh(day, now), ui: WidgetStore.loadUI(), ticks: WidgetStore.loadTicks(), now: now)
            done.call(Timeline(entries: entries, policy: .after(now.addingTimeInterval(15 * 60))))
        }
    }

    /// A day older than a day is never shown: the thing may have been deleted or the account closed on another device.
    static func fresh(_ day: WidgetDay?, _ now: Date) -> WidgetDay? {
        guard let day, now.timeIntervalSince(day.asOf) <= 24 * 3600 else { return nil }
        return day
    }
}
