import SwiftUI

@main
struct FuelstrideApp: App {
    @State private var environment = AppEnvironment.live()
    @State private var theme = ThemeSettings()

    init() {
        HealthSyncService.registerBackgroundTasks()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(environment)
                .environment(theme)
                .fuelstrideTheme(theme)
                .task {
                    await HealthSyncService.syncNow()
                }
        }
    }
}
