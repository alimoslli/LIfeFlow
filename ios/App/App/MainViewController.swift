import UIKit
import Capacitor

/// Capacitor's own view controller plus the app's local plugins (add new ones here).
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativeAuthPlugin())
        bridge?.registerPluginInstance(NativeAccountPlugin())
        bridge?.registerPluginInstance(NativePushPlugin())
        bridge?.registerPluginInstance(NativeHealthPlugin())
        bridge?.registerPluginInstance(NativeWidgetPlugin())

        // A firm press on a link must not open a Safari preview of the website (owner's first device run, 2026-12-06).
        webView?.allowsLinkPreview = false

        // Pull down to refresh, like an app: the page reloads from the server.
        let refresh = UIRefreshControl()
        refresh.addTarget(self, action: #selector(pullToRefresh(_:)), for: .valueChanged)
        webView?.scrollView.refreshControl = refresh
    }

    @objc private func pullToRefresh(_ sender: UIRefreshControl) {
        webView?.reload()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { sender.endRefreshing() }
    }
}
