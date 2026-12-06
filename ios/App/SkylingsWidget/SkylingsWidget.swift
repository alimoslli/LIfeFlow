import SwiftUI
import WidgetKit

/// "What's next" on the home screen: the same next real thing Today's note says, in plain words with its time. The widget holds no
/// session and makes no request; the app hands it one line through the App Group. When the line is old it says "as of" with the time,
/// and once the thing it names has started it stops claiming it is next. No money, no place, and the words are marked private so they
/// are hidden while the phone is locked if the person's Lock Screen settings ask for that.
struct NextEntry: TimelineEntry {
    let date: Date
    let next: SkylingsShared.Next?
}

struct NextProvider: TimelineProvider {
    func placeholder(in context: Context) -> NextEntry {
        NextEntry(date: Date(), next: .init(line: "Next: Calculus at 10:00 AM", state: "next", validUntil: nil, asOf: Date()))
    }

    func getSnapshot(in context: Context, completion: @escaping (NextEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : NextEntry(date: Date(), next: SkylingsShared.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<NextEntry>) -> Void) {
        let now = Date()
        let next = SkylingsShared.load()
        var entries = [NextEntry(date: now, next: next)]
        // The moments the picture changes honestly: when the named thing has started, and when the line turns old.
        var moments: [Date] = []
        if let until = next?.validUntil { moments.append(until) }
        if let asOf = next?.asOf { moments.append(contentsOf: [asOf.addingTimeInterval(NextView.staleAfter), asOf.addingTimeInterval(NextView.expiresAfter)]) }
        for m in moments.sorted() where m > now { entries.append(NextEntry(date: m, next: next)) }
        completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(30 * 60))))
    }
}

struct NextView: View {
    static let staleAfter: TimeInterval = 90 * 60
    /// A line older than a day is never shown: the thing may have been deleted or the account locked on another device.
    static let expiresAfter: TimeInterval = 24 * 60 * 60
    @Environment(\.widgetFamily) private var family
    let entry: NextEntry

    private var sky: [Color] {
        let c = Calendar.current.dateComponents([.hour, .minute], from: entry.date)
        let h = Double(c.hour ?? 12) + Double(c.minute ?? 0) / 60
        switch h {
        case 5.5..<8: return [Color(hex: 0x13284F), Color(hex: 0xD98A62)] // dawn
        case 8..<16.5: return [Color(hex: 0x2A76D0), Color(hex: 0x5A9AE0)] // day
        case 16.5..<19: return [Color(hex: 0x4A7FBF), Color(hex: 0xE2A25E)] // golden hour
        case 19..<20.5: return [Color(hex: 0x1B3263), Color(hex: 0xE2643F)] // sunset
        default: return [Color(hex: 0x142451), Color(hex: 0x3A5A8F)] // night
        }
    }

    /// The line, or an honest "open the app" once it can't be trusted.
    private var words: (head: String, line: String, foot: String?) {
        guard let n = entry.next else { return ("Skylings", "Open Skylings to see what's next.", nil) }
        let time = DateFormatter.localizedString(from: n.asOf, dateStyle: .none, timeStyle: .short)
        if entry.date.timeIntervalSince(n.asOf) > NextView.expiresAfter { return ("Skylings", "Open Skylings to see what's next.", nil) }
        if let until = n.validUntil, entry.date >= until { return ("Skylings", "Open Skylings to see what's next.", "Last checked \(time)") }
        let head: String
        switch n.state {
        case "now": head = "Now"
        case "later": head = "Later"
        case "none": head = "All clear"
        default: head = "Next"
        }
        let old = entry.date.timeIntervalSince(n.asOf) > NextView.staleAfter
        return (head, n.line, old ? "as of \(time)" : nil)
    }

    var body: some View {
        let w = words
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .top) {
                Text(w.head.uppercased()).font(.system(size: 11, weight: .bold, design: .rounded)).tracking(0.8).opacity(0.85)
                Spacer()
                Image("Sun").resizable().interpolation(.none).frame(width: family == .systemSmall ? 24 : 30, height: family == .systemSmall ? 24 : 30)
            }
            Text(w.line)
                .font(.system(size: family == .systemSmall ? 15 : 18, weight: .semibold, design: .rounded))
                .lineLimit(family == .systemSmall ? 5 : 3)
                .minimumScaleFactor(0.8)
                .privacySensitive()
            Spacer(minLength: 0)
            if let foot = w.foot { Text(foot).font(.system(size: 11, weight: .medium, design: .rounded)).opacity(0.8) }
        }
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.25), radius: 1, y: 1)
        .containerBackground(for: .widget) {
            LinearGradient(colors: sky, startPoint: .top, endPoint: .bottom)
        }
    }
}

@main
struct SkylingsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SkylingsNext", provider: NextProvider()) { entry in
            NextView(entry: entry)
        }
        .configurationDisplayName("What's next")
        .description("The next thing on your day, from your Skylings.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}
