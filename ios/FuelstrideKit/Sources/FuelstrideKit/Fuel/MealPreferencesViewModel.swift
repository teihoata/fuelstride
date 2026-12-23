import Foundation
import Observation

/// Why the preferences could not be loaded or saved.
public enum MealPreferencesFailure: Equatable, Sendable {
    case offline
    case api(String)
    /// The server answered, but what it kept is not what was sent.
    case notKept

    public var message: String {
        switch self {
        case .offline:
            "You're offline. Nothing was saved. Your changes are still here; save again when you're connected."
        case .api(let message):
            "\(message) Nothing was saved. Your changes are still here."
        case .notKept:
            "The server did not keep all your choices. Your changes are still here; try saving again."
        }
    }
}

public enum MealPreferencesLoadState: Equatable, Sendable {
    case loading
    case editing
    case failed(MealPreferencesFailure)
}

/// The meal preferences editor: loads fresh values, holds the edits and saves them as a whole.
@MainActor
@Observable
public final class MealPreferencesViewModel {
    public static let weeknightRange = 10...180
    public static let householdRange = 1...12

    public private(set) var loadState: MealPreferencesLoadState = .loading
    public var draft: MealPreferences?
    public var newDislike = ""
    public private(set) var isSaving = false
    public private(set) var saveFailure: MealPreferencesFailure?
    public private(set) var isStartingValues = false

    @ObservationIgnored private let services: any MealPreferencesServicing
    @ObservationIgnored private let confirmations: any MealPreferencesConfirmations
    private var saved: MealPreferences?
    @ObservationIgnored private var hasLoaded = false

    public init(
        services: any MealPreferencesServicing,
        confirmations: any MealPreferencesConfirmations
    ) {
        self.services = services
        self.confirmations = confirmations
    }

    /// An editor already holding a response, for previews and rendered images.
    public convenience init(
        response: MeResponse,
        services: any MealPreferencesServicing,
        confirmations: any MealPreferencesConfirmations,
        saveFailure: MealPreferencesFailure? = nil
    ) {
        self.init(services: services, confirmations: confirmations)
        show(response)
        self.saveFailure = saveFailure
        hasLoaded = true
    }

    /// An editor fixed in a loading or failed state, for previews and rendered images.
    public convenience init(
        loadState: MealPreferencesLoadState,
        services: any MealPreferencesServicing,
        confirmations: any MealPreferencesConfirmations
    ) {
        self.init(services: services, confirmations: confirmations)
        self.loadState = loadState
        hasLoaded = true
    }

    public var hasChanges: Bool {
        draft != saved || !trimmedDislike.isEmpty
    }

    public func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    public func load() async {
        hasLoaded = true
        loadState = .loading
        switch await services.freshMe() {
        case .success(let response):
            show(response)
        case .offline:
            loadState = .failed(.offline)
        case .failure(let error):
            loadState = .failed(.api(error.message))
        }
    }

    public func toggle(_ allergen: Allergen) {
        if draft?.allergens.remove(allergen) == nil {
            draft?.allergens.insert(allergen)
        }
    }

    /// Moves the typed food into the list, unless it is blank or already there.
    public func addDislike() {
        let food = trimmedDislike
        newDislike = ""
        guard !food.isEmpty,
              draft?.dislikes.contains(where: { $0.caseInsensitiveCompare(food) == .orderedSame }) == false
        else { return }
        draft?.dislikes.append(food)
    }

    public func removeDislike(_ food: String) {
        draft?.dislikes.removeAll { $0 == food }
    }

    /// Saves every field. Returns the server's answer only when it kept what was sent.
    public func save() async -> MeResponse? {
        guard !isSaving else { return nil }
        // A food typed but not yet added is still a dislike.
        addDislike()
        guard let sent = draft else { return nil }
        isSaving = true
        saveFailure = nil
        defer { isSaving = false }
        switch await services.updateMe(sent.updateBody) {
        case .success(let response):
            let kept = MealPreferences(profile: response.profile)
            guard kept.dietary.matches(sent.dietary), kept.householdSize == sent.householdSize else {
                saveFailure = .notKept
                return nil
            }
            confirmations.confirm(userId: response.user.id)
            show(response)
            return response
        case .offline:
            saveFailure = .offline
        case .failure(let error):
            saveFailure = .api(error.message)
        }
        return nil
    }

    private var trimmedDislike: String {
        newDislike.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func show(_ response: MeResponse) {
        let preferences = MealPreferences(profile: response.profile)
        draft = preferences
        saved = preferences
        isStartingValues = needsPreferenceCheck(response, confirmations: confirmations)
        loadState = .editing
    }
}

private extension DietaryPrefs {
    /// Equal but for the order of the lists.
    func matches(_ other: DietaryPrefs) -> Bool {
        pattern == other.pattern && Set(allergens) == Set(other.allergens)
            && Set(dislikes) == Set(other.dislikes) && cookingSkill == other.cookingSkill
            && maxWeeknightMinutes == other.maxWeeknightMinutes
    }
}
