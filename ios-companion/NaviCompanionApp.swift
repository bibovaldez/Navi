import SwiftUI

@main
struct NaviCompanionApp: App {
    @StateObject private var navManager = NavigationManager()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(navManager)
                .preferredColorScheme(.dark)
        }
    }
}
