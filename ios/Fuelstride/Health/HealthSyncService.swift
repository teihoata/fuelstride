import Foundation
import FuelstrideKit

/// Connects the HealthKit source, sync engine, app stores and session, and
/// drives foreground sync, background delivery and the app refresh task.
@MainActor
enum HealthSyncService {
    private static let source = HealthKitSyncSource()
    private static let api = APIClient(
        baseURL: APIConfiguration.baseURL(in: .main),
        tokenStore: KeychainTokenStore()
    )
    private static var backgroundDeliveryStarted = false
    private static var isSyncing = false

    /// Registers the background refresh handler. Call once from app launch.
    static func registerBackgroundTasks() {
        _ = HealthBackgroundScheduler.register {
            await Self.runBackgroundSync()
        }
        HealthBackgroundScheduler.schedule()
    }

    /// Starts HealthKit background delivery once, then runs a foreground sync.
    static func syncNow() async {
        await syncOnce(startDelivery: true)
        HealthBackgroundScheduler.schedule()
    }

    /// Runs one sync from a background delivery callback or app refresh task.
    static func runBackgroundSync() async {
        await syncOnce(startDelivery: false)
        HealthBackgroundScheduler.schedule()
    }

    private struct Context {
        let engine: HealthSyncEngine
        let userId: String
    }

    private static func syncOnce(startDelivery: Bool) async {
        guard !isSyncing else { return }
        isSyncing = true
        defer { isSyncing = false }
        guard let context = await makeContext() else {
            return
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
        _ = await context.engine.sync(userId: context.userId)
    }

    private static func makeContext() async -> Context? {
        guard await api.loadSession() != nil else {
            return nil
        }
        guard await source.authorizationState() == .authorized else {
            return nil
        }
        guard let stores = try? AppDataStores.make() else {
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
