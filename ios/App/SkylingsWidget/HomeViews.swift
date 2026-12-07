import AppIntents
import SwiftUI
import UIKit
import WidgetKit

// MARK: pieces

/// The sky behind the words when no picture has been handed over: a clean gradient by the hour (the night is #152643).
struct SkyFallback: View {
    let date: Date

    private var colors: [Color] {
        let c = Calendar.current.dateComponents([.hour, .minute], from: date)
        let h = Double(c.hour ?? 12) + Double(c.minute ?? 0) / 60
        switch h {
        case 5.5..<8: return [Color(hex: 0x2D4A80), Color(hex: 0xD98A62)]
        case 8..<16.5: return [Color(hex: 0x2A76D0), Color(hex: 0x8DBBEA)]
        case 16.5..<19: return [Color(hex: 0x4A7FBF), Color(hex: 0xE2A25E)]
        case 19..<21: return [Color(hex: 0x1B3263), Color(hex: 0xD2643F)]
        default: return [DayLogic.night, Color(hex: 0x2B4470)]
        }
    }

    var body: some View {
        ZStack {
            LinearGradient(colors: colors, startPoint: .top, endPoint: .bottom)
            SkylingFace(white: false).frame(width: 44, height: 44)
        }
    }
}

/// The skyling's face from the App Group (64 x 64, pixels kept sharp); the bundled sun when none has been handed over.
struct SkylingFace: View {
    let white: Bool

    var body: some View {
        if let url = WidgetStore.faceURL(white: white), let img = UIImage(contentsOfFile: url.path) {
            Image(uiImage: img).resizable().interpolation(.none).scaledToFit()
        } else {
            Image("Sun").resizable().interpolation(.none).scaledToFit()
        }
    }
}

/// The real wheel or timeline rendered by the app's engine, picked for the shown moment; the plain sky when there is none.
struct FrameArt: View {
    let size: String
    let entry: DayEntry

    var body: some View {
        if let m = WidgetStore.loadManifest(), let f = m.pick(face: entry.ui.face, size: size, at: entry.shownTime), let url = WidgetStore.frameURL(f.name),
           let img = UIImage(contentsOfFile: url.path) {
            Image(uiImage: img).resizable().scaledToFill()
        } else {
            SkyFallback(date: entry.shownTime)
        }
    }
}

struct Palette {
    let scheme: ColorScheme
    var panel: Color { scheme == .dark ? Color(hex: 0x2E4066) : Color(hex: 0xC5CBD3) }
    var ink: Color { scheme == .dark ? .white : Color(hex: 0x0F1A2A) }
    var muted: Color { scheme == .dark ? Color.white.opacity(0.78) : Color(hex: 0x3B4658) }
    var glass: Color { scheme == .dark ? Color(hex: 0x1E3150).opacity(0.78) : Color.white.opacity(0.62) }
}

/// Wraps content in a universal link on the person's own host when there is one.
struct OptLink<Content: View>: View {
    let url: URL?
    @ViewBuilder let content: Content

    var body: some View {
        if let url { Link(destination: url) { content } } else { content }
    }
}

/// A stop's pixel icon from the App Group, pixels kept sharp; a small plain dot in the text colour when there is none.
struct StopIcon: View {
    let key: String
    let color: Color
    var white = false
    var size: CGFloat = 16

    var body: some View {
        if let url = WidgetStore.iconURL(key, white: white), let img = UIImage(contentsOfFile: url.path) {
            Image(uiImage: img).resizable().interpolation(.none).scaledToFit().frame(width: size, height: size)
        } else {
            Circle().fill(color).frame(width: 6, height: 6).frame(width: size, height: size)
        }
    }
}

/// A chevron drawn as a plain shape (never a system icon).
struct Chevron: Shape {
    let pointsLeft: Bool

    func path(in r: CGRect) -> Path {
        var p = Path()
        let tipX = pointsLeft ? r.minX : r.maxX
        let backX = pointsLeft ? r.maxX : r.minX
        p.move(to: CGPoint(x: backX, y: r.minY))
        p.addLine(to: CGPoint(x: tipX, y: r.midY))
        p.addLine(to: CGPoint(x: backX, y: r.maxY))
        return p
    }
}

struct RoundStep: View {
    let direction: Int
    let diameter: CGFloat
    let enabled: Bool

    var body: some View {
        Button(intent: StepIntent(direction: direction)) {
            ZStack {
                Circle().fill(Color.white.opacity(0.88))
                Chevron(pointsLeft: direction < 0).stroke(Color(hex: 0x0F1A2A), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
                    .frame(width: diameter * 0.22, height: diameter * 0.38)
            }
            .frame(width: diameter, height: diameter)
        }
        .buttonStyle(.plain)
        .opacity(enabled ? 1 : 0.35)
        .disabled(!enabled)
        .accessibilityLabel(direction < 0 ? "Previous stop" : "Next stop")
    }
}

/// Where the arrows can still go: from the shown stop to the first and last of the day.
func stepRoom(_ e: DayEntry) -> (back: Bool, forward: Bool) {
    guard let day = e.day, !day.items.isEmpty else { return (false, false) }
    let at = e.step ?? DayLogic.baseIndex(day, at: e.date) ?? 0
    return (at > 0, at < day.items.count - 1)
}

struct SoftLine: View {
    let words: Words
    let color: Color

