import Foundation

/// The steps of the onboarding flow, in order.
public enum OnboardingStep: String, Codable, CaseIterable, Sendable {
    case welcome
    case signIn
    case aboutYou
    case goal
    case connectSources
    case aiConsent
    case aiKey
    case firstSync
    case firstPlan

    /// The steps shown with a step counter. Welcome is the entry point.
    public static let numberedSteps: [OnboardingStep] = allCases.filter { $0 != .welcome }

    /// The step before this one, or nil at Welcome.
    public var previous: OnboardingStep? {
        guard let index = Self.allCases.firstIndex(of: self), index > 0 else { return nil }
        return Self.allCases[index - 1]
    }

    /// The step after this one, or nil at the last step.
    public var next: OnboardingStep? {
        guard let index = Self.allCases.firstIndex(of: self), index + 1 < Self.allCases.count else {
            return nil
        }
        return Self.allCases[index + 1]
    }

    /// The 1-based position among the numbered steps, or nil for Welcome.
    public var number: Int? {
        guard let index = Self.numberedSteps.firstIndex(of: self) else { return nil }
        return index + 1
    }

    /// The whole-flow progress from 0 through the end of this step, for the header bar.
    public var progress: Double {
        guard let index = Self.allCases.firstIndex(of: self) else { return 0 }
        return Double(index + 1) / Double(Self.allCases.count)
    }
}

/// The optional answers on the About you step, kept as typed so a resumed session shows them.
public struct AboutYouDraft: Codable, Equatable, Sendable {
    public var birthYear: String
    public var sex: Sex?
    public var heightCm: String
    public var weightKg: String

    public init(
        birthYear: String = "",
        sex: Sex? = nil,
        heightCm: String = "",
        weightKg: String = ""
    ) {
        self.birthYear = birthYear
        self.sex = sex
        self.heightCm = heightCm
        self.weightKg = weightKg
    }
}

/// The Goal step's answers before they are sent to the API.
public struct GoalDraft: Codable, Equatable, Sendable {
    public var kind: GoalKind
    public var title: String
    public var sport: Sport?
    public var usesTargetDate: Bool
    public var targetDate: String
    public var daysPerWeek: Int
    public var minutesPerDay: String

    public init(
        kind: GoalKind = .generalFitness,
        title: String = "",
        sport: Sport? = nil,
        usesTargetDate: Bool = false,
        targetDate: String = "",
        daysPerWeek: Int = 3,
        minutesPerDay: String = "45"
    ) {
        self.kind = kind
        self.title = title
        self.sport = sport
        self.usesTargetDate = usesTargetDate
        self.targetDate = targetDate
        self.daysPerWeek = daysPerWeek
        self.minutesPerDay = minutesPerDay
    }
}

/// Whether the person turned AI features on, or chose Not now.
public enum AIConsentDecision: String, Codable, Equatable, Sendable {
    case allowed
    case notNow
}

/// The AI consent step's toggles and decision.
public struct AIConsentDraft: Codable, Equatable, Sendable {
    public var selectedSources: [SourceId]
    public var decision: AIConsentDecision?

    public init(selectedSources: [SourceId] = [], decision: AIConsentDecision? = nil) {
        self.selectedSources = selectedSources
        self.decision = decision
    }
}

/// What the first-plan offer ended with.
public enum FirstPlanOutcome: Codable, Equatable, Sendable {
    case requested(jobId: String)
    case skipped
}

/// All progress saved between launches. It never holds verification codes or session tokens.
public struct OnboardingProgress: Codable, Equatable, Sendable {
    public var currentStep: OnboardingStep
    public var signInEmail: String
    public var signInCodeRequested: Bool
    public var signedInEmail: String?
    public var aboutYou: AboutYouDraft
    public var goal: GoalDraft
    public var goalId: String?
    public var goalTitle: String?
    public var healthPermission: HealthPermissionStatus
    public var availableProviders: [SourceId]
    public var connectedProviders: [SourceId]
    public var importedFileNames: [String]
    public var aiConsent: AIConsentDraft
    public var firstPlan: FirstPlanOutcome?

