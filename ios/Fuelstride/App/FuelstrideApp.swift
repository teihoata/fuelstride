import SwiftUI

@main
struct FuelstrideApp: App {
    @State private var environment = AppEnvironment.live()
    @State private var theme = ThemeSettings()

    init() {
        HealthSyncService.registerBackgroundTasks()
    }

    @ViewBuilder
    private var rootView: some View {
        #if DEBUG
        UITestSupport.configure(RootView())
        #else
        RootView()
        #endif
    }

    var body: some Scene {
        WindowGroup {
            rootView
                .environment(environment)
                .environment(theme)
                .fuelstrideTheme(theme)
                .task {
                    await HealthSyncService.syncNow()
                }
        }
    }
}
