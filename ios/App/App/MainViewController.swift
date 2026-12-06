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
    }
}