    public init(
        currentStep: OnboardingStep = .welcome,
        signInEmail: String = "",
        signInCodeRequested: Bool = false,
        signedInEmail: String? = nil,
        aboutYou: AboutYouDraft = AboutYouDraft(),
        goal: GoalDraft = GoalDraft(),
        goalId: String? = nil,
        goalTitle: String? = nil,
        healthPermission: HealthPermissionStatus = .notAsked,
        availableProviders: [SourceId] = [],
        connectedProviders: [SourceId] = [],
        importedFileNames: [String] = [],
        aiConsent: AIConsentDraft = AIConsentDraft(),
        firstPlan: FirstPlanOutcome? = nil
    ) {
        self.currentStep = currentStep
        self.signInEmail = signInEmail
        self.signInCodeRequested = signInCodeRequested
        self.signedInEmail = signedInEmail
        self.aboutYou = aboutYou
        self.goal = goal
        self.goalId = goalId
        self.goalTitle = goalTitle
        self.healthPermission = healthPermission
        self.availableProviders = availableProviders
        self.connectedProviders = connectedProviders
        self.importedFileNames = importedFileNames
        self.aiConsent = aiConsent
        self.firstPlan = firstPlan
    }
}

/// Persists onboarding progress so the flow resumes where it stopped.
@MainActor
public protocol OnboardingProgressStore: AnyObject {
    func load() -> OnboardingProgress?
    func save(_ progress: OnboardingProgress)
    func clear()
}

/// An in-memory progress store for tests and previews.
@MainActor
public final class InMemoryOnboardingProgressStore: OnboardingProgressStore {
    public private(set) var progress: OnboardingProgress?

    public init(progress: OnboardingProgress? = nil) {
        self.progress = progress
    }

    public func load() -> OnboardingProgress? {
        progress
    }

    public func save(_ progress: OnboardingProgress) {
        self.progress = progress
    }

    public func clear() {
        progress = nil
    }
}

/// A UserDefaults-backed progress store for the app.
@MainActor
public final class UserDefaultsOnboardingProgressStore: OnboardingProgressStore {
    private let defaults: UserDefaults
    private let key: String

    public init(defaults: UserDefaults = .standard, key: String = "onboarding.progress") {
        self.defaults = defaults
        self.key = key
    }

    public func load() -> OnboardingProgress? {
        guard let data = defaults.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(OnboardingProgress.self, from: data)
    }

    public func save(_ progress: OnboardingProgress) {
        guard let data = try? JSONEncoder().encode(progress) else { return }
        defaults.set(data, forKey: key)
    }

    public func clear() {
        defaults.removeObject(forKey: key)
    }
}

/// A user-facing failure in the onboarding flow.
public enum OnboardingError: Equatable, Sendable {
    case offline
    case api(APIErrorCode)
    case healthPermissionFailed
    case healthNotAllowedForApp
    case invalidFile(String)
    case custom(String)

    /// A plain, specific explanation. No raw server messages or jargon.
    public var message: String {
        switch self {
        case .offline:
            "You're offline. Connect to the internet and try again."
        case .api(let code):
            Self.message(for: code)
        case .healthPermissionFailed:
            "Couldn't ask Apple Health for permission. Try again."
        case .healthNotAllowedForApp:
            "Apple Health is not available to this copy of the app. You can import an export from the "
                + "Health app instead."
        case .invalidFile(let text), .custom(let text):
            text
        }
    }

