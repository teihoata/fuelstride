import Foundation
import FuelstrideKit

/// What the Coach tab needs from the phone to decide and run the on-device engine.
@MainActor
protocol CoachOnDeviceProviding {
    func availability() -> OnDeviceCoachAvailability
    func makeConversationModel() -> OnDeviceCoachConversationModel?
}

/// The live on-device provider: Apple's runtime, the synced local cache and the phone-only file.
@MainActor
struct CoachOnDeviceFactory: CoachOnDeviceProviding {
    let cache: any CacheStore
    let store: FileOnDeviceCoachConversationStore

    func availability() -> OnDeviceCoachAvailability {
        FoundationModelsCoachRuntime().availability
    }

    func makeConversationModel() -> OnDeviceCoachConversationModel? {
        guard availability().isAvailable else { return nil }
        let runtime = FoundationModelsCoachRuntime()
        let provider = CachedCoachLocalDataProvider(cache: cache)
        return OnDeviceCoachConversationModel(
            runtime: runtime,
            dataProvider: provider,
            store: store
        )
    }
}

/// Reads the data the app has already synced and cached on the phone, with no network call.
/// The Kit applies the consent and source-policy filter before anything reaches the model.
struct CachedCoachLocalDataProvider: CoachLocalDataProvider {
    let cache: any CacheStore

    func loadLocalData(now: Date) async -> CoachLocalData {
        let entries = (try? await cache.allEntries()) ?? [:]
        let ordered = entries.sorted { left, right in
            if left.value.fetchedAt != right.value.fetchedAt {
                return left.value.fetchedAt > right.value.fetchedAt
            }
            return left.key < right.key
        }
        return CoachLocalData(
            consent: first(ordered, where: { $0 == "account.consent" }, as: Consent.self),
            now: now,
            daily: mergedDaily(ordered),
            workouts: mergedWorkouts(ordered),
            activePlan: selectedPlan(ordered),
            nutritionTargets: mergedTargets(ordered),
            mealPlan: selectedMealPlan(ordered, now: now),
            recipeTitles: mergedRecipeTitles(ordered),
            groceryList: selectedGroceryList(ordered),
            connectedSources: connectedSources(ordered)
        )
    }

    private func first<Value: Decodable>(
        _ entries: [(key: String, value: CachedEntry)],
        where matches: (String) -> Bool,
        as type: Value.Type
    ) -> Value? {
        let decoder = JSONDecoder()
        for entry in entries where matches(entry.key) {
            if let value = try? decoder.decode(type, from: entry.value.data) {
                return value
            }
        }
        return nil
    }

    /// The saved week that holds today: after Monday, offline, that is the one saved as next.
    private func selectedMealPlan(_ entries: [(key: String, value: CachedEntry)], now: Date) -> MealPlan? {
        let today = FuelCalendar.today(now: now)
        let current = first(entries, where: { $0 == "nutrition.mealPlan.current" }, as: MealPlan.self)
        let next = first(entries, where: { $0 == "nutrition.mealPlan.next" }, as: MealPlan.self)
        return [current, next].compactMap { $0 }.first { plan in
            plan.days.contains { $0.date == today }
        } ?? current
    }

    private func mergedDaily(
        _ entries: [(key: String, value: CachedEntry)]
    ) -> [DailySummary] {
        let decoder = JSONDecoder()
        var result: [DailySummary] = []
        var seen = Set<String>()
        for entry in entries where entry.key.hasPrefix("training.daily.") {
            guard let response = try? decoder.decode(DailyResponse.self, from: entry.value.data) else {
                continue
            }
            for day in response.days where !seen.contains(day.date) {
                seen.insert(day.date)
                result.append(day)
            }
        }
        return result
    }

    private func mergedWorkouts(
        _ entries: [(key: String, value: CachedEntry)]
    ) -> [Workout] {
        let decoder = JSONDecoder()
        var result: [Workout] = []
        var seen = Set<String>()
        for entry in entries where entry.key.hasPrefix("training.workouts.") {
            guard let page = try? decoder.decode(WorkoutListResponse.self, from: entry.value.data) else {
                continue
            }
            for workout in page.items where !seen.contains(workout.id) {
                seen.insert(workout.id)
                result.append(workout)
            }
        }
        return result
    }

    private func selectedPlan(
        _ entries: [(key: String, value: CachedEntry)]
    ) -> TrainingPlan? {
        first(entries, where: { $0 == "training.plan.active" }, as: TrainingPlan.self)
            ?? first(entries, where: { $0.hasPrefix("training.plan.") }, as: TrainingPlan.self)
    }

    private func mergedTargets(
        _ entries: [(key: String, value: CachedEntry)]
    ) -> [NutritionTargets] {
        let decoder = JSONDecoder()
        var result: [NutritionTargets] = []
        var seen = Set<String>()
        for entry in entries where entry.key.hasPrefix("nutrition.targets.") {
            guard let response = try? decoder.decode(
                NutritionTargetsResponse.self,
                from: entry.value.data
            ) else { continue }
            for target in response.targets where !seen.contains(target.date) {
                seen.insert(target.date)
                result.append(target)
            }
        }
        return result
    }

    private func mergedRecipeTitles(
        _ entries: [(key: String, value: CachedEntry)]
    ) -> [String: String] {
        let decoder = JSONDecoder()
        var titles: [String: String] = [:]
        for entry in entries where entry.key.hasPrefix("nutrition.recipe.") {
            guard let recipe = try? decoder.decode(Recipe.self, from: entry.value.data) else {
                continue
            }
            titles[recipe.id] = recipe.title
        }
        for entry in entries where entry.key.hasPrefix("nutrition.recipes.") {
            guard let page = try? decoder.decode(RecipeListResponse.self, from: entry.value.data) else {
                continue
            }
            for recipe in page.items where titles[recipe.id] == nil {
                titles[recipe.id] = recipe.title
            }
        }
        return titles
    }

    private func selectedGroceryList(
        _ entries: [(key: String, value: CachedEntry)]
    ) -> GroceryList? {
        let decoder = JSONDecoder()
        var listIDs: [String] = []
        var listsByID: [String: GroceryList] = [:]
        var fallback: GroceryList?
        for entry in entries where entry.key.hasPrefix("grocery.lists.") {
            guard let page = try? decoder.decode(GroceryListsResponse.self, from: entry.value.data) else {
                continue
            }
            for list in page.items where !listIDs.contains(list.id) {
                listIDs.append(list.id)
                let existing = listsByID[list.id]
                if existing == nil || (existing?.items.isEmpty == true && !list.items.isEmpty) {
                    listsByID[list.id] = list
                }
            }
        }
        for entry in entries where entry.key.hasPrefix("grocery.list.") {
            guard let list = try? decoder.decode(GroceryList.self, from: entry.value.data) else {
                continue
            }
            if fallback == nil { fallback = list }
            listsByID[list.id] = list
            if !listIDs.contains(list.id) { listIDs.append(list.id) }
        }
        return listIDs.compactMap { listsByID[$0] }.first ?? fallback
    }

    private func connectedSources(
        _ entries: [(key: String, value: CachedEntry)]
    ) -> [SourceId] {
        let decoder = JSONDecoder()
        var connected: [SourceId] = []
        for entry in entries where entry.key.hasPrefix("connections.list.") {
            guard let page = try? decoder.decode(
                ConnectionListResponse.self,
                from: entry.value.data
            ) else { continue }
            for connection in page.items
                // A connection in error still holds its data, until it is disconnected.
                where connection.status != .disconnected && !connected.contains(connection.provider) {
                connected.append(connection.provider)
            }
        }
        return connected
    }
}
