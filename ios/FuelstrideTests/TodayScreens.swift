import FuelstrideDesign
import FuelstrideKit
import SwiftUI
@testable import Fuelstride

/// Today in each of its states, for the design review images.
@MainActor
enum TodayScreens {
    static func register() {
        phone("today-content", .content(TodayPreviewData.full, isStale: false))
        phone("today-shop-no-prices", .content(TodayPreviewData.noShopPrices, isStale: false))
        phone("today-done", .content(TodayPreviewData.completed, isStale: false))
        phone("today-refuel", .content(TodayPreviewData.refuel, isStale: false))
        phone("today-refuel-short", .content(TodayPreviewData.refuelShort, isStale: false))
        phone("today-refuel-easy-session", .content(TodayPreviewData.refuelLight, isStale: false))
        phone("today-no-plan", .content(TodayPreviewData.insufficient, isStale: false))
        phone("today-offline", .content(TodayPreviewData.full, isStale: true))
        ScreenGallery.registerScreen("today-refresh-failed") {
            let model = TodayViewModel(previewState: .content(TodayPreviewData.full, isStale: false))
            model.refreshes = RefreshTracker(
                failure: .api(APIError(code: .internalError, message: "The server is unavailable."))
            )
            return TodayScreen(model: model) {}
        }
        phone("today-loading", .loading)
        phone("today-empty", .empty)
        phone("today-error", .error(.api(APIError(code: .internalError, message: "The server is unavailable."))))
        phone("today-error-offline", .error(.offline))
        column("today-content-whole", TodayPreviewData.full)
        column("today-refuel-whole", TodayPreviewData.refuelShort)
        column("today-rest-whole", TodayPreviewData.rest)
    }

    private static func phone(_ name: String, _ state: TodayScreenState) {
        ScreenGallery.registerScreen(name) {
            TodayScreen(model: TodayViewModel(previewState: state)) {}
        }
    }

    private static func column(_ name: String, _ content: TodayContent) {
        ScreenGallery.registerScreen(name, fullHeight: true) {
            TodayContentColumn(
                model: TodayViewModel(previewState: .content(content, isStale: false)),
                content: content,
                topInset: 54,
                onOpenSettings: {},
                onOpenTab: { _ in }
            )
        }
    }
}
