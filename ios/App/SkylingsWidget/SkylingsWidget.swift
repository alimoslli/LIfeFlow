import SwiftUI
import WidgetKit

/// The Skylings widgets: "What's next" on the Home Screen (kind SkylingsNext: small, medium, large; HomeViews.swift), the Lock Screen
/// kind SkylingsLock (LockViews.swift) and the Live Activity for a class or a shift (LiveActivityWidget.swift). The widget holds only its
/// own key in the Keychain (WidgetStore.swift) and asks the server for the day itself (WidgetAPI.swift); the wheel and the timeline are
/// pictures the app's web view renders with the real engine and hands over through the App Group.
@main
struct SkylingsWidgets: WidgetBundle {
    var body: some Widget {
        SkylingsNextWidget()
        SkylingsLockWidget()
        SkylingsLiveActivity()
    }
}
