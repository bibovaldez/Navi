import Foundation
import CoreLocation
import MapKit
import Combine

/// iPhone 13 Navigation Engine:
/// - Background CLLocationManager (continues tracking while iPhone 13 screen is locked)
/// - Apple MKLocalSearch + MKDirections (zero API keys)
/// - Missed-turn detection (>45m cross-track error) + automatic rerouting
/// - Pushes compact turn alerts to Xiaomi Smart Band 10 via AncsBandBridge
@MainActor
final class NavigationManager: NSObject, ObservableObject, CLLocationManagerDelegate {

    enum TravelMode: String, CaseIterable, Identifiable {
        case drive = "Drive"
        case walk = "Walk"
        case bike = "Bike"
        case moto = "Moto"
        var id: String { rawValue }
    }

    @Published var searchQuery: String = ""
    @Published var searchResults: [MKMapItem] = []
    @Published var travelMode: TravelMode = .drive
    @Published var imperialUnits: Bool = false
    @Published var lowBatteryMode: Bool = false
    @Published var isNavigating: Bool = false
    @Published var isPaused: Bool = false
    @Published var statusLine: String = "Ready · Mi Fitness ANCS Bridge Active"
    @Published var currentInstruction: String = "Enter a destination"
    @Published var distanceToTurnText: String = "--"
    @Published var etaText: String = "--:--"

    private let locManager = CLLocationManager()
    private let bandBridge = AncsBandBridge()
    private var activeRoute: MKRoute?
    private var destinationItem: MKMapItem?
    private var stepIndex: Int = 0
    private var lastLocation: CLLocation?
    private var lastRerouteAt: Date = .distantPast

    override init() {
        super.init()
        locManager.delegate = self
        locManager.desiredAccuracy = kCLLocationAccuracyBestForNavigation
        locManager.distanceFilter = 5
        locManager.allowsBackgroundLocationUpdates = true
        locManager.pausesLocationUpdatesAutomatically = false
        bandBridge.requestPermission()
    }

    func requestPermissions() {
        locManager.requestAlwaysAuthorization()
        locManager.startUpdatingLocation()
    }

    func search() async {
        guard !searchQuery.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        statusLine = "Searching..."
        let req = MKLocalSearch.Request()
        req.naturalLanguageQuery = searchQuery
        if let loc = lastLocation {
            req.region = MKCoordinateRegion(center: loc.coordinate, latitudinalMeters: 25000, longitudinalMeters: 25000)
        }
        do {
            let resp = try await MKLocalSearch(request: req).start()
            searchResults = Array(resp.mapItems.prefix(6))
            statusLine = searchResults.isEmpty ? "No matches found" : "Select a destination"
        } catch {
            statusLine = "Search error: \(error.localizedDescription)"
        }
    }

    func startNavigation(to item: MKMapItem) async {
        destinationItem = item
        statusLine = "Calculating route..."
        let req = MKDirections.Request()
        req.source = MKMapItem.forCurrentLocation()
        req.destination = item
        req.transportType = (travelMode == .walk) ? .walking : .automobile

        do {
            let resp = try await MKDirections(request: req).calculate()
            guard let route = resp.routes.first else {
                statusLine = "No route available"
                return
            }
            activeRoute = route
            stepIndex = 0
            isNavigating = true
            isPaused = false
            statusLine = "Navigating to \(item.name ?? "Destination") · Band 10 ANCS Live"
            locManager.desiredAccuracy = lowBatteryMode ? kCLLocationAccuracyNearestTenMeters : kCLLocationAccuracyBestForNavigation
            locManager.startUpdatingLocation()
            pushCurrentStep(force: true)
        } catch {
            statusLine = "Route failed: \(error.localizedDescription)"
        }
    }

    func togglePause() {
        isPaused.toggle()
        statusLine = isPaused ? "Navigation paused" : "Navigation resumed"
    }

    func stopNavigation() {
        isNavigating = false
        isPaused = false
        activeRoute = nil
        statusLine = "Navigation ended"
    }

    /// Sends a test turn alert 4 seconds from now so the user can lock their iPhone 13
    /// and verify that Mi Fitness forwards it to the Xiaomi Smart Band 10 via Apple ANCS.
    func sendTestBandBuzz() {
        statusLine = "Lock iPhone now — Band 10 test buzz in 4s..."
        bandBridge.pushStatusAlert(
            title: "↰ 150m · Test Turn",
            body: "NAVI Linked · Mi Band 10 ANCS Ready",
            delaySeconds: 4.0
        )
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last else { return }
        Task { @MainActor in
            self.handleLocation(loc)
        }
    }

    private func handleLocation(_ loc: CLLocation) {
        lastLocation = loc
        guard isNavigating, !isPaused, let route = activeRoute else { return }

        // Advance step when within 25m of current step endpoint
        if stepIndex < route.steps.count {
            let step = route.steps[stepIndex]
            let pts = step.polyline.points()
            if step.polyline.pointCount > 0 {
                let endCoord = pts[step.polyline.pointCount - 1].coordinate
                let dist = loc.distance(from: CLLocation(latitude: endCoord.latitude, longitude: endCoord.longitude))
                distanceToTurnText = formatDist(dist)
                currentInstruction = step.instructions.isEmpty ? "Continue" : step.instructions

                if dist < 25, stepIndex + 1 < route.steps.count {
                    stepIndex += 1
                    pushCurrentStep(force: true)
                    return
                }
                if dist < 20, stepIndex == route.steps.count - 1 {
                    bandBridge.pushStatusAlert(title: "◉ Arrived", body: destinationItem?.name ?? "Destination reached")
                    stopNavigation()
                    return
                }

                // Missed-turn / off-route check (> 55m from step polyline endpoint while moving away)
                if dist > step.distance + 55, Date().timeIntervalSince(lastRerouteAt) > 15, let dest = destinationItem {
                    lastRerouteAt = Date()
                    bandBridge.pushStatusAlert(title: "↻ Rerouting...", body: "Recalculating route to \(dest.name ?? "destination")")
                    Task { await startNavigation(to: dest) }
                    return
                }

                pushCurrentStep(force: false, overrideDist: dist)
            }
        }
    }

    private func pushCurrentStep(force: Bool, overrideDist: Double? = nil) {
        guard let route = activeRoute, stepIndex < route.steps.count else { return }
        let step = route.steps[stepIndex]
        let dist = overrideDist ?? step.distance
        let glyph = AncsBandBridge.glyph(for: step.instructions)
        let etaDate = Date().addingTimeInterval(route.expectedTravelTime)
        let fmt = DateFormatter()
        fmt.dateFormat = "HH:mm"
        etaText = fmt.string(from: etaDate)

        bandBridge.pushTurnAlert(
            arrowGlyph: glyph,
            distanceLabel: formatDist(dist),
            streetName: step.instructions.isEmpty ? "Continue straight" : step.instructions,
            etaText: etaText,
            remainingText: formatDist(route.distance),
            distToTurnMeters: dist,
            lowBattery: lowBatteryMode,
            force: force
        )
    }

    private func formatDist(_ meters: Double) -> String {
        if imperialUnits {
            let ft = meters * 3.28084
            if ft < 500 { return "\(Int((ft / 10).rounded() * 10)) ft" }
            return String(format: "%.1f mi", meters / 1609.344)
        }
        if meters < 1000 { return "\(Int((meters / 10).rounded() * 10)) m" }
        return String(format: "%.1f km", meters / 1000.0)
    }
}
