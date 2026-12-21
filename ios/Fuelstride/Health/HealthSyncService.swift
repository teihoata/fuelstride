import Foundation
import FuelstrideKit

/// Connects the HealthKit source, sync engine, app stores and session, and
/// drives foreground sync, background delivery and the app refresh task.
@MainActor
enum HealthSyncService {
    private static let source = HealthKitSource()
    private static var backgroundDeliveryStarted = false

    /// Registers the background refresh handler. Call once from app launch.
    static func registerBackgroundTasks() {
        _ = HealthBackgroundScheduler.register {
            await Self.runBackgroundSync()
        }
        HealthBackgroundScheduler.schedule()
    }

    /// Starts HealthKit background delivery once, then runs a foreground sync.
    static func syncNow() async {
        guard let context = await makeContext() else {
            return
        }
        if !backgroundDeliveryStarted {
            backgroundDeliveryStarted = true
            do {
                try await source.startBackgroundDelivery {
                    await Self.runBackgroundSync()
                }
            } catch {
                backgroundDeliveryStarted = false
            }
        }
        _ = await context.engine.sync(userId: context.userId)
    }

    /// Runs one sync from a background delivery callback or app refresh task.
    static func runBackgroundSync() async {
        guard let context = await makeContext() else {
            return
        }
        _ = await context.engine.sync(userId: context.userId)
        HealthBackgroundScheduler.schedule()
    }

    private struct Context {
        let engine: HealthSyncEngine
        let userId: String
    }

    private static func makeContext() async -> Context? {
        let api = APIClient(
            baseURL: APIConfiguration.baseURL(in: .main),
            tokenStore: KeychainTokenStore()
        )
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
