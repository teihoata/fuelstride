import BackgroundTasks
import Foundation

/// Registers and schedules the HealthKit background app refresh task.
enum HealthBackgroundScheduler {
    static let taskIdentifier = "nz.fuelstride.app.health-sync"
    static let earliestRefreshInterval: TimeInterval = 6 * 60 * 60

    /// Registers the `BGAppRefreshTask` handler. Call once during app launch.
    @discardableResult
    static func register(
        perform: @escaping @Sendable () async -> Void
    ) -> Bool {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: taskIdentifier, using: nil) { task in
            guard let refreshTask = task as? BGAppRefreshTask else {
                task.setTaskCompleted(success: false)
                return
            }
            schedule()
            let completion = BackgroundTaskCompletion(task: refreshTask)
            let work = Task {
                await perform()
                completion.finish(success: true)
            }
            refreshTask.expirationHandler = {
                work.cancel()
                completion.finish(success: false)
            }
        }
    }

    /// Asks the system to wake the app for a health sync later.
    static func schedule() {
        let request = BGAppRefreshTaskRequest(identifier: taskIdentifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: earliestRefreshInterval)
        do {
            try BGTaskScheduler.shared.submit(request)
        } catch {
            // The system rejects submissions when Background App Refresh is off.
        }
    }
}

private final class BackgroundTaskCompletion: @unchecked Sendable {
    private let lock = NSLock()
    private var completed = false
    private let task: BGAppRefreshTask

    init(task: BGAppRefreshTask) {
        self.task = task
    }

    func finish(success: Bool) {
        lock.lock()
        defer { lock.unlock() }
        guard !completed else { return }
        completed = true
        task.setTaskCompleted(success: success)
    }
}
