import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct GoalViewModelTests {
    private func goalResponse() throws -> Goal {
        try onboardingFixture("create-goal.response.json", as: Goal.self)
    }

    private func makeModel(
        goals: StubGoalService,
        progress: OnboardingProgress = OnboardingProgress(currentStep: .goal),
        store: InMemoryOnboardingProgressStore? = nil
    ) -> (GoalViewModel, InMemoryOnboardingProgressStore) {
        let progressStore = store ?? InMemoryOnboardingProgressStore(progress: progress)
        let model = GoalViewModel(
            goals: goals,
            store: progressStore,
            initialProgress: progress
        ) { testNow() }
        return (model, progressStore)
    }

    @Test func anExistingGoalIsShownAndLeftAloneWhenUnchanged() async throws {
        let goal = try goalResponse()
        let goals = StubGoalService()
        await goals.setList(.success(GoalListResponse(items: [goal], nextCursor: nil)))
        let (model, store) = makeModel(goals: goals)
        await model.loadSaved()
        #expect(model.title == goal.title)
        #expect(model.daysPerWeek == goal.availability.daysPerWeek)
        #expect(await model.submit())
        #expect(await goals.createBodies.isEmpty)
        #expect(await goals.updateCalls.isEmpty)
        #expect(store.load()?.goalId == goal.id)
        #expect(store.load()?.currentStep == .connectSources)
    }

    @Test func aChangedExistingGoalIsUpdatedNotDuplicated() async throws {
        let goal = try goalResponse()
        let goals = StubGoalService(updateResult: .success(goal))
        await goals.setList(.success(GoalListResponse(items: [goal], nextCursor: nil)))
        let (model, _) = makeModel(goals: goals)
        await model.loadSaved()
        model.title = "Rotorua Marathon"
        #expect(await model.submit())
        #expect(await goals.createBodies.isEmpty)
        let update = try #require(await goals.updateCalls.first)
        #expect(update.id == goal.id)
        #expect(update.body.constraints == nil)
    }

    @Test func validationRequiresATitleMinutesAndAFutureDate() throws {
        let (model, _) = makeModel(goals: StubGoalService())
        #expect(!model.validate())
        #expect(model.titleError == "Enter a title for your goal, like 'Auckland Half Marathon'.")
        model.title = "   "
        #expect(!model.validate())
        model.title = "Auckland Half Marathon"
        #expect(model.validate())
        #expect(model.titleError == nil)

        model.minutesPerDay = ""
        #expect(!model.validate())
        #expect(model.minutesError == "Enter minutes per day as a whole number, like 45.")
        model.minutesPerDay = "45.5"
        #expect(!model.validate())
        #expect(model.minutesError == "Enter minutes per day as a whole number, like 45.")
        model.minutesPerDay = "0"
        #expect(!model.validate())
        #expect(model.minutesError == "Enter between 1 and 1440 minutes per day.")
        model.minutesPerDay = "1441"
        #expect(!model.validate())
        #expect(model.minutesError == "Enter between 1 and 1440 minutes per day.")
        model.minutesPerDay = "45"
        #expect(model.validate())
        #expect(model.minutesError == nil)

        model.daysPerWeek = 0
        #expect(!model.validate())
        #expect(model.daysError == "Choose between 1 and 7 days per week.")
        model.daysPerWeek = 8
        #expect(!model.validate())
        #expect(model.daysError == "Choose between 1 and 7 days per week.")
        model.daysPerWeek = 4
        #expect(model.validate())
        #expect(model.daysError == nil)

        model.usesTargetDate = true
        let pastDate = try #require(OnboardingDates.date(fromLocalDate: "2026-12-20"))
        model.targetDate = pastDate
        #expect(!model.validate())
        #expect(model.targetDateError == "Choose a target date today or later.")
        let today = try #require(OnboardingDates.date(fromLocalDate: "2026-12-21"))
        model.targetDate = today
        #expect(model.validate())
        #expect(model.targetDateError == nil)
    }

    @Test func weekdaysAndAvailabilitySpreadDaysAcrossTheWeek() {
        #expect(GoalViewModel.trainingWeekdays(daysPerWeek: 1) == [0])
        #expect(GoalViewModel.trainingWeekdays(daysPerWeek: 2) == [0, 3])
        #expect(GoalViewModel.trainingWeekdays(daysPerWeek: 3) == [0, 2, 4])
        #expect(GoalViewModel.trainingWeekdays(daysPerWeek: 4) == [0, 1, 3, 5])
        #expect(GoalViewModel.trainingWeekdays(daysPerWeek: 5) == [0, 1, 2, 4, 5])
        #expect(GoalViewModel.trainingWeekdays(daysPerWeek: 6) == [0, 1, 2, 3, 4, 5])
        #expect(GoalViewModel.trainingWeekdays(daysPerWeek: 7) == [0, 1, 2, 3, 4, 5, 6])
        #expect(GoalViewModel.trainingWeekdays(daysPerWeek: 0).isEmpty)
        let availability = GoalViewModel.availability(daysPerWeek: 4, minutesPerDay: 60)
        #expect(availability.daysPerWeek == 4)
        #expect(availability.minutesPerDay == [60, 60, 0, 60, 0, 60, 0])
    }

    @Test func creatingAGoalSendsTheContractPayloadAndAdvances() async throws {
        let goal = try goalResponse()
        let goals = StubGoalService(createResult: .success(goal))
        let (model, store) = makeModel(goals: goals)
        model.kind = .event
        model.title = "  Auckland Half Marathon "
        model.sport = .run
        model.usesTargetDate = true
        let target = try #require(OnboardingDates.date(fromLocalDate: "2027-04-18"))
        model.targetDate = target
        model.daysPerWeek = 4
        model.minutesPerDay = "60"
        let advanced = await model.submit()

        #expect(advanced)
        let bodies = await goals.createBodies
        let body = try #require(bodies.first)
        #expect(body.kind == .event)
        #expect(body.title == "Auckland Half Marathon")
        #expect(body.sport == .run)
        #expect(body.targetDate == "2027-04-18")
        #expect(body.availability.daysPerWeek == 4)
        #expect(body.availability.minutesPerDay == [60, 60, 0, 60, 0, 60, 0])
        #expect(body.constraints.isEmpty)
        let saved = try #require(store.load())
        #expect(saved.goalId == goal.id)
        #expect(saved.goalTitle == goal.title)
        #expect(saved.goal.title == "Auckland Half Marathon")
        #expect(saved.currentStep == .connectSources)
    }

    @Test func submittingAnExistingGoalUpdatesItInsteadOfCreatingAnother() async throws {
        let goal = try goalResponse()
        let goals = StubGoalService(
            createResult: .success(goal),
            updateResult: .success(goal)
        )
        let existing = OnboardingProgress(currentStep: .goal, goalId: "existing-goal")
        let (model, _) = makeModel(goals: goals, progress: existing)
        model.title = "Updated goal"
        let advanced = await model.submit()
        #expect(advanced)
        #expect(await goals.createBodies.isEmpty)
        let updates = await goals.updateCalls
        #expect(updates.first?.id == "existing-goal")
        #expect(updates.first?.body.title == "Updated goal")
    }

    @Test func missingExistingGoalFallsBackToCreate() async throws {
        let goal = try goalResponse()
        let goals = StubGoalService(
            createResult: .success(goal),
            updateResult: .failure(stubAPIError(.notFound))
        )
        let existing = OnboardingProgress(currentStep: .goal, goalId: "deleted-goal")
        let (model, _) = makeModel(goals: goals, progress: existing)
        model.title = "Fallback goal"
        let advanced = await model.submit()
        #expect(advanced)
        #expect(await goals.updateCalls.count == 1)
        #expect(await goals.createBodies.count == 1)
    }

    @Test func failuresAndOfflineKeepTheStepAndCanBeRetried() async throws {
        let goals = StubGoalService(createResult: .failure(stubAPIError(.validationError)))
        let (model, store) = makeModel(goals: goals)
        model.title = "Spring 10k"
        let first = await model.submit()
        #expect(!first)
        #expect(model.error == .api(.validationError))
        #expect(model.errorMessage == "Check what you entered and try again.")
        #expect(store.load()?.currentStep == .goal)

        await goals.set(createResult: .offline)
        let second = await model.submit()
        #expect(!second)
        #expect(model.error == .offline)
        #expect(store.load()?.currentStep == .goal)

        let goal = try goalResponse()
        await goals.set(createResult: .success(goal))
        let third = await model.submit()
        #expect(third)
        #expect(model.errorMessage == nil)
        #expect(store.load()?.currentStep == .connectSources)
    }

    @Test func submittingShowsLoadingAndPersistsTheDraft() async throws {
        let goal = try goalResponse()
        let goals = StubGoalService(createResult: .success(goal), delayNanoseconds: 80_000_000)
        let (model, store) = makeModel(goals: goals)
        model.title = "Saved draft"
        model.minutesPerDay = "30"
        #expect(store.load()?.goal.title == "Saved draft")
        #expect(store.load()?.goal.minutesPerDay == "30")
        let task = Task { await model.submit() }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isLoading)
        _ = await task.value
        #expect(!model.isLoading)
    }
}
