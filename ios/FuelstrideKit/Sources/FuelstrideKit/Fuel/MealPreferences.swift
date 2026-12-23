import Foundation

/// The six choices that shape a meal plan: the profile's dietary preferences and household size.
public struct MealPreferences: Equatable, Sendable {
    public var pattern: DietaryPattern
    public var allergens: Set<Allergen>
    public var dislikes: [String]
    public var cookingSkill: CookingSkill
    public var maxWeeknightMinutes: Int
    public var householdSize: Int

    public init(profile: Profile) {
        pattern = profile.dietary.pattern
        allergens = Set(profile.dietary.allergens)
        dislikes = profile.dietary.dislikes
        cookingSkill = profile.dietary.cookingSkill
        maxWeeknightMinutes = profile.dietary.maxWeeknightMinutes
        householdSize = profile.householdSize
    }

    /// The whole of `dietary`: the server replaces it in one piece, so every field is sent.
    public var dietary: DietaryPrefs {
        DietaryPrefs(
            pattern: pattern,
            allergens: Allergen.allCases.filter(allergens.contains),
            dislikes: dislikes,
            cookingSkill: cookingSkill,
            maxWeeknightMinutes: maxWeeknightMinutes
        )
    }

    public var updateBody: UpdateMeBody {
        UpdateMeBody(dietary: dietary, householdSize: householdSize)
    }

    /// Whether these are still the values the server gives a new account.
    public var isServerDefault: Bool {
        pattern == .omnivore && allergens.isEmpty && dislikes.isEmpty && cookingSkill == .basic
            && maxWeeknightMinutes == 30 && householdSize == 1
    }
}

/// Fresh reads and writes of the profile. Neither may answer from a cache.
public protocol MealPreferencesServicing: Sendable {
    func freshMe() async -> APIResult<MeResponse>
    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse>
}

/// Remembers who has saved their preferences, so that someone who checked the starting values and
/// kept them is not asked to check them again. The server does not record this.
public protocol MealPreferencesConfirmations: Sendable {
    func isConfirmed(userId: String) -> Bool
    func confirm(userId: String)
}

public struct DefaultsMealPreferencesConfirmations: MealPreferencesConfirmations {
    public init() {}

    private func key(_ userId: String) -> String { "mealPreferencesConfirmed.\(userId)" }

    public func isConfirmed(userId: String) -> Bool {
        UserDefaults.standard.bool(forKey: key(userId))
    }

    public func confirm(userId: String) {
        UserDefaults.standard.set(true, forKey: key(userId))
    }
}

public final class InMemoryMealPreferencesConfirmations: MealPreferencesConfirmations, @unchecked Sendable {
    private let lock = NSLock()
    private var confirmed: Set<String> = []

    public init() {}

    public func isConfirmed(userId: String) -> Bool {
        lock.withLock { confirmed.contains(userId) }
    }

    public func confirm(userId: String) {
        lock.withLock { _ = confirmed.insert(userId) }
    }
}

/// Whether a profile still needs its owner to check the starting values.
public func needsPreferenceCheck(
    _ response: MeResponse,
    confirmations: any MealPreferencesConfirmations
) -> Bool {
    MealPreferences(profile: response.profile).isServerDefault
        && !confirmations.isConfirmed(userId: response.user.id)
}