    // swiftlint:disable cyclomatic_complexity
    private static func message(for code: APIErrorCode) -> String {
        switch code {
        case .unauthorized:
            "Your session has expired. Go back and sign in again."
        case .forbidden:
            "You don't have access to that."
        case .validationError:
            "Check what you entered and try again."
        case .notFound:
            "We couldn't find that. Try again."
        case .conflict:
            "Something changed. Refresh and try again."
        case .rateLimited:
            "Too many tries. Wait a minute, then try again."
        case .featureUnavailable:
            "This isn't available right now. Try again later."
        case .payloadTooLarge:
            "That file is too large. Try a smaller file."
        case .unsupportedMediaType:
            "That file type isn't supported. Use FIT, GPX or TCX."
        case .consentRequired:
            "Turn on AI features for this source first."
        case .upstreamError, .internalError:
            "Something went wrong on our side. Try again."
        }
    }
    // swiftlint:enable cyclomatic_complexity
}

/// Display names and policy notes for the sources shown in onboarding.
public enum OnboardingLabels {
    // swiftlint:disable cyclomatic_complexity
    /// The plain name of a data source.
    public static func sourceName(_ source: SourceId) -> String {
        switch source {
        case .appleHealth: "Apple Health"
        case .healthConnect: "Health Connect"
        case .strava: "Strava"
        case .garmin: "Garmin"
        case .oura: "Oura"
        case .whoop: "WHOOP"
        case .polar: "Polar"
        case .withings: "Withings"
        case .googleHealth: "Google Health"
        case .fileImport: "File import"
        case .manual: "Manual entry"
        }
    }
    // swiftlint:enable cyclomatic_complexity

    /// The goal kinds as plain words.
    public static func goalKind(_ kind: GoalKind) -> String {
        switch kind {
        case .event: "Event"
        case .weight: "Weight"
        case .performance: "Performance"
        case .generalFitness: "General fitness"
        case .strength: "Strength"
        }
    }

    // swiftlint:disable cyclomatic_complexity
    /// The sports as plain words for the Goal picker.
    public static func sport(_ sport: Sport) -> String {
        switch sport {
        case .run: "Run"
        case .trailRun: "Trail run"
        case .ride: "Ride"
        case .virtualRide: "Virtual ride"
        case .swim: "Swim"
        case .openWaterSwim: "Open water swim"
        case .walk: "Walk"
        case .hike: "Hike"
        case .row: "Row"
        case .strength: "Strength"
        case .yoga: "Yoga"
        case .pilates: "Pilates"
        case .hiit: "HIIT"
        case .ski: "Ski"
        case .paddle: "Paddle"
        case .teamSport: "Team sport"
        case .other: "Other"
        }
    }
    // swiftlint:enable cyclomatic_complexity

    /// The sex answers as plain words.
    public static func sex(_ sex: Sex) -> String {
        switch sex {
        case .female: "Female"
        case .male: "Male"
        case .unspecified: "Prefer not to say"
        }
    }
}

/// Cloud sources offered on the Connect sources step, in display order.
public enum CloudProviderCatalog {
    public static let providers: [SourceId] = [
        .oura, .whoop, .polar, .withings, .garmin, .strava, .googleHealth
    ]

    /// Whether a source is a cloud provider rather than a phone health store or import.
    public static func isCloud(_ source: SourceId) -> Bool {
        providers.contains(source)
    }

    /// A short policy note shown next to a provider.
    public static func policyNote(_ source: SourceId) -> String {
        switch source {
        case .strava:
            "Shown to you only, never used by AI, kept 7 days."
        case .garmin:
            "Available where Garmin's partner programme allows it. Not sent to AI unless you allow it."
        case .googleHealth:
            "Not sent to AI unless you allow it in the next step."
        default:
            "Not sent to AI unless you allow it in the next step."
        }
    }
}

/// Saves a draft merge into the latest stored progress.
@MainActor
func persistOnboardingProgress(
    store: any OnboardingProgressStore,
    fallback: OnboardingProgress,
    mutate: (inout OnboardingProgress) -> Void
) -> OnboardingProgress {
    var progress = store.load() ?? fallback
    mutate(&progress)
    store.save(progress)
    return progress
}
