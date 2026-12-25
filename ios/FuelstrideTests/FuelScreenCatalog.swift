import FuelstrideKit
import SwiftUI
import Testing
@testable import Fuelstride

/// Every Fuel screen and state, for the rendered images the design review looks at.
@MainActor
enum FuelScreenCatalog {
    private static var isRegistered = false
    private static let apiError = FuelScreenError.api("The nutrition service is not available right now.")

    static func register() {
        guard !isRegistered else { return }
        isRegistered = true
        registerHome()
        registerRecipe()
        registerSwap()
        registerGenerate()
        registerMealPreferences()
        registerAddWeek()
    }

    /// Today without a training plan: the server still calls it a rest day.
    static var noPlanDay: FuelDayModel {
        let day = FuelPreviewData.dayModel
        let json = """
        {"date": "\(day.selectedDate)", "dayType": "rest", "energyKJ": 9000, "proteinG": 110,
         "carbsG": 250, "fatG": 80, "fibreG": 30, "fluidMl": 2500}
        """
        return FuelDayModel(
            plan: day.plan,
            selectedDate: day.selectedDate,
            dayChoices: day.dayChoices,
            targets: try? JSONDecoder().decode(NutritionTargets.self, from: Data(json.utf8)),
            targetsUnavailable: false,
            meals: day.meals,
            energyUnit: day.energyUnit,
            noPlan: true
        )
    }

    static var twoWeeksDay: FuelDayModel {
        let day = FuelPreviewData.dayModel
        return FuelDayModel(
            plan: day.plan,
            selectedDate: day.selectedDate,
            dayChoices: day.dayChoices,
            targets: day.targets,
            targetsUnavailable: false,
            meals: day.meals,
            energyUnit: day.energyUnit,
            tomorrowDayType: day.tomorrowDayType,
            weeks: [
                FuelWeekChoice(id: day.plan.mealPlanId, title: "This week"),
                FuelWeekChoice(id: "next-week", title: "Next week")
            ]
        )
    }

    static func home(_ state: FuelScreenState<FuelDayModel>) -> some View {
        FuelHomeView(model: FuelPreviewData.home(state))
    }

    static func recipe(_ state: FuelScreenState<FuelRecipeDetailModel>) -> some View {
        FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(state))
    }

    static func swap(_ state: FuelSwapState) -> some View {
        FuelSwapMealView(model: FuelPreviewData.swap(state))
    }

    static func generate(_ state: FuelGenerateWeekState) -> some View {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(state))
    }

    static func mealPreferences(_ model: MealPreferencesViewModel) -> some View {
        MealPreferencesSheet(model: model, onClose: {}, onSaved: { _ in })
    }

    static func addWeek(_ state: FuelAddWeekState) -> some View {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(state))
    }

    private static func add<Content: View>(_ name: String, _ view: @escaping () -> Content) {
        ScreenGallery.registerScreen("fuel-\(name)", view)
    }

    private static func registerHome() {
        add("content") { home(.content(FuelPreviewData.dayModel, isStale: false)) }
        add("two-weeks") { home(.content(twoWeeksDay, isStale: false)) }
        add("no-plan") { home(.content(noPlanDay, isStale: false)) }
        add("offline-saved") { home(.content(FuelPreviewData.dayModel, isStale: true)) }
        add("loading") { home(.loading) }
        add("empty") { home(.empty) }
        add("error") { home(.error(apiError)) }
        add("offline") { home(.error(.offline)) }
    }

    private static func registerRecipe() {
        add("recipe-content") { recipe(.content(FuelPreviewData.recipeDetailModel, isStale: false)) }
        add("recipe-offline-saved") { recipe(.content(FuelPreviewData.recipeDetailModel, isStale: true)) }
        add("recipe-loading") { recipe(.loading) }
        add("recipe-empty") { recipe(.empty) }
        add("recipe-error") { recipe(.error(apiError)) }
        add("recipe-offline") { recipe(.error(.offline)) }
    }

    private static func registerSwap() {
        add("swap-content") { swap(.content(FuelPreviewData.swapContent, isStale: false)) }
        add("swap-offline-saved") { swap(.content(FuelPreviewData.swapContent, isStale: true)) }
        add("swap-loading") { swap(.loading) }
        add("swap-empty") { swap(.empty) }
        add("swap-saving") { swap(.saving(FuelPreviewData.swapContent)) }
        add("swap-saved") { swap(.saved(FuelPreviewData.plan)) }
        add("swap-error") { swap(.error(apiError)) }
        add("swap-offline") { swap(.error(.offline)) }
    }

    private static func registerGenerate() {
        let review = FuelPreviewData.review
        add("week-preferences") { generate(.preferences(FuelPreviewData.preferences, isStale: false)) }
        add("week-loading") { generate(.loading) }
        add("week-generating") { generate(.generating(FuelPreviewData.preferences)) }
        add("week-review") { generate(.review(review)) }
        add("week-accepting") { generate(.submitting(.accept, review)) }
        add("week-accept-failed") { generate(.submissionFailed(.accept, review, apiError)) }
        add("week-accepted") { generate(.accepted(FuelPreviewData.plan)) }
        add("week-rejected") { generate(.rejected) }
        add("week-empty") { generate(.empty) }
        add("week-failed") { generate(.error(apiError)) }
        add("week-offline") { generate(.error(.offline)) }
    }

    private static func registerMealPreferences() {
        add("week-starting-values") {
            generate(.preferences(FuelPreviewData.startingPreferences, isStale: false))
        }
        add("week-next") { generate(.preferences(FuelPreviewData.nextWeekPreferences, isStale: false)) }
        add("week-preferences-offline") { generate(.preferences(FuelPreviewData.preferences, isStale: true)) }
        add("week-check-first") {
            FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
                .preferences(FuelPreviewData.preferences, isStale: false),
                checkMessage: "Your preferences have changed. Check them, then generate."
            ))
        }
        add("week-nothing-fits") {
            generate(.error(.noWeekFits(
                "The recipe library couldn't make a week that passed every check. "
                    + "Try fewer dislikes, then generate again. Keep your allergies as they are."
            )))
        }
        add("preferences-content") { mealPreferences(FuelPreviewData.mealEditor()) }
        add("preferences-starting-values") { mealPreferences(FuelPreviewData.mealEditor(startingValues: true)) }
        add("preferences-save-offline") {
            mealPreferences(FuelPreviewData.mealEditor(saveFailure: .offline))
        }
        add("preferences-save-failed") {
            mealPreferences(FuelPreviewData.mealEditor(saveFailure: .api("The service is not available right now.")))
        }
        add("preferences-loading") { mealPreferences(FuelPreviewData.mealEditor(.loading)) }
        add("preferences-offline") { mealPreferences(FuelPreviewData.mealEditor(.failed(.offline))) }
        add("preferences-error") {
            mealPreferences(FuelPreviewData.mealEditor(.failed(.api("The service is not available right now."))))
        }
    }

    private static func registerAddWeek() {
        add("grocery-ready") { addWeek(.ready(FuelPreviewData.weekSummary)) }
        add("grocery-adding") { addWeek(.adding(FuelPreviewData.weekSummary)) }
        add("grocery-added") { addWeek(.added(FuelPreviewData.groceryList)) }
        add("grocery-empty") { addWeek(.empty) }
        add("grocery-error") { addWeek(.error(apiError)) }
        add("grocery-offline") { addWeek(.error(.offline)) }
    }
}

