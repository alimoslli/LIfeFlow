import ActivityKit
import SwiftUI
import WidgetKit

/// The Live Activity for a class or a shift (picture 10): a small title, the big clock phrase ("Off at 9:00 PM", "Until 10:50 AM"), a progress
/// line, "Then: ...". At the end, "Shift done!" and a tap to claim the star on Today. Never a bare countdown.
struct LivePhrase {
    let attrs: SkylingsActivityAttributes
    let state: SkylingsActivityAttributes.ContentState

    var big: String {
        if state.ended { return attrs.kind == "shift" ? "Shift done!" : "Class done!" }
        return attrs.kind == "shift" ? "Off at \(DayLogic.clock(state.endsAt, tz: nil))" : "Until \(DayLogic.clock(state.endsAt, tz: nil))"
    }

    var compact: String { attrs.kind == "shift" ? "Off \(DayLogic.short(state.endsAt))" : "Til \(DayLogic.short(state.endsAt))" }
    var range: ClosedRange<Date> { state.startsAt...max(state.endsAt, state.startsAt.addingTimeInterval(1)) }
}

struct LiveBar: View {
    let phrase: LivePhrase

    var body: some View {
        ProgressView(timerInterval: phrase.range, countsDown: false) {
            EmptyView()
        } currentValueLabel: {
            EmptyView()
        }
        .progressViewStyle(.linear)
        .tint(DayLogic.accent)
    }
}

struct LiveLockView: View {
    let phrase: LivePhrase

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            SkylingFace(white: false).frame(width: 40, height: 40)
            VStack(alignment: .leading, spacing: 4) {
                if phrase.state.ended {
                    Text(phrase.big).font(.system(size: 22, weight: .bold)).foregroundStyle(.white)
                    Text("\(phrase.attrs.title) is over. Nice work.").font(.system(size: 13)).foregroundStyle(.white.opacity(0.85)).lineLimit(1).privacySensitive()
                    Text("Tap to catch your star").font(.system(size: 13, weight: .bold)).foregroundStyle(Color(hex: 0x0F1A2A)).padding(.horizontal, 10).padding(.vertical, 4)
                        .background(Capsule().fill(DayLogic.accent))
                } else {
                    HStack(spacing: 4) {
                        if let k = phrase.state.icon { StopIcon(key: k, color: .white, size: 16) }
                        Text(phrase.attrs.title).font(.system(size: 13)).foregroundStyle(.white.opacity(0.85)).lineLimit(1).privacySensitive()
                    }
                    Text(phrase.big).font(.system(size: 24, weight: .bold)).foregroundStyle(.white)
                    LiveBar(phrase: phrase)
                    if let then = phrase.state.then {
                        Text(then).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white).lineLimit(1).privacySensitive()
                    }
                }
            }
        }
        .padding(14)
    }
}

struct SkylingsLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SkylingsActivityAttributes.self) { context in
            LiveLockView(phrase: LivePhrase(attrs: context.attributes, state: context.state))
                .activityBackgroundTint(DayLogic.night)
                .activitySystemActionForegroundColor(.white)
                .widgetURL(WidgetStore.link("/today"))
        } dynamicIsland: { context in
            let phrase = LivePhrase(attrs: context.attributes, state: context.state)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 6) {
                        SkylingFace(white: false).frame(width: 24, height: 24)
                        if let k = phrase.state.icon { StopIcon(key: k, color: .white, size: 16) }
                        Text(phrase.attrs.title).font(.system(size: 13)).lineLimit(1).privacySensitive()
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(phrase.big).font(.system(size: 17, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if phrase.state.ended {
                        Text("Tap to catch your star").font(.system(size: 13, weight: .bold))
                    } else {
                        VStack(alignment: .leading, spacing: 6) {
                            LiveBar(phrase: phrase)
                            if let then = phrase.state.then { Text(then).font(.system(size: 13, weight: .semibold)).lineLimit(1).privacySensitive() }
                        }
                    }
                }
            } compactLeading: {
                SkylingFace(white: false).frame(width: 22, height: 22)
            } compactTrailing: {
                Text(phrase.state.ended ? "Done" : phrase.compact).font(.system(size: 12, weight: .bold)).lineLimit(1).minimumScaleFactor(0.8)
            } minimal: {
                SkylingFace(white: false).frame(width: 22, height: 22)
            }
            .widgetURL(WidgetStore.link("/today"))
        }
    }
}
