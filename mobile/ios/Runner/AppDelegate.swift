import Flutter
import UIKit
import MetricKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate, MXMetricManagerSubscriber {
  private var reportChannel: FlutterMethodChannel?

  // Only the opt-in Flutter build requests a subscription. MetricKit payloads
  // can arrive after launch, including while the app is already running.
  private func exitKinds(_ payloads: [MXDiagnosticPayload]) -> [String] {
    let defaults = UserDefaults.standard
    let key = "diagnostics.checked"
    let since = defaults.object(forKey: key) as? Date ?? Date()
    var events = Set<String>()
    var latest = since
    for payload in payloads where payload.timeStampEnd > since {
      if payload.crashDiagnostics?.isEmpty == false { events.insert("native_crash") }
      if payload.hangDiagnostics?.isEmpty == false { events.insert("hang") }
      latest = max(latest, payload.timeStampEnd)
    }
    defaults.set(latest, forKey: key)
    return Array(events)
  }

  func didReceive(_ payloads: [MXDiagnosticPayload]) {
    DispatchQueue.main.async { [weak self] in
      guard let self, let channel = self.reportChannel else { return }
      for kind in self.exitKinds(payloads) {
        channel.invokeMethod("exit", arguments: kind)
      }
    }
  }

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    let diagnostics = FlutterMethodChannel(
      name: "com.alphakidsquiz.mobile/diagnostics",
      binaryMessenger: engineBridge.applicationRegistrar.messenger()
    )
    diagnostics.setMethodCallHandler { [weak self] call, result in
      guard call.method == "previousExits" else { return result(FlutterMethodNotImplemented) }
      guard let self else { return result([]) }
      if self.reportChannel == nil {
        self.reportChannel = diagnostics
        MXMetricManager.shared.add(self)
      }
      result(self.exitKinds(MXMetricManager.shared.pastDiagnosticPayloads))
    }
  }
}
