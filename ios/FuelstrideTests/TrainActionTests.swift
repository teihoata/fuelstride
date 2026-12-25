import Foundation
import FuelstrideDesign
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct TrainActionTests {
    private func loaded(result: APIResult<PlannedWorkout>) async throws -> (TrainViewModel, FakeTrainService) {
        let service = FakeTrainService()
        let plan = try TestFixtures.plan()
        service.planStream = TestFixtures.stream([.content(plan, isStale: false)])
        service.updateResult = result
        let model = TrainViewModel(service: service) { TestFixtures.now }
        await model.loadIfNeeded()
        return (model, service)
    }

    private func content(_ model: TrainViewModel) throws -> TrainContent {
        guard case .content(let value, _) = model.state else {
            throw CancellationError()
        }
        return value
    }

    @Test func heroNamesTheWeekAndItsSkyline() async throws {
        let (model, _) = try await loaded(result: .offline)
        let value = try content(model)
        #expect(value.heroStatement == "Week 1. Base.")
        #expect(value.heroEyebrow.hasPrefix("Week 1 of "))
        #expect(value.skyline.count == 7)
        #expect(value.selectedPlanned.first?.durationMinutes == 50)
    }

    @Test func doneOfflineUpdatesTheCardAndPulsesOnce() async throws {
        let (model, service) = try await loaded(result: .offline)
        let id = try #require(try content(model).selectedPlanned.first?.id)
        await model.markDone(id)
        #expect(service.updateCalls.first?.body.status == .done)
        #expect(try content(model).selectedPlanned.first?.status == .done)
        #expect(model.donePulse == 1)
        #expect(model.actionNotice != nil)
    }

    @Test func skipDoesNotPulse() async throws {
        let (model, _) = try await loaded(result: .offline)
        let id = try #require(try content(model).selectedPlanned.first?.id)
        await model.skip(id)
        #expect(try content(model).selectedPlanned.first?.status == .skipped)
        #expect(model.donePulse == 0)
    }

    @Test func aRefusedUpdateLeavesTheSessionPlanned() async throws {
        let failure = APIError(code: .internalError, message: "No.")
        let (model, _) = try await loaded(result: .failure(failure))
        let id = try #require(try content(model).selectedPlanned.first?.id)
        await model.markDone(id)
        #expect(try content(model).selectedPlanned.first?.status == .planned)
        #expect(model.actionError == "Could not update the workout: No.")
    }

    @Test func stoppingThePlanShowsNoPlan() async throws {
        let (model, service) = try await loaded(result: .offline)
        let planId = try #require(try content(model).planId)
        await model.stopPlan()
        #expect(service.stopCalls == [planId])
        #expect(model.actionError == nil)
        #expect(model.state == .empty)
    }

    @Test func stoppingOfflineSaysSoAndKeepsThePlan() async throws {
        let (model, service) = try await loaded(result: .offline)
        service.stopResult = .offline
        await model.stopPlan()
        #expect(try content(model).hasPlan)
        #expect(model.actionError == "Couldn't stop the plan: no connection to Fuelstride. Your plan is unchanged.")
    }

    @Test func aRefusedStopKeepsThePlan() async throws {
        let (model, service) = try await loaded(result: .offline)
        service.stopResult = .failure(APIError(code: .internalError, message: "Server trouble"))
        await model.stopPlan()
        #expect(try content(model).hasPlan)
        #expect(model.actionError == "Couldn't stop the plan: Server trouble. Your plan is unchanged.")
    }

    @Test func voiceOverReadsTheHeroTopDown() throws {
        let value = TrainPreviewData.content
        #expect(HeroReadingOrder.eyebrow > HeroReadingOrder.headline)
        #expect(HeroReadingOrder.headline > HeroReadingOrder.chart)
        let summary = HeroReadingOrder.summary(
            eyebrow: value.heroEyebrow,
            statement: value.heroStatement,
            days: value.skyline
        )
        #expect(summary.hasSuffix("Week 3. Build. 6 training days, 1 rest day."))
    }
}
