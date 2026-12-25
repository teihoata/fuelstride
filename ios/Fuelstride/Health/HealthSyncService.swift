import Foundation
import FuelstrideKit

/// What happened when a health sync run was requested.
enum HealthSyncOutcome: Equatable, Sendable {
    case completed
    case alreadySyncing
    case skipped
    case failed
}

/// Connects the HealthKit source, sync engine, app stores and session, and
/// drives foreground sync, background delivery and the app refresh task.
@MainActor
enum HealthSyncService {
    static let lastSyncKey = "fuelstride.health.lastSyncAt"
    private static let source = HealthKitSyncSource()
    private static let api = AppServices.apiClient(baseURL: APIConfiguration.baseURL(in: .main))
    private static var backgroundDeliveryStarted = false
    private static var isSyncing = false

    /// The time of the most recent successful Apple Health sync.
    static var lastSyncDate: Date? {
        let stored = UserDefaults.standard.double(forKey: lastSyncKey)
        return stored > 0 ? Date(timeIntervalSince1970: stored) : nil
    }

    /// Registers the background refresh handler. Call once from app launch.
    static func registerBackgroundTasks() {
        #if DEBUG
        if UITestSupport.isActive { return }
        #endif
        _ = HealthBackgroundScheduler.register {
            await Self.runBackgroundSync()
        }
        HealthBackgroundScheduler.schedule()
    }

    /// Starts HealthKit background delivery once, then runs a foreground sync.
    @discardableResult
    static func syncNow() async -> HealthSyncOutcome {
        #if DEBUG
        if UITestSupport.isActive { return .skipped }
        #endif
        let outcome = await syncOnce(startDelivery: true)
        HealthBackgroundScheduler.schedule()
        return outcome
    }

    /// Runs one sync from a background delivery callback or app refresh task.
    static func runBackgroundSync() async {
        #if DEBUG
        if UITestSupport.isActive { return }
        #endif
        _ = await syncOnce(startDelivery: false)
        HealthBackgroundScheduler.schedule()
    }

    private struct Context {
        let engine: HealthSyncEngine
        let userId: String
    }

    private static func syncOnce(startDelivery: Bool) async -> HealthSyncOutcome {
        guard !isSyncing else { return .alreadySyncing }
        isSyncing = true
        defer { isSyncing = false }
        guard let context = await makeContext() else {
            return .skipped
        }
        if startDelivery, !backgroundDeliveryStarted {
            do {
                try await source.startBackgroundDelivery {
                    await Self.runBackgroundSync()
                }
                backgroundDeliveryStarted = true
            } catch {
                backgroundDeliveryStarted = false
            }
        }
        let result = await context.engine.sync(userId: context.userId)
        if result.uploaded > 0 {
            NotificationCenter.default.post(name: AppServices.healthUploaded, object: nil)
        }
        if result.sourceError == nil, result.error == nil, !result.stoppedOffline {
            UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: Self.lastSyncKey)
            return .completed
        }
        return .failed
    }

    private static func makeContext() async -> Context? {
        guard await api.loadSession() != nil else {
            return nil
        }
        guard await source.authorizationState() == .authorized else {
            return nil
        }
        guard let stores = AppDataStores.live() else {
            return nil
        }
        guard case .success(let me) = await api.getMe() else {
            return nil
        }
        let engine = HealthSyncEngine(
            source: source,
            outbox: stores.outbox,
            cursorStore: stores.cursors,
            api: api
        )
        return Context(engine: engine, userId: me.user.id)
    }
}
