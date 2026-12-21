import SwiftUI

@main
struct FuelstrideApp: App {
    @State private var environment = AppEnvironment.live()

    init() {
        HealthSyncService.registerBackgroundTasks()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(environment)
                .task {
                    await HealthSyncService.syncNow()
                }
        }
    }
}
