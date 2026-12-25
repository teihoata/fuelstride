import Foundation
import Testing
@testable import FuelstrideKit
@testable import Fuelstride

/// The Shop tile on Today: a list with no prices says there is no estimate, not $0.00.
@MainActor
@Suite struct TodayShopTileTests {
    private func loadedModel(with shop: ShopStubService) async throws -> TodayViewModel {
        let service = FakeTodayService()
        service.dailyStream = TestFixtures.stream([
            .loading,
            .content(try TestFixtures.daily(), isStale: false)
        ])
        service.planStream = TestFixtures.stream([.loading, .content(try TestFixtures.plan(), isStale: false)])
        let workout = try TestFixtures.workout()
        service.workoutsStream = TestFixtures.stream([
            .loading,
            .content(WorkoutListResponse(items: [workout], nextCursor: nil), isStale: false)
        ])
        let proposal = try TestFixtures.proposal()
        service.proposalsStream = TestFixtures.stream([
            .loading,
            .content(TestFixtures.proposalsPage([proposal]), isStale: false)
        ])
        service.targetsStream = TestFixtures.stream([
            .loading,
            .content(try TestTrainFixtures.targets(), isStale: false)
        ])
        service.mealPlanStream = TestFixtures.stream([
            .loading,
            .content(try TestTrainFixtures.mealPlan(), isStale: false)
        ])
        service.recipeStreams["recipe-1"] = [
            .loading,
            .content(try TestTrainFixtures.recipe(), isStale: false)
        ]
        service.profileStream = TestFixtures.stream([
            .loading,
            .content(try TestFixtures.me(), isStale: false)
        ])
        service.connectionsStream = TestFixtures.stream([
            .loading,
            .content(try TestTrainFixtures.connections(), isStale: false)
        ])
        let model = TodayViewModel(service: service, shop: shop) { TestFixtures.now }
        await model.loadIfNeeded()
        return model
    }

    private func shop(with list: ShopListData, estimate: ShopEstimateData) -> ShopStubService {
        let shop = ShopStubService()
        shop.listSummaryStates = [.content(ShopListsData(lists: [list]), isStale: false)]
        shop.listStates = [.content(list, isStale: false)]
        shop.estimateStates = [.content(estimate, isStale: false)]
        shop.retailerStates = [.content(ShopPreviewData.retailers, isStale: false)]
        return shop
    }

    private func unpriced(_ list: ShopListData) -> (ShopListData, ShopEstimateData) {
        let items = list.items.map { item in
            ShopItem(
                id: item.id,
                name: item.name,
                quantity: item.quantity,
                unit: item.unit,
                aisle: item.aisle,
                estimate: ShopPriceEstimate(cents: 0, basis: .none, observedAt: nil, retailer: nil),
                checked: item.checked
            )
        }
        let unpricedList = ShopListData(
            id: list.id,
            title: list.title,
            retailer: list.retailer,
            items: items
        )
        let estimate = ShopEstimateData(
            listId: list.id,
            totalCents: 0,
            items: items.map { item in
                ShopEstimateItem(
                    itemId: item.id,
                    estimate: ShopPriceEstimate(cents: 0, basis: .none, observedAt: nil, retailer: nil)
                )
            }
        )
        return (unpricedList, estimate)
    }

    @Test func noPricesShowsNoEstimateRatherThanZero() async throws {
        let (list, estimate) = unpriced(ShopPreviewData.list)
        let model = try await loadedModel(with: shop(with: list, estimate: estimate))
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content")
            return
        }
        #expect(content.shop?.itemsLeft == list.items.count)
        #expect(content.shop?.totalCents == nil)
    }

    @Test func aPricedItemKeepsTheTotal() async throws {
        let model = try await loadedModel(
            with: shop(with: ShopPreviewData.list, estimate: ShopPreviewData.estimate)
        )
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content")
            return
        }
        #expect(content.shop?.totalCents == ShopPreviewData.estimate.totalCents)
    }
}
