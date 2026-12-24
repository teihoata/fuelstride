import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct OnDeviceCoachContextTests {
    @Test func packsReadinessTrainingFuelMealsAndShoppingList() throws {
        let data = try makeCoachLocalData(consent: try makeCoachConsent())
        let context = OnDeviceCoachDataComposer.context(from: data)
        #expect(context.contains("Today is 22/12/2026."))
        #expect(context.contains("Readiness: 78/100 (HRV +15, resting HR +10, sleep +8, load -5)"))
        #expect(context.contains("sleep 8h"))
        #expect(context.contains("This week's training"))
        #expect(context.contains("1 completed"))
        #expect(context.contains("Threshold intervals"))
        #expect(context.contains("12300 kJ"))
        #expect(context.contains("Overnight oats with berries"))
        #expect(context.contains("Rolled oats (500 g)"))
        #expect(context.contains("Bananas"))
        #expect(context.contains("$4.50"))
    }

    @Test func stravaWorkoutsNeverReachTheModel() throws {
        let consent = try makeCoachConsent(sources: [.appleHealth, .strava])
        let data = try makeCoachLocalData(consent: consent, includeStrava: true)
        let context = OnDeviceCoachDataComposer.context(from: data)
        #expect(!context.contains("Strava"))
        #expect(!context.contains("strava"))
        #expect(context.contains("1 completed"))
        #expect(!context.contains("Readiness: 78/100"),
                "The aggregate daily summary is left out while Strava is connected")
    }

    @Test func sourcesOutsideConsentAreLeftOut() throws {
        let consent = try makeCoachConsent(sources: [.manual])
        let data = try makeCoachLocalData(consent: consent)
        let context = OnDeviceCoachDataComposer.context(from: data)
        #expect(!context.contains("1 completed"))
        #expect(context.contains("no completed workouts"))
        #expect(!context.contains("Readiness: 78/100"))
    }

    @Test func withoutAPlanItSaysNoPlanAndNeverRest() throws {
        var data = try makeCoachLocalData(consent: try makeCoachConsent())
        data.activePlan = nil
        data.nutritionTargets = [try decodeFixture(NutritionTargets.self, """
        {"date": "2026-12-22", "dayType": "rest", "energyKJ": 8000, "proteinG": 90,
         "carbsG": 200, "fatG": 60, "fibreG": 25, "fluidMl": 2100}
        """)]
        let context = OnDeviceCoachDataComposer.context(from: data)
        #expect(context.contains("Today's fuel targets (No plan, base targets with no training added): 8000 kJ"))
        #expect(context.contains("Planned sessions this week: No plan."))
        #expect(!context.contains("rest day"))
    }

    @Test func targetsThatMayUseAWithheldWeightKeepTheirNumbersBack() throws {
        for sources in [[SourceId.manual], [.appleHealth]] {
            var data = try makeCoachLocalData(consent: try makeCoachConsent(sources: sources))
            data.connectedSources = [.withings]
            let context = OnDeviceCoachDataComposer.context(from: data)
            #expect(!context.contains("12300 kJ"))
            #expect(context.contains("amounts not shared"))
        }
    }

    @Test func aWeightSourceSeenOnlyInWorkoutsKeepsTheNumbersBack() throws {
        var data = try makeCoachLocalData(consent: try makeCoachConsent(sources: [.appleHealth]))
        data.workouts = [
            try makeCoachWorkout(
                id: "w-android",
                source: .healthConnect,
                start: "2026-12-21T18:00:00Z",
                end: "2026-12-21T18:30:00Z"
            )
        ]
        data.connectedSources = []
        #expect(OnDeviceCoachDataComposer.context(from: data).contains("amounts not shared"))
    }

    @Test func aSourceThatSendsNoWeightLeavesTheNumbersIn() throws {
        var data = try makeCoachLocalData(consent: try makeCoachConsent(sources: [.appleHealth]))
        data.workouts = []
        data.connectedSources = [.oura]
        #expect(OnDeviceCoachDataComposer.context(from: data).contains("12300 kJ"))
    }

    @Test func missingDataIsSaidPlainly() throws {
        let data = CoachLocalData(
            consent: try makeCoachConsent(),
            now: Date(timeIntervalSince1970: 1_797_897_600)
        )
        let context = OnDeviceCoachDataComposer.context(from: data)
        #expect(context.contains("readiness: no data available"))
        #expect(context.contains("no completed workouts"))
        #expect(context.contains("no data on this phone"))
        #expect(context.contains("no meal plan"))
        #expect(context.contains("no list on this phone"))
    }
}

