import Foundation
import FuelstrideKit

extension FuelServices {
    /// Builds the live Fuel services from the app's Keychain and SwiftData stores.
    @MainActor
    static func live(baseURL: URL) -> FuelServices {
        let api = AppServices.apiClient(baseURL: baseURL)
        let stores = AppDataStores.live()
        let cache: any CacheStore = stores?.cache ?? InMemoryCacheStore()
        let outbox: any OutboxStore = stores?.outbox ?? InMemoryOutboxStore()
        return FuelServices(
            nutrition: NutritionRepository(api: api, cache: cache),
            proposals: CoachRepository(api: api, cache: cache),
            grocery: GroceryRepository(api: api, cache: cache, outbox: outbox),
            account: AccountRepository(api: api, cache: cache),
            jobs: api,
            confirmations: DefaultsMealPreferencesConfirmations(),
            trainingPlan: TrainingRepository(api: api, cache: cache, outbox: outbox)
        )
    }
}

/// Shares one set of live Fuel services for the app session.
@MainActor
enum FuelLiveEnvironment {
    private static var cached: (baseURL: URL, services: FuelServices)?

    static func services(baseURL: URL) -> FuelServices {
        if let cached, cached.baseURL == baseURL {
            return cached.services
        }
        let services = FuelServices.live(baseURL: baseURL)
        cached = (baseURL: baseURL, services: services)
        return services
    }
}
