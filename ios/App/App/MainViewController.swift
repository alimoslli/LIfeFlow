import UIKit
import Capacitor

/// Capacitor's own view controller plus the app's local plugins (add new ones here).
class MainViewController: CAPBridgeViewController {
    private var loadObserver: NSKeyValueObservation?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativeAuthPlugin())
        bridge?.registerPluginInstance(NativeAccountPlugin())
        bridge?.registerPluginInstance(NativePushPlugin())
        bridge?.registerPluginInstance(NativeHealthPlugin())
        bridge?.registerPluginInstance(NativeWidgetPlugin())
        bridge?.registerPluginInstance(NativeLivePlugin())

        // A firm press on a link must not open a Safari preview of the website (owner's first device run, 2026-12-06).
        webView?.allowsLinkPreview = false

        // A widget tap that came before the site finished loading waits in PendingOpen; open it once, when the first load is done.
        loadObserver = webView?.observe(\.isLoading, options: [.new]) { web, change in
            guard change.newValue == false else { return }
            Task { @MainActor in PendingOpen.deliver(to: web) }
        }
    }
}