/// The long content screens drawn at their full length, so nothing below the fold goes unseen.
@MainActor
@Suite struct FuelFullLengthRenderTests {
    @Test(arguments: PreviewMode.allCases)
    func rendersTheWholeFuelContent(mode: PreviewMode) throws {
        let harness = DesignRenderTests()
        let day = FuelPreviewData.dayModel
        let screens: [(String, AnyView)] = [
            ("content", AnyView(FuelScreenCatalog.home(.content(day, isStale: false)))),
            ("no-plan", AnyView(FuelScreenCatalog.home(.content(FuelScreenCatalog.noPlanDay, isStale: false)))),
            ("recipe", AnyView(FuelScreenCatalog.recipe(.content(FuelPreviewData.recipeDetailModel, isStale: false)))),
            ("swap", AnyView(FuelScreenCatalog.swap(.content(FuelPreviewData.swapContent, isStale: false)))),
            ("week-review", AnyView(FuelScreenCatalog.generate(.review(FuelPreviewData.review)))),
            ("week-starting-values", AnyView(FuelScreenCatalog.generate(
                .preferences(FuelPreviewData.startingPreferences, isStale: false)
            )))
        ]
        let height: CGFloat = mode == .largestText ? 3200 : 1800
        for (name, view) in screens {
            let image = try #require(harness.render(view, mode: mode, phoneSized: true, height: height))
            #expect(image.size.height == height)
            try harness.write(image, name: "screen-fuel-full-\(name)-\(mode.rawValue)")
        }
    }

    /// The editor is too long for the renderer above at largest text: its PNG cannot be written.
    @Test(arguments: PreviewMode.allCases)
    func rendersTheWholePreferencesEditor(mode: PreviewMode) async throws {
        let height: CGFloat = mode == .largestText ? 4400 : 1800
        // The host supplies the mode's colours and text size; the window alone does not.
        try await ScreenSnapshot.write(
            FuelPreviewHost(mode) { FuelScreenCatalog.mealPreferences(FuelPreviewData.mealEditor()) },
            name: "fuel-full-preferences",
            mode: mode,
            tallHeight: height
        )
        try await ScreenSnapshot.write(
            FuelPreviewHost(mode) {
                FuelScreenCatalog.mealPreferences(
                    FuelPreviewData.mealEditor(startingValues: true, saveFailure: .offline)
                )
            },
            name: "fuel-full-preferences-save-offline",
            mode: mode,
            tallHeight: height
        )
    }
}
