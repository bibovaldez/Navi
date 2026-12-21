import Foundation
import UserNotifications

/// Bridges turn-by-turn navigation from iPhone 13 to Xiaomi Smart Band 10
/// over Apple ANCS (Apple Notification Center Service) -> Mi Fitness -> Band 10.
///
/// Why ANCS on iPhone 13:
/// - Mi Fitness remains connected simultaneously (health, calls, notifications unaffected).
/// - Works reliably while the iPhone 13 screen is locked.
/// - Requires zero jailbreak, zero private BLE hacks, and works immediately on stock iOS.
final class AncsBandBridge {
    private let center = UNUserNotificationCenter.current()
    private var lastAlertKey: String = ""
    private var lastSentDate: Date = .distantPast

    func requestPermission() {
        center.requestAuthorization(options: [.alert, .sound]) { _, _ in }
    }

    /// Sends a compact, glanceable turn alert to Band 10 with adaptive throttling so
    /// the wrist does not buzz excessively while still alerting early and at the turn.
    func pushTurnAlert(
        arrowGlyph: String,
        distanceLabel: String,
        streetName: String,
        etaText: String,
        remainingText: String,
        distToTurnMeters: Double,
        lowBattery: Bool,
        force: Bool = false
    ) {
        let now = Date()
        let minInterval: TimeInterval = lowBattery ? 18.0 : (distToTurnMeters <= 60 ? 5.0 : 12.0)
        let bucket = distToTurnMeters <= 35 ? "NOW" : (distToTurnMeters <= 120 ? "SOON" : "PREP")
        let key = "\(arrowGlyph)|\(streetName)|\(bucket)"

        if !force {
            if key == lastAlertKey && now.timeIntervalSince(lastSentDate) < minInterval {
                return
            }
            if now.timeIntervalSince(lastSentDate) < 3.5 {
                return
            }
        }

        lastAlertKey = key
        lastSentDate = now

        let content = UNMutableNotificationContent()
        content.title = "\(arrowGlyph) \(distanceLabel) · \(streetName.prefix(24))"
        content.body = "ETA \(etaText) · \(remainingText) left"
        content.interruptionLevel = .timeSensitive

        // Replace previous turn notification cleanly so the Band 10 notification tray stays uncluttered
        let req = UNNotificationRequest(identifier: "com.navi.band10.active-turn", content: content, trigger: nil)
        center.add(req, withCompletionHandler: nil)
    }

    func pushStatusAlert(title: String, body: String, delaySeconds: TimeInterval = 0) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.interruptionLevel = .timeSensitive
        let trigger: UNNotificationTrigger? = delaySeconds > 0
            ? UNTimeIntervalNotificationTrigger(timeInterval: delaySeconds, repeats: false)
            : nil
        let req = UNNotificationRequest(identifier: "com.navi.band10.status", content: content, trigger: trigger)
        center.add(req, withCompletionHandler: nil)
    }

    static func glyph(for instruction: String) -> String {
        let s = instruction.lowercased()
        if s.contains("u-turn") { return "↶" }
        if s.contains("roundabout") { return "↻" }
        if s.contains("sharp left") { return "↙" }
        if s.contains("slight left") || s.contains("keep left") { return "↖" }
        if s.contains("left") { return "↰" }
        if s.contains("sharp right") { return "↘" }
        if s.contains("slight right") || s.contains("keep right") { return "↗" }
        if s.contains("right") { return "↱" }
        if s.contains("arrived") || s.contains("destination") { return "◉" }
        return "↑"
    }
}
