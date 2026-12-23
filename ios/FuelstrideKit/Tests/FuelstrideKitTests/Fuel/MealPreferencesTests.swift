import Foundation
import Testing
@testable import FuelstrideKit

private final class FakePreferences: MealPreferencesServicing, @unchecked Sendable {
    var me: APIResult<MeResponse>
    /// Nil answers a save by echoing what was sent.
    var updateResult: APIResult<MeResponse>?
    private(set) var bodies: [UpdateMeBody] = []

    init(_ me: APIResult<MeResponse>) {
        self.me = me
    }

    func freshMe() async -> APIResult<MeResponse> { me }

    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        bodies.append(body)
        if let updateResult { return updateResult }
        guard let dietary = body.dietary, let size = body.householdSize else { return .offline }
        return .success(response(dietary: dietary, householdSize: size))
    }
}

private let defaults = DietaryPrefs(
    pattern: .omnivore,
    allergens: [],
    dislikes: [],
    cookingSkill: .basic,
    maxWeeknightMinutes: 30
)

private let chosen = DietaryPrefs(
    pattern: .vegetarian,
    allergens: [.peanuts],
    dislikes: ["coriander"],
    cookingSkill: .confident,
    maxWeeknightMinutes: 45
)

private func response(dietary: DietaryPrefs = chosen, householdSize: Int = 2) -> MeResponse {
    MeResponse(
        user: User(id: "u1", email: "alex.tane@example.test", createdAt: "2026-12-01T08:00:00Z"),
        profile: Profile(
            userId: "u1",
            displayName: nil,
            birthYear: nil,
            sex: nil,
            heightCm: nil,
            weightKg: nil,
            timeZone: "Pacific/Auckland",
            locale: "en-NZ",
            energyUnit: .kJ,
            dietary: dietary,
            householdSize: householdSize,
            weeklyGroceryBudgetCents: nil
        )
    )
}

@MainActor
@Suite struct MealPreferencesViewModelTests {
    private func loaded(
        _ service: FakePreferences,
        confirmations: InMemoryMealPreferencesConfirmations = .init()
    ) async -> MealPreferencesViewModel {
        let model = MealPreferencesViewModel(services: service, confirmations: confirmations)
        await model.loadIfNeeded()
        return model
    }

    @Test func loadsTheSavedValues() async {
        let model = await loaded(FakePreferences(.success(response())))
        #expect(model.loadState == .editing)
        #expect(model.draft?.allergens == [.peanuts])
        #expect(model.draft?.householdSize == 2)
        #expect(!model.hasChanges)
        #expect(!model.isStartingValues)
    }

    @Test func loadFailuresAreSaid() async {
        let offline = await loaded(FakePreferences(.offline))
        #expect(offline.loadState == .failed(.offline))
        #expect(offline.draft == nil)
        let failed = await loaded(FakePreferences(.failure(APIError(code: .internalError, message: "Down."))))
        #expect(failed.loadState == .failed(.api("Down.")))
    }

    @Test func saveSendsEveryField() async {
        let service = FakePreferences(.success(response()))
        let model = await loaded(service)
        model.toggle(.milk)
        model.toggle(.gluten)
        model.draft?.householdSize = 4
        model.newDislike = "  Olives "
        model.addDislike()
        model.newDislike = "CORIANDER"
        model.addDislike()
        #expect(model.hasChanges)

        #expect(await model.save() != nil)

        #expect(service.bodies == [UpdateMeBody(
            dietary: DietaryPrefs(
                pattern: .vegetarian,
                allergens: [.gluten, .peanuts, .milk],
                dislikes: ["coriander", "Olives"],
                cookingSkill: .confident,
                maxWeeknightMinutes: 45
            ),
            householdSize: 4
        )])
        #expect(!model.hasChanges)
    }

    @Test func aTypedDislikeIsSavedWithoutPressingAdd() async {
        let service = FakePreferences(.success(response()))
        let model = await loaded(service)
        model.newDislike = "olives"
        #expect(model.hasChanges)
        _ = await model.save()
        #expect(service.bodies.first?.dietary?.dislikes == ["coriander", "olives"])
    }

    @Test(arguments: [
        APIResult<MeResponse>.offline,
        .failure(APIError(code: .internalError, message: "Down.")),
        // An answer that lost the allergy.
        .success(response(dietary: defaults))
    ])
    func aFailedSaveKeepsTheEdits(result: APIResult<MeResponse>) async {
        let service = FakePreferences(.success(response()))
        service.updateResult = result
        let model = await loaded(service)
        model.toggle(.sesame)

        #expect(await model.save() == nil)

        #expect(model.draft?.allergens == [.peanuts, .sesame])
        #expect(model.hasChanges)
        #expect(model.saveFailure != nil)
        #expect(!model.isSaving)
    }

    @Test func startingValuesAreFlaggedUntilSaved() async {
        let confirmations = InMemoryMealPreferencesConfirmations()
        let service = FakePreferences(.success(response(dietary: defaults, householdSize: 1)))
        let model = await loaded(service, confirmations: confirmations)
        #expect(model.isStartingValues)

        _ = await model.save()

        #expect(!model.isStartingValues)
        #expect(confirmations.isConfirmed(userId: "u1"))
        let untouched = response(dietary: defaults, householdSize: 1)
        #expect(!needsPreferenceCheck(untouched, confirmations: confirmations))
    }
}

@Suite struct MealWeekTests {
    // 21/12/2026 is a Monday.
    @Test(arguments: [
        ("2026-12-21", MealWeek.thisWeek),
        ("2026-12-23", .thisWeek),
        ("2026-12-24", .nextWeek),
        ("2026-12-27", .nextWeek)
    ])
    func suggestsTheUsefulWeek(today: String, week: MealWeek) {
        #expect(MealWeek.suggested(today: today) == week)
    }

    @Test func startsOnMonday() {
        #expect(MealWeek.thisWeek.weekStart(today: "2026-12-27") == "2026-12-21")
        #expect(MealWeek.nextWeek.weekStart(today: "2026-12-27") == "2026-12-28")
        #expect(MealWeek.nextWeek.weekStart(today: "2026-12-31") == "2027-01-04")
        #expect(MealWeek.thisWeek.passedDays(today: "2026-12-23") == 2)
        #expect(MealWeek.nextWeek.passedDays(today: "2026-12-23") == 0)
    }

    @Test func adviceNamesChoicesButNeverAllergies() {
        let message = MealWeekAdvice.message(for: MealPreferences(profile: response().profile))
        #expect(message.contains("weeknight limit (now 45 min)"))
        #expect(message.contains("dislikes"))
        #expect(message.contains("dietary pattern"))
        #expect(message.hasSuffix("Keep your allergies as they are."))
    }
}
