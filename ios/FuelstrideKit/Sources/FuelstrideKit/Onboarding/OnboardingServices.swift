import Foundation

/// The sign-in endpoints onboarding uses.
public protocol OnboardingAuthService: Sendable {
    func requestOtp(email: String) async -> APIResult<OkResponse>
    func verifyOtp(email: String, code: String) async -> APIResult<VerifyOtpResponse>
    func hasSession() async -> Bool
    func clearSession() async
    /// Which ways to sign in the server has switched on.
    func signInOptions() async -> APIResult<SignInOptions>
    func beginGoogleSignIn(codeChallenge: String) async -> APIResult<GoogleSignInTicket>
    /// Swaps the one-time code for a session, and saves the session as `verifyOtp` does.
    func finishGoogleSignIn(code: String, codeVerifier: String) async -> APIResult<VerifyOtpResponse>
}

/// The account endpoints onboarding uses.
public protocol OnboardingAccountService: Sendable {
    func getMe() async -> APIResult<MeResponse>
    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse>
    func getConsent() async -> APIResult<Consent>
    func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent>
}

/// The AI key endpoints onboarding offers after the AI consent step.
public typealias OnboardingAiKeyService = AiKeyServicing

/// The goal and plan endpoints onboarding uses.
public protocol OnboardingGoalService: Sendable {
    func createGoal(_ body: GoalCreateBody) async -> APIResult<Goal>
    func updateGoal(id: String, _ body: GoalUpdateBody) async -> APIResult<Goal>
    func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse>
}

/// The provider connection and file import endpoints onboarding uses.
public protocol OnboardingConnectionsService: Sendable {
    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse>
    func startConnection(provider: SourceId) async -> APIResult<ConnectionStartResponse>
    func importFile(_ body: ImportFileBody) async -> APIResult<JobAcceptedResponse>
}

extension APIClient: OnboardingAuthService {
    public func hasSession() async -> Bool {
        await loadSession() != nil
    }

    public func signInOptions() async -> APIResult<SignInOptions> {
        switch await getSignInMethods() {
        case .success(let methods):
            .success(SignInOptions(google: methods.google, emailCode: methods.emailCode))
        case .failure(let error):
            .failure(error)
        case .offline:
            .offline
        }
    }

    public func beginGoogleSignIn(codeChallenge: String) async -> APIResult<GoogleSignInTicket> {
        switch await startGoogleSignIn(codeChallenge: codeChallenge) {
        case .success(let start):
            .success(GoogleSignInTicket(authorizationUrl: start.authorizationUrl, state: start.state))
        case .failure(let error):
            .failure(error)
        case .offline:
            .offline
        }
    }

    public func finishGoogleSignIn(code: String, codeVerifier: String) async -> APIResult<VerifyOtpResponse> {
        await completeGoogleSignIn(code: code, codeVerifier: codeVerifier)
    }
}

extension APIClient: OnboardingAccountService {}
extension APIClient: OnboardingGoalService {}
extension APIClient: OnboardingConnectionsService {}

/// The live services for one onboarding session.
public struct OnboardingServices: Sendable {
    public let auth: any OnboardingAuthService
    public let account: any OnboardingAccountService
    public let goals: any OnboardingGoalService
    public let connections: any OnboardingConnectionsService
    public let aiKeys: any OnboardingAiKeyService

    public init(api: APIClient) {
        auth = api
        account = api
        goals = api
        connections = api
        aiKeys = api
    }

    public init(
        auth: any OnboardingAuthService,
        account: any OnboardingAccountService,
        goals: any OnboardingGoalService,
        connections: any OnboardingConnectionsService,
        aiKeys: any OnboardingAiKeyService
    ) {
        self.auth = auth
        self.account = account
        self.goals = goals
        self.connections = connections
        self.aiKeys = aiKeys
    }
}

/// The result of the first sync run.
public enum FirstSyncError: Error, Equatable, Sendable {
    case offline
    case api(APIErrorCode)
    case failed(String)

    /// Maps to the user-facing onboarding error.
    public var onboardingError: OnboardingError {
        switch self {
        case .offline: .offline
        case .api(let code): .api(code)
        case .failed(let message): .custom(message)
        }
    }
}

/// The runner behind the first sync step. The HealthKit sync engine plugs in here when it lands.
public protocol OnboardingFirstSyncRunning: Sendable {
    func run(
        context: FirstSyncContext,
        progress: @escaping @Sendable (FirstSyncProgress) async -> Void
    ) async -> Result<FirstSyncSummary, FirstSyncError>
}

/// The onboarding state the first sync starts from.
public struct FirstSyncContext: Equatable, Sendable {
    public let healthPermission: HealthPermissionStatus
    public let connectedProviders: [SourceId]
    public let aiProcessing: Bool

    public init(
        healthPermission: HealthPermissionStatus,
        connectedProviders: [SourceId],
        aiProcessing: Bool
    ) {
        self.healthPermission = healthPermission
        self.connectedProviders = connectedProviders
        self.aiProcessing = aiProcessing
    }
}

/// One progress update from the first sync.
public struct FirstSyncProgress: Equatable, Sendable {
    public let stage: String
    public let detail: String
    public let fraction: Double

    public init(stage: String, detail: String, fraction: Double) {
        self.stage = stage
        self.detail = detail
        self.fraction = min(max(fraction, 0), 1)
    }
}

/// What the first sync found, shown before moving on.
public struct FirstSyncSummary: Equatable, Sendable {
    public let healthPermission: HealthPermissionStatus
    public let connectedProviders: [SourceId]
    public let aiProcessing: Bool

    public init(
        healthPermission: HealthPermissionStatus,
        connectedProviders: [SourceId],
        aiProcessing: Bool
    ) {
        self.healthPermission = healthPermission
        self.connectedProviders = connectedProviders
        self.aiProcessing = aiProcessing
    }

    /// Plain lines for the summary card.
    public var lines: [String] {
        let providers = connectedProviders.isEmpty
            ? "None"
            : connectedProviders.map(OnboardingLabels.sourceName).joined(separator: ", ")
        return [
            "Apple Health: \(healthPermission.label)",
            "Connected services: \(providers)",
            "AI features: \(aiProcessing ? "On" : "Off")"
        ]
    }
}
