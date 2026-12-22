import Testing
@testable import FuelstrideKit

@Suite struct OnboardingPageCopyTests {
    @Test func everyStepAsksOneThingWithAShortHeadline() {
        for step in OnboardingStep.allCases {
            let page = OnboardingPageCopy.page(for: step)
            #expect(!page.eyebrow.isEmpty)
            #expect(!page.question.isEmpty && page.question.count <= 30)
        }
    }

    @Test func pagesLeanTowardTheirStepsEnergy() {
        let tones = Dictionary(uniqueKeysWithValues: OnboardingStep.allCases.map {
            ($0, OnboardingPageCopy.page(for: $0).tone)
        })
        #expect(tones[.goal] == .stride)
        #expect(tones[.firstPlan] == .stride)
        #expect(tones[.aboutYou] == .dusk)
        #expect(tones[.aiConsent] == .dusk)
        #expect(tones[.aiKey] == .dusk)
        #expect(tones[.connectSources] == .fuel)
        #expect(tones[.firstSync] == .fuel)
        #expect(tones[.welcome] == .dawn)
    }

    @Test func signInAsksForTheCodeOnceSent() {
        #expect(OnboardingPageCopy.page(for: .signIn).question == "What's your email?")
        #expect(OnboardingPageCopy.page(for: .signIn, awaitingCode: true).question == "What's the code?")
    }
}
