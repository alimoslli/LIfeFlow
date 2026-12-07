import SwiftUI
import WidgetKit

/// The mini wheel: the app's arc over its horizon, the stops as dots, the skyling's face on top, the part of the waking day (6 AM to midnight)
/// that is behind you filled in. A faithful simplification at Lock Screen size, drawn from numbers; one tint.
struct MiniWheel: View {
    let entry: DayEntry

    private func fraction(_ d: Date) -> Double {
        let c = Calendar.current.dateComponents([.hour, .minute], from: d)
        let h = Double(c.hour ?? 0) + Double(c.minute ?? 0) / 60
        return min(max((h - 6) / 18, 0), 1)
    }

    private func arc(_ upTo: Double, _ cx: CGFloat, _ cy: CGFloat, _ r: CGFloat) -> Path {
        var p = Path()
        let steps = max(Int(48 * upTo), 1)
        for i in 0...steps {
            let t = Double.pi + Double.pi * upTo * Double(i) / Double(steps)
            let pt = CGPoint(x: cx + r * CGFloat(cos(t)), y: cy + r * CGFloat(sin(t)))
            if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
        }
        return p
    }

    var body: some View {
        GeometryReader { g in
            let r = g.size.width * 0.36
            let cx = g.size.width / 2
            let cy = g.size.height * 0.72
            ZStack {
                arc(1, cx, cy, r).stroke(Color.white.opacity(0.5), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
                arc(max(fraction(entry.date), 0.02), cx, cy, r).stroke(Color.white, style: StrokeStyle(lineWidth: 2.5, lineCap: .round)).widgetAccentable()
                Path { p in
                    p.move(to: CGPoint(x: cx - r - 3, y: cy + 3))
                    p.addLine(to: CGPoint(x: cx + r + 3, y: cy + 3))
                }
                .stroke(Color.white.opacity(0.5), lineWidth: 1)
                if let day = entry.day {
                    ForEach(Array(day.items.filter { !$0.done }.enumerated()), id: \.offset) { _, it in
                        Circle().fill(Color.white.opacity(0.9)).frame(width: 3, height: 3)
                            .position(x: cx - r + 2 * r * CGFloat(fraction(it.startsAt)), y: cy + 8)
                    }
                }
                SkylingFace(white: true).frame(width: 22, height: 22).position(x: cx, y: cy - r - 6)
            }
        }
    }
}

struct LockCircularView: View {
    let entry: DayEntry

    var body: some View {
        MiniWheel(entry: entry).accessibilityLabel(DayLogic.words(entry).title)
    }
}

/// The mini timeline: the next thing, and a thin line of the next four hours with a dot for each stop; during a class or a shift it becomes
/// "Calculus until 10:50 AM" with a progress bar.
struct LockRectangularView: View {
    let entry: DayEntry

    var body: some View {
        if let day = entry.day, let c = DayLogic.current(day, at: entry.date), let end = day.items[c].endsAt {
            let it = day.items[c]
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    StopIcon(key: it.icon, color: .white, white: true, size: 16)
                    Text(it.title).font(.system(size: 15, weight: .bold)).lineLimit(1).privacySensitive()
                }
                Text(DayLogic.timeText(it, at: entry.date, tz: day.tz)).font(.system(size: 13)).lineLimit(1).privacySensitive()
                ProgressView(timerInterval: it.startsAt...max(end, it.startsAt.addingTimeInterval(1)), countsDown: false) {
                    EmptyView()
                } currentValueLabel: {
                    EmptyView()
                }
                .progressViewStyle(.linear)
                .widgetAccentable()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            let w = DayLogic.words(entry)
            VStack(alignment: .leading, spacing: 2) {
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    if let i = w.index, let day = entry.day { StopIcon(key: day.items[i].icon, color: .white, white: true, size: 16) }
                    Text(w.title).font(.system(size: 15, weight: .bold)).lineLimit(1).privacySensitive()
                    Text(w.time).font(.system(size: 13)).lineLimit(1).privacySensitive()
                }
                timeline
                    .frame(height: 34)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var timeline: some View {
        GeometryReader { g in
            let stops = upcomingStops
            ZStack(alignment: .topLeading) {
                Path { p in
                    p.move(to: CGPoint(x: 0, y: 18))
                    p.addLine(to: CGPoint(x: g.size.width, y: 18))
                }
                .stroke(Color.white.opacity(0.5), lineWidth: 1.5)
                ForEach(Array(stops.enumerated()), id: \.offset) { n, s in
                    let x = g.size.width * CGFloat(s.frac)
                    Circle().fill(Color.white).frame(width: 5, height: 5).position(x: x, y: 18)
                    if n < 2 {
                        Text(s.label).font(.system(size: 11)).lineLimit(1).fixedSize().position(x: min(max(x, 28), g.size.width - 28), y: 29).privacySensitive()
                    }
                }
                SkylingFace(white: true).frame(width: 16, height: 16).position(x: 8, y: 9)
            }
        }
    }

    private var upcomingStops: [(frac: Double, label: String)] {
        guard let day = entry.day else { return [] }
        let span: TimeInterval = 4 * 3600
        var out: [(frac: Double, label: String)] = []
        for it in day.items where !it.done {
            let dt = it.startsAt.timeIntervalSince(entry.date)
            if dt > 0, dt <= span { out.append((max(dt / span, 0.2), DayLogic.short(it.startsAt))) }
        }
        // two labels must not touch: drop a label that would sit next to the one before it
        var kept: [(frac: Double, label: String)] = []
        for s in out.prefix(4) {
            if let last = kept.last, s.frac - last.frac < 0.3 { kept.append((s.frac, "")) } else { kept.append(s) }
        }
        return kept
    }
}

struct LockInlineView: View {
    let entry: DayEntry

    private var line: String {
        guard let day = entry.day else { return "Open Skylings" }
        if let c = DayLogic.current(day, at: entry.date), let end = day.items[c].endsAt {
            let it = day.items[c]
            return it.kind == "shift" ? "Off at \(DayLogic.clock(end, tz: day.tz))" : "\(it.title) until \(DayLogic.clock(end, tz: day.tz))"
        }
        if let n = DayLogic.upcoming(day, at: entry.date) {
            let it = day.items[n]
            return "\(it.title) \(DayLogic.isDue(it) ? "due" : "at") \(DayLogic.clock(it.startsAt, tz: day.tz))"
        }
        return "All clear"
    }

    var body: some View {
        Text(line).privacySensitive()
    }
}

struct SkylingsLockWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SkylingsLock", provider: DayProvider()) { entry in
            LockRoot(entry: entry)
        }
        .configurationDisplayName("Your day")
        .description("What is next on your Skylings day, on the Lock Screen.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct LockRoot: View {
    @Environment(\.widgetFamily) private var family
    let entry: DayEntry

    var body: some View {
        Group {
            switch family {
            case .accessoryRectangular: LockRectangularView(entry: entry)
            case .accessoryInline: LockInlineView(entry: entry)
            default: LockCircularView(entry: entry)
            }
        }
        .widgetURL(WidgetStore.link("/today"))
        .containerBackground(for: .widget) { AccessoryWidgetBackground() }
    }
}
