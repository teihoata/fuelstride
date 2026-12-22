import Foundation

/// The energy an onboarding page's field leans toward. The app maps it to a design energy.
public enum OnboardingTone: String, CaseIterable, Sendable {
    case dawn
    case stride
    case dusk
    case fuel
}

/// The eyebrow, question and tone of each onboarding page (design language §9.6).
public struct OnboardingPageCopy: Equatable, Sendable {
    public let eyebrow: String
    public let question: String
    public let tone: OnboardingTone

    public init(eyebrow: String, question: String, tone: OnboardingTone) {
        self.eyebrow = eyebrow
        self.question = question
        self.tone = tone
    }

    /// The page for a step. Sign in asks for the code once one has been sent.
    public static func page(for step: OnboardingStep, awaitingCode: Bool = false) -> OnboardingPageCopy {
        switch step {
        case .welcome:
            OnboardingPageCopy(eyebrow: "Welcome to Fuelstride", question: "Train. Eat. Shop.", tone: .dawn)
        case .signIn:
            OnboardingPageCopy(
                eyebrow: "Sign in",
                question: awaitingCode ? "What's the code?" : "What's your email?",
                tone: .dawn
            )
        case .aboutYou:
            OnboardingPageCopy(eyebrow: "About you", question: "Who's training?", tone: .dusk)
        case .goal:
            OnboardingPageCopy(eyebrow: "Your goal", question: "What are you training for?", tone: .stride)
        case .connectSources:
            OnboardingPageCopy(eyebrow: "Connect your data", question: "Where is your data?", tone: .fuel)
        case .aiConsent:
            OnboardingPageCopy(eyebrow: "AI features", question: "Use AI with your data?", tone: .dusk)
        case .aiKey:
            OnboardingPageCopy(eyebrow: "Your AI key", question: "Bring your own AI?", tone: .dusk)
        case .firstSync:
            OnboardingPageCopy(eyebrow: "First sync", question: "Almost there.", tone: .fuel)
        case .firstPlan:
            OnboardingPageCopy(eyebrow: "Your first plan", question: "Want your first plan?", tone: .stride)
        }
    }
}