@Suite struct OnDeviceCoachCannotDoTests {
    @Test(arguments: [
        "Rewrite my training plan for next week",
        "Can you change my plan?",
        "Move my long run to Sunday",
        "Add a workout on Thursday"
    ])
    func planChangesNeedAConnectedAI(input: String) {
        let reply = OnDeviceCoachCannotDo.reply(for: input)
        #expect(reply == "Changing your training plan needs a connected AI.")
        #expect(reply?.filter { $0 == "." }.count == 1)
    }

    @Test(arguments: [
        "Generate meals for the week",
        "Make me a meal plan",
        "Swap my dinner for something else"
    ])
    func mealGenerationNeedsAConnectedAI(input: String) {
        #expect(OnDeviceCoachCannotDo.reply(for: input)
            == "Generating or changing meals needs a connected AI.")
    }

    @Test func receiptsNeedAConnectedAI() {
        #expect(OnDeviceCoachCannotDo.reply(for: "Scan this receipt")
            == "Reading a receipt needs a connected AI.")
        #expect(OnDeviceCoachCannotDo.reply(for: "Read my receipt photo")
            == "Reading a receipt needs a connected AI.")
    }

    @Test func shoppingListChangesNeedAConnectedAI() {
        #expect(OnDeviceCoachCannotDo.reply(for: "Add milk to my shopping list")
            == "Changing your shopping list needs a connected AI.")
    }

    @Test(arguments: [
        "How was my week?",
        "What should I eat today?",
        "What's on my shopping list?",
        "How is my readiness today?",
        "What moved my readiness?",
        "What changed in my training this week?",
        "How has my readiness changed?"
    ])
    func readableQuestionsAreAnsweredByTheModel(input: String) {
        #expect(OnDeviceCoachCannotDo.reply(for: input) == nil)
    }
}

@Suite struct OnDeviceCoachPromptTests {
    @Test func instructionsAreStableAndContainNoPersonalData() {
        let instructions = OnDeviceCoachPrompt.instructions
        #expect(instructions.contains("connected AI"))
        #expect(instructions.contains("medical advice"))
        #expect(instructions.contains("metric units"))
        #expect(!instructions.contains("Alex"))
        #expect(!instructions.contains("22/12/2026"))
        #expect(!instructions.contains("oats"))
    }

    @Test func reusesTheSessionWhenTheMeasuredConversationFits() async throws {
        let runtime = FakeCoachRuntime(contextSize: 4000)
        let builder = OnDeviceCoachPromptBuilder()
        let history = [
            OnDeviceCoachMessage(id: "1", role: .user, text: "How was my week?"),
            OnDeviceCoachMessage(id: "2", role: .assistant, text: "You ran three times.")
        ]
        let plan = try await builder.plan(
            input: OnDeviceCoachPromptInput(
                question: "What should I eat today?",
                dataContext: "Today is 22/12/2026.",
                history: history,
                hasActiveSession: true,
                sessionTranscript: ["Earlier question", "Earlier answer"],
                forceSummarize: false
            ),
            runtime: runtime
        )
        #expect(plan.usesExistingSession)
        #expect(plan.restartNotice == nil)
        #expect(!plan.summarizedEarlierHistory)
        #expect(plan.prompt.contains("What should I eat today?"))
        #expect(runtime.tokenCountCalls > 0)
    }