    var body: some View {
        if let d = words.softDate, d > Date() {
            Text("in \(d, style: .relative)").font(.system(size: 11, weight: .medium)).foregroundStyle(color).lineLimit(1)
        }
    }
}

// MARK: small

struct SmallNextView: View {
    let entry: DayEntry
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let p = Palette(scheme: scheme)
        let w = DayLogic.words(entry, home: true)
        let room = stepRoom(entry)
        GeometryReader { g in
            VStack(spacing: 0) {
                ZStack(alignment: .bottom) {
                    Button(intent: FlipFaceIntent()) {
                        FrameArt(size: "small", entry: entry).frame(width: g.size.width, height: g.size.height * 0.6).clipped()
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Flip between the wheel and the timeline")
                    if entry.ui.face == "line" {
                        HStack {
                            RoundStep(direction: -1, diameter: 32, enabled: room.back)
                            Spacer()
                            RoundStep(direction: 1, diameter: 32, enabled: room.forward)
                        }
                        .padding(.horizontal, 6).padding(.bottom, 4)
                    }
                }
                .frame(height: g.size.height * 0.6)
                VStack(alignment: .leading, spacing: 1) {
                    Text(w.head).font(.system(size: 11, weight: .semibold)).foregroundStyle(p.muted)
                    Text(w.title).font(.system(size: 15, weight: .bold)).foregroundStyle(p.ink).lineLimit(1).minimumScaleFactor(0.8).privacySensitive()
                    Text(w.time).font(.system(size: 15, weight: .regular)).foregroundStyle(p.ink).lineLimit(1).minimumScaleFactor(0.8).privacySensitive()
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 14)
                .frame(maxHeight: .infinity, alignment: .center)
                .background(p.panel)
            }
        }
        .widgetURL(entry.day == nil ? WidgetStore.link("/today") : (w.index.flatMap { i in entry.day.flatMap { WidgetStore.stopLink($0.items[i].id) } } ?? WidgetStore.link("/today")))
    }
}

// MARK: medium

struct MediumNextView: View {
    let entry: DayEntry
    @Environment(\.colorScheme) private var scheme

    private var following: [WidgetDay.Item] {
        guard let day = entry.day else { return [] }
        let w = DayLogic.words(entry, home: true)
        let from = (w.index ?? -1) + 1
        guard from < day.items.count else { return [] }
        return Array(day.items[from...].filter { !$0.done }.prefix(2))
    }

    var body: some View {
        let p = Palette(scheme: scheme)
        let w = DayLogic.words(entry, home: true)
        HStack(spacing: 0) {
            Button(intent: FlipFaceIntent()) {
                FrameArt(size: "medium", entry: entry).frame(width: 140).frame(maxHeight: .infinity).clipped()
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Flip between the wheel and the timeline")
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(w.head).font(.system(size: 13, weight: .regular)).foregroundStyle(p.muted)
                    Text(w.title).font(.system(size: 17, weight: .bold)).foregroundStyle(p.ink).lineLimit(1).minimumScaleFactor(0.8).privacySensitive()
                }
                Text(w.time).font(.system(size: 26, weight: .bold)).foregroundStyle(p.ink).lineLimit(1).minimumScaleFactor(0.6).privacySensitive()
                SoftLine(words: w, color: p.muted)
                Spacer(minLength: 2)
                ForEach(following) { it in
                    HStack(spacing: 8) {
                        StopIcon(key: it.icon, color: p.ink, size: 24)
                        Text(WidgetDay.homeText(title: it.title, homeTitle: it.homeTitle)).font(.system(size: 13, weight: .semibold)).foregroundStyle(p.ink).lineLimit(1).privacySensitive()
                        Spacer(minLength: 4)
                        Text(DayLogic.clock(it.startsAt, tz: entry.day?.tz)).font(.system(size: 13)).foregroundStyle(p.muted).lineLimit(1).privacySensitive()
                    }
                }
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .background(p.panel)
        }
        .widgetURL(w.index.flatMap { i in entry.day.flatMap { WidgetStore.stopLink($0.items[i].id) } } ?? WidgetStore.link("/today"))
    }
}

// MARK: large

struct LargeNextView: View {
    let entry: DayEntry
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let p = Palette(scheme: scheme)
        let w = DayLogic.words(entry, home: true)
        let room = stepRoom(entry)
        GeometryReader { g in
            VStack(spacing: 0) {
                let artH = g.size.height * 0.47
                ZStack {
                    Button(intent: FlipFaceIntent()) {
                        FrameArt(size: "large", entry: entry).frame(width: g.size.width, height: artH).clipped()
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Flip between the wheel and the timeline")
                    HStack {
                        RoundStep(direction: -1, diameter: 40, enabled: room.back)
                        Spacer()
                        RoundStep(direction: 1, diameter: 40, enabled: room.forward)
                    }
                    .padding(.horizontal, 16).padding(.top, artH * 0.3)
                    VStack {
                        HStack {
                            Spacer()
                            OptLink(url: WidgetStore.link("/jarvis?voice=1")) {
                                ZStack {
                                    Circle().fill(Color.white.opacity(0.88))
                                    SkylingFace(white: false).frame(width: 30, height: 30)
                                }
                                .frame(width: 44, height: 44)
                            }
                            .accessibilityLabel("Talk")
                        }
                        Spacer()
                    }
                    .padding(.top, 16).padding(.horizontal, 16)
                }
                .frame(height: artH)
                panel(p, w).padding(.horizontal, 10).padding(.vertical, 8)
            }
        }
    }

