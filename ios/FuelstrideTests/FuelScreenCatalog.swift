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
        registerAddWeek()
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

    static func addWeek(_ state: FuelAddWeekState) -> some View {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(state))
    }

    private static func add<Content: View>(_ name: String, _ view: @escaping () -> Content) {
        ScreenGallery.registerScreen("fuel-\(name)", view)
    }

    private static func registerHome() {
        add("content") { home(.content(FuelPreviewData.dayModel, isStale: false)) }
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
            ("recipe", AnyView(FuelScreenCatalog.recipe(.content(FuelPreviewData.recipeDetailModel, isStale: false)))),
            ("swap", AnyView(FuelScreenCatalog.swap(.content(FuelPreviewData.swapContent, isStale: false)))),
            ("week-review", AnyView(FuelScreenCatalog.generate(.review(FuelPreviewData.review))))
        ]
        let height: CGFloat = mode == .largestText ? 3200 : 1800
        for (name, view) in screens {
            let image = try #require(harness.render(view, mode: mode, phoneSized: true, height: height))
            #expect(image.size.height == height)
            try harness.write(image, name: "screen-fuel-full-\(name)-\(mode.rawValue)")
        }
    }
}
