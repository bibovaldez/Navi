import SwiftUI
import MapKit

struct ContentView: View {
    @EnvironmentObject var nav: NavigationManager

    var body: some View {
        NavigationStack {
            VStack(spacing: 14) {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("NAVI")
                            .font(.system(size: 28, weight: .bold))
                            .foregroundColor(.white)
                        Text(nav.statusLine)
                            .font(.caption)
                            .foregroundColor(nav.isNavigating ? .green : .gray)
                    }
                    Spacer()
                    Text("Band 10 · ANCS")
                        .font(.caption2.weight(.semibold))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Color.blue.opacity(0.2))
                        .foregroundColor(.blue)
                        .clipShape(Capsule())
                }

                // Active Turn Card
                if nav.isNavigating {
                    VStack(spacing: 6) {
                        Text(nav.distanceToTurnText)
                            .font(.system(size: 40, weight: .bold, design: .rounded))
                            .foregroundColor(.white)
                        Text(nav.currentInstruction)
                            .font(.headline)
                            .foregroundColor(.blue)
                            .multilineTextAlignment(.center)
                        Text("ETA \(nav.etaText)")
                            .font(.subheadline)
                            .foregroundColor(.gray)

                        HStack(spacing: 12) {
                            Button(nav.isPaused ? "Resume" : "Pause") { nav.togglePause() }
                                .buttonStyle(.bordered)
                            Button("End Route", role: .destructive) { nav.stopNavigation() }
                                .buttonStyle(.borderedProminent)
                        }
                        .padding(.top, 6)
                    }
                    .frame(maxWidth: .infinity)
                    .padding()
                    .background(Color(white: 0.08))
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                }

                // Search Bar
                HStack {
                    TextField("Search destination...", text: $nav.searchQuery)
                        .textFieldStyle(.roundedBorder)
                        .submitLabel(.search)
                        .onSubmit { Task { await nav.search() } }
                    Button("Go") { Task { await nav.search() } }
                        .buttonStyle(.borderedProminent)
                }

                // Travel Mode Picker
                Picker("Mode", selection: $nav.travelMode) {
                    ForEach(NavigationManager.TravelMode.allCases) { mode in
                        Text(mode.rawValue).tag(mode)
                    }
                }
                .pickerStyle(.segmented)

                // Units, Low-Battery & 1-Tap Band 10 ANCS Link Test
                HStack {
                    Toggle("mi/ft", isOn: $nav.imperialUnits)
                    Spacer()
                    Toggle("Eco Mode", isOn: $nav.lowBatteryMode)
                }
                .font(.caption)
                .foregroundColor(.gray)

                Button {
                    nav.sendTestBandBuzz()
                } label: {
                    Label("Test Mi Band 10 Buzz (Lock Screen in 4s)", systemImage: "applewatch.radiowaves.left.and.right")
                        .font(.caption.weight(.semibold))
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                .tint(.blue)

                // Results List
                List(nav.searchResults, id: \.self) { item in
                    Button {
                        Task { await nav.startNavigation(to: item) }
                    } label: {
                        VStack(alignment: .leading) {
                            Text(item.name ?? "Destination")
                                .font(.headline)
                                .foregroundColor(.white)
                            Text(item.placemark.title ?? "")
                                .font(.caption)
                                .foregroundColor(.gray)
                                .lineLimit(1)
                        }
                    }
                }
                .listStyle(.plain)
            }
            .padding()
            .background(Color.black.ignoresSafeArea())
            .onAppear { nav.requestPermissions() }
        }
    }
}