    @Test func aFreshSessionWithShortHistoryKeepsItWithoutARestartNotice() async throws {
        let runtime = FakeCoachRuntime(contextSize: 4000)
        let history = [
            OnDeviceCoachMessage(id: "1", role: .user, text: "How was my week?"),
            OnDeviceCoachMessage(id: "2", role: .assistant, text: "You ran three times.")
        ]
        let plan = try await OnDeviceCoachPromptBuilder().plan(
            input: OnDeviceCoachPromptInput(
                question: "What should I eat today?",
                dataContext: "Today is 22/12/2026.",
                history: history,
                hasActiveSession: false,
                sessionTranscript: []
            ),
            runtime: runtime
        )
        #expect(!plan.usesExistingSession)
        #expect(plan.restartNotice == nil)
        #expect(!plan.summarizedEarlierHistory)
        #expect(plan.prompt.contains("Person: How was my week?"))
        #expect(plan.prompt.contains("Coach: You ran three times."))
    }

    @Test func trimsHistoryAtTheMeasuredContextSizeWithASummaryAndNotice() async throws {
        let runtime = FakeCoachRuntime(contextSize: 320)
        var history: [OnDeviceCoachMessage] = []
        for index in 0..<14 {
            history.append(OnDeviceCoachMessage(
                id: "u\(index)",
                role: .user,
                text: "Question \(index) about my training week"
            ))
            history.append(OnDeviceCoachMessage(
                id: "a\(index)",
                role: .assistant,
                text: "Answer \(index) with some detail about training and food."
            ))
        }
        let builder = OnDeviceCoachPromptBuilder(responseReserveTokens: 20, summaryTokenLimit: 30)
        let plan = try await builder.plan(
            input: OnDeviceCoachPromptInput(
                question: "How is my readiness today?",
                dataContext: "Today is 22/12/2026.",
                history: history,
                hasActiveSession: false,
                sessionTranscript: [],
                forceSummarize: false
            ),
            runtime: runtime
        )
        #expect(!plan.usesExistingSession)
        #expect(plan.restartNotice == OnDeviceCoachCopy.restartNotice)
        #expect(plan.summarizedEarlierHistory)
        #expect(plan.prompt.contains("Earlier conversation summary:"))
        #expect(plan.prompt.contains("Recent conversation:"))
        #expect(plan.prompt.contains("How is my readiness today?"))
        #expect(runtime.tokenCountCalls > 0)
        let promptTokens = await runtime.tokenCount(for: plan.prompt)
        #expect(promptTokens <= runtime.contextSize - 20)
    }

    @Test func anOversizedActiveSessionStartsFreshWithASummary() async throws {
        let runtime = FakeCoachRuntime(contextSize: 300)
        let history = [
            OnDeviceCoachMessage(id: "1", role: .user, text: "How was my week?"),
            OnDeviceCoachMessage(id: "2", role: .assistant, text: "You had a steady build.")
        ]
        let builder = OnDeviceCoachPromptBuilder(responseReserveTokens: 20, summaryTokenLimit: 20)
        let plan = try await builder.plan(
            input: OnDeviceCoachPromptInput(
                question: "What should I eat today?",
                dataContext: "Today is 22/12/2026.",
                history: history,
                hasActiveSession: true,
                sessionTranscript: Array(repeating: "a long previous prompt and answer", count: 40),
                forceSummarize: false
            ),
            runtime: runtime
        )
        #expect(!plan.usesExistingSession)
        #expect(plan.restartNotice != nil)
        #expect(plan.prompt.contains("Earlier conversation summary:"))
    }

    @Test func tooLongAQuestionFailsInsteadOfBeingCut() async {
        let runtime = FakeCoachRuntime(contextSize: 120)
        let builder = OnDeviceCoachPromptBuilder(responseReserveTokens: 20)
        let longQuestion = Array(repeating: "word", count: 200).joined(separator: " ")
        do {
            _ = try await builder.plan(
                input: OnDeviceCoachPromptInput(
                    question: longQuestion,
                    dataContext: "Today is 22/12/2026.",
                    history: [],
                    hasActiveSession: false,
                    sessionTranscript: [],
                    forceSummarize: false
                ),
                runtime: runtime
            )
            Issue.record("Expected a messageTooLong error")
        } catch let error as OnDeviceCoachError {
            #expect(error == .messageTooLong)
        } catch {
            Issue.record("Unexpected error \(error)")
        }
    }
}