    @ViewBuilder
    private func panel(_ p: Palette, _ w: Words) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if let c = entry.day?.clash {
                Text(c.headline).font(.system(size: 17, weight: .bold)).foregroundStyle(p.ink).lineLimit(2).privacySensitive()
                Text(c.detail).font(.system(size: 13)).foregroundStyle(p.muted).lineLimit(2).privacySensitive()
                Spacer(minLength: 0)
                OptLink(url: WidgetStore.link(c.fixUrl) ?? WidgetStore.link("/today")) {
                    Text("Fix it").font(.system(size: 17, weight: .bold)).foregroundStyle(Color(hex: 0x0F1A2A)).frame(maxWidth: .infinity).frame(height: 44)
                        .background(Capsule().fill(DayLogic.accent))
                }
            } else {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(w.head).font(.system(size: 13)).foregroundStyle(p.muted)
                    if let i = w.index, let day = entry.day { StopIcon(key: day.items[i].icon, color: p.ink, size: 24) }
                    Text(w.title).font(.system(size: 17, weight: .bold)).foregroundStyle(p.ink).lineLimit(1).minimumScaleFactor(0.8).privacySensitive()
                    Text(w.time).font(.system(size: 17)).foregroundStyle(p.ink).lineLimit(1).minimumScaleFactor(0.7).privacySensitive()
                    Spacer(minLength: 0)
                    if entry.day?.starWaiting == true {
                        OptLink(url: WidgetStore.link("/today")) {
                            Text("Catch your star").font(.system(size: 11, weight: .bold)).foregroundStyle(Color(hex: 0x0F1A2A)).padding(.horizontal, 8).frame(height: 24)
                                .background(Capsule().fill(DayLogic.accent))
                        }
                    }
                }
                if let todos = entry.day?.todos {
                    ForEach(Array(todos.enumerated()), id: \.element.id) { n, t in
                        todoRow(t, p)
                        if n < todos.count - 1 { Rectangle().fill(p.muted.opacity(0.3)).frame(height: 0.5).padding(.leading, 40) }
                    }
                }
                Spacer(minLength: 0)
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(p.glass))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Color.white.opacity(0.35), lineWidth: 0.5))
    }

    private func todoRow(_ t: WidgetDay.Todo, _ p: Palette) -> some View {
        let done = entry.ticks[t.id] ?? t.done
        return HStack(spacing: 10) {
            Button(intent: TickTodoIntent(id: t.id, done: !done)) {
                ZStack {
                    Circle().strokeBorder(p.ink.opacity(0.75), lineWidth: 2)
                    if done { Circle().fill(DayLogic.accent).padding(3) }
                }
                .frame(width: 26, height: 26)
                .frame(width: 34, height: 34)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(done ? "Mark not done" : "Mark done")
            OptLink(url: WidgetStore.link("/today")) {
                HStack {
                    Text(WidgetDay.homeText(title: t.title, homeTitle: t.homeTitle)).font(.system(size: 15)).foregroundStyle(p.ink.opacity(done ? 0.55 : 1)).strikethrough(done).lineLimit(1).privacySensitive()
                    Spacer(minLength: 4)
                    Text(t.due).font(.system(size: 13)).foregroundStyle(p.muted).lineLimit(1)
                }
            }
        }
    }
}

// MARK: the widget

struct SkylingsNextWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SkylingsNext", provider: DayProvider()) { entry in
            NextRoot(entry: entry)
        }
        .configurationDisplayName("Your day")
        .description("Your day on your Skylings wheel or timeline, with what comes next.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
        .contentMarginsDisabled()
    }
}

struct NextRoot: View {
    @Environment(\.widgetFamily) private var family
    let entry: DayEntry

    var body: some View {
        Group {
            switch family {
            case .systemMedium: MediumNextView(entry: entry)
            case .systemLarge: LargeNextView(entry: entry)
            default: SmallNextView(entry: entry)
            }
        }
        .containerBackground(for: .widget) { SkyFallback(date: entry.date) }
    }
}
