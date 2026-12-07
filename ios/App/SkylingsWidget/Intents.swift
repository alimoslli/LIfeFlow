import AppIntents
import WidgetKit

/// A tap on the wheel: it flips to the day's timeline and back. Only what is shown changes (stored in the App Group).
struct FlipFaceIntent: AppIntent {
    static let title: LocalizedStringResource = "Flip the view"
    static var isDiscoverable: Bool { false }

    init() {}

    func perform() async throws -> some IntentResult {
        var ui = WidgetStore.loadUI()
        ui.face = ui.face == "wheel" ? "line" : "wheel"
        ui.stepIndex = nil
        ui.stepSetAt = nil
        WidgetStore.saveUI(ui)
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

/// The back and forward arrows: move to the previous or next stop of the day (it resets by itself after ten minutes).
struct StepIntent: AppIntent {
    static let title: LocalizedStringResource = "Step through the day"
    static var isDiscoverable: Bool { false }

    @Parameter(title: "Direction") var direction: Int

    init() {}
    init(direction: Int) { self.direction = direction }

    func perform() async throws -> some IntentResult {
        guard let day = WidgetStore.loadDay(), !day.items.isEmpty else { return .result() }
        var ui = WidgetStore.loadUI()
        let now = Date()
        let from = ui.step(at: now) ?? DayLogic.baseIndex(day, at: now) ?? 0
        let to = min(max(from + (direction < 0 ? -1 : 1), 0), day.items.count - 1)
        ui.stepIndex = to
        ui.stepSetAt = now
        WidgetStore.saveUI(ui)
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

/// A round tick on a to-do row. The tick shows at once on the widget, then goes to the server with the widget's own key; if the server
/// can't be reached or refuses, the tick is taken back. iOS keeps widget buttons inactive while the phone is locked: nothing runs then.
struct TickTodoIntent: AppIntent {
    static let title: LocalizedStringResource = "Tick a to-do"
    static var isDiscoverable: Bool { false }

    @Parameter(title: "To-do") var id: String
    @Parameter(title: "Done") var done: Bool

    init() {}
    init(id: String, done: Bool) {
        self.id = id
        self.done = done
    }

    func perform() async throws -> some IntentResult {
        WidgetStore.setTick(id, done)
        WidgetCenter.shared.reloadAllTimelines()
        if await WidgetAPI.tick(id: id, done: done) != nil {
            _ = await WidgetAPI.fetchDay() // the list as the server now has it; this also clears the optimistic tick
        } else {
            WidgetStore.setTick(id, nil)
        }
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}
