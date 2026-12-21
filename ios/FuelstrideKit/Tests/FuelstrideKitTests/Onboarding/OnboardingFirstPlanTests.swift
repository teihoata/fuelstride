import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct FirstPlanViewModelTests {
    private func jobResponse() throws -> JobAcceptedResponse {
        try onboardingFixture("generate-training-plan.response.json", as: JobAcceptedResponse.self)
    }

    private func makeModel(
        goals: StubGoalService,
        progress: OnboardingProgress = OnboardingProgress(
            currentStep: .firstPlan,
            goalId: "goal-1",
            goalTitle: "Auckland Half Marathon"
        )
    ) -> (FirstPlanViewModel, InMemoryOnboardingProgressStore) {
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = FirstPlanViewModel(goals: goals, store: store, initialProgress: progress)
        return (model, store)
    }

    @Test func prepareLoadsTheGoalAndAnyEarlierOutcome() {
        let calls = StubGoalService()
        let (model, _) = makeModel(goals: calls)
        model.prepare()
        #expect(model.goalId == "goal-1")
        #expect(model.goalTitle == "Auckland Half Marathon")
        #expect(model.outcome == nil)

        let requested = OnboardingProgress(
            currentStep: .firstPlan,
            goalId: "goal-1",
            firstPlan: .requested(jobId: "job-9")
        )
        let store = InMemoryOnboardingProgressStore(progress: requested)
        let resumed = FirstPlanViewModel(goals: calls, store: store, initialProgress: requested)
        resumed.prepare()
        #expect(resumed.outcome == .requested(jobId: "job-9"))
    }

    @Test func generatingWithoutAGoalShowsAnErrorAndDoesNotCallTheAPI() async {
        let goals = StubGoalService()
        let progress = OnboardingProgress(currentStep: .firstPlan)
        let (model, _) = makeModel(goals: goals, progress: progress)
        let generated = await model.generate()
        #expect(!generated)
        #expect(model.error == .custom("Add a goal before generating a plan."))
        #expect(model.errorMessage == "Add a goal before generating a plan.")
        #expect(await goals.generateGoalIds.isEmpty)
    }

    @Test func generatingQueuesThePlanAndSavesTheOutcome() async throws {
        let job = try jobResponse()
        let goals = StubGoalService(generateResult: .success(job))
        let (model, store) = makeModel(goals: goals)
        let generated = await model.generate()

        #expect(generated)
        #expect(model.outcome == .requested(jobId: job.jobId))
        #expect(await goals.generateGoalIds == ["goal-1"])
        #expect(store.load()?.firstPlan == .requested(jobId: job.jobId))
    }

    @Test func generatingShowsLoadingUntilTheCallReturns() async throws {
        let job = try jobResponse()
        let goals = StubGoalService(
            generateResult: .success(job),
            delayNanoseconds: 80_000_000
        )
        let (model, _) = makeModel(goals: goals)
        model.prepare()
        let task = Task { await model.generate() }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isLoading)
        #expect(model.skip() == false)
        _ = await task.value
        #expect(!model.isLoading)
        #expect(model.outcome == .requested(jobId: job.jobId))
    }

    @Test func generatingFailureAndOfflineCanBeRetried() async throws {
        let goals = StubGoalService(generateResult: .failure(stubAPIError(.featureUnavailable)))
        let (model, store) = makeModel(goals: goals)
        let first = await model.generate()
        #expect(!first)
        #expect(model.error == .api(.featureUnavailable))
        #expect(model.errorMessage == "This isn't available right now. Try again later.")
        #expect(model.outcome == nil)
        #expect(store.load()?.firstPlan == nil)

        await goals.set(generateResult: .offline)
        let second = await model.generate()
        #expect(!second)
        #expect(model.error == .offline)
        #expect(model.outcome == nil)

        let job = try jobResponse()
        await goals.set(generateResult: .success(job))
        let third = await model.generate()
        #expect(third)
        #expect(model.errorMessage == nil)
        #expect(model.outcome == .requested(jobId: job.jobId))
    }

    @Test func skippingSavesTheSkippedOutcome() async {
        let goals = StubGoalService()
        let (model, store) = makeModel(goals: goals)
        #expect(model.skip())
        #expect(model.outcome == .skipped)
        #expect(model.errorMessage == nil)
        #expect(store.load()?.firstPlan == .skipped)
        #expect(await goals.generateGoalIds.isEmpty)
    }
}
