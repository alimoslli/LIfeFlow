import ActivityKit
import Foundation

/// The Live Activity for a class or a shift: the app starts it (or the server, by push), the widget extension draws it.
/// Compiled into both targets. Never a bare countdown: the views show clock times first.
struct SkylingsActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var startsAt: Date
        var endsAt: Date
        var then: String?
        var skylingKey: String
        var ended: Bool
        var icon: String? // the stop's icon key, drawn from the App Group's pixel icons
    }

    var kind: String // "class" or "shift"
    var title: String
}
