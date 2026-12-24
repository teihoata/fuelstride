#if DEBUG
import Foundation
import FuelstrideKit
import SwiftUI

private func previewConnection(
    _ provider: SourceId,
    status: ConnectionStatus,
    available: Bool
) -> Connection? {
    let json = """
    {"provider":"\(provider.rawValue)","status":"\(status.rawValue)","available":\(available),"connectMethod":"oauth",
    "attribution":null,"policyNote":null}
    """
    return try? JSONDecoder().decode(Connection.self, from: Data(json.utf8))
}

/// Garmin offering a personal key.
func garminKeyPreviewConnection(_ status: ConnectionStatus, lastSyncedAt: String? = nil) -> Connection? {
    let synced = lastSyncedAt.map { ",\"lastSyncedAt\":\"\($0)\"" } ?? ""
    let json = """
    {"provider":"garmin","status":"\(status.rawValue)","available":true,
    "attribution":"Garmin","policyNote":null,"connectMethod":"api_key"\(synced)}
    """
    return try? JSONDecoder().decode(Connection.self, from: Data(json.utf8))
}

/// What a preview service's request fails with: no connection, or a server error.
private func previewFailure<Value>(isOffline: Bool) -> APIResult<Value> {
    isOffline ? .offline : .failure(APIError(code: .internalError, message: "Preview"))
}

struct OnboardingPreviewAuthService: OnboardingAuthService {
    /// What the question "which ways to sign in" answers with.
    enum Options: Sendable {
        case loaded(google: Bool, emailCode: Bool)
        case loading
        case offline
        case error
    }

    var isOffline = false
    var options = Options.loaded(google: true, emailCode: true)

    func signInOptions() async -> APIResult<SignInOptions> {
        switch options {
        case .loaded(let google, let emailCode):
            return .success(SignInOptions(google: google, emailCode: emailCode))
        case .loading:
            try? await Task.sleep(for: .seconds(600))
            return .offline
        case .offline:
            return .offline
        case .error:
            return previewFailure(isOffline: false)
        }
    }

    func beginGoogleSignIn(codeChallenge: String) async -> APIResult<GoogleSignInTicket> {
        isOffline
            ? .offline
            : .success(GoogleSignInTicket(authorizationUrl: "https://accounts.example.test", state: "preview"))
    }

    func finishGoogleSignIn(code: String, codeVerifier: String) async -> APIResult<VerifyOtpResponse> {
        try? await Task.sleep(for: .seconds(600))
        return .offline
    }

    func requestOtp(email: String) async -> APIResult<OkResponse> {
        previewFailure(isOffline: isOffline)
    }

    func verifyOtp(email: String, code: String) async -> APIResult<VerifyOtpResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func hasSession() async -> Bool {
        false
    }

    func clearSession() async {}
}

struct OnboardingPreviewAccountService: OnboardingAccountService {
    var isOffline = false

    func getMe() async -> APIResult<MeResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        previewFailure(isOffline: isOffline)
    }

    func getConsent() async -> APIResult<Consent> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent> {
        previewFailure(isOffline: isOffline)
    }
}

struct OnboardingPreviewGoalService: OnboardingGoalService {
    var isOffline = false

    func currentGoal() async -> APIResult<GoalCurrentResponse> {
        .success(GoalCurrentResponse(goal: nil))
    }

    func listGoals(query: GoalListQuery) async -> APIResult<GoalListResponse> {
        previewFailure(isOffline: isOffline)
    }

    func createGoal(_ body: GoalCreateBody) async -> APIResult<Goal> {
        previewFailure(isOffline: isOffline)
    }

    func updateGoal(id: String, _ body: GoalUpdateBody) async -> APIResult<Goal> {
        previewFailure(isOffline: isOffline)
    }

    func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse> {
        previewFailure(isOffline: isOffline)
    }
}

struct OnboardingPreviewAiKeyService: AiKeyServicing {
    func getAiSettings() async -> APIResult<AiSettingsResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func updateAiSettings(_ body: UpdateAiSettingsBody) async -> APIResult<AiSettingsResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func deleteAiSettings() async -> APIResult<EmptyResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }
}

struct OnboardingPreviewConnectionsService: OnboardingConnectionsService {
    /// What the list of services answers with, so every state of the step can be rendered.
    enum Answer: String, CaseIterable, Sendable {
        case content
        /// Garmin with a personal key: one connected and waiting to be set up again.
        case garminKey
        case loading
        case empty
        case offline
        case error
    }

    var answer = Answer.content

    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse> {
        switch answer {
        case .content:
            break
        case .garminKey:
            let items = [garminKeyPreviewConnection(.needsReauth)].compactMap { $0 }
            return .success(ConnectionListResponse(items: items, nextCursor: nil))
        case .loading:
            try? await Task.sleep(for: .seconds(600))
            return .offline
        case .empty:
            return .success(ConnectionListResponse(items: [], nextCursor: nil))
        case .offline:
            return .offline
        case .error:
            return .failure(APIError(code: .internalError, message: "The service list is unavailable right now."))
        }
        let items = [
            previewConnection(.oura, status: .connected, available: true),
            previewConnection(.strava, status: .disconnected, available: true)
        ].compactMap { $0 }
        return .success(ConnectionListResponse(items: items, nextCursor: nil))
    }

    func startConnection(provider: SourceId) async -> APIResult<ConnectionStartResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func importFile(_ body: ImportFileBody) async -> APIResult<JobAcceptedResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func setConnectionKey(provider: SourceId, _ body: ConnectionKeyBody) async -> APIResult<Connection> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }
}

struct OnboardingPreviewHealthSource: HealthSource {
    func requestAuthorization() async throws -> HealthPermissionStatus {
        .requested
    }
}

struct OnboardingPreviewSyncRunner: OnboardingFirstSyncRunning {
    /// Leaves the step running, or fails it; nil succeeds.
    enum Outcome: Sendable {
        case running
        case error
        case offline
    }

    var outcome: Outcome?

    func run(
        context: FirstSyncContext,
        progress: @escaping @Sendable (FirstSyncProgress) async -> Void
    ) async -> Result<FirstSyncSummary, FirstSyncError> {
        await progress(FirstSyncProgress(
            stage: "account",
            detail: "Checking your Fuelstride account",
            fraction: 0.4
        ))
        switch outcome {
        case .running:
            try? await Task.sleep(for: .seconds(600))
        case .error:
            return .failure(.api(.internalError))
        case .offline:
            return .failure(.offline)
        case nil:
            break
        }
        await progress(FirstSyncProgress(
            stage: "done",
            detail: "Setup check complete",
            fraction: 1
        ))
        return .success(FirstSyncSummary(
            healthPermission: context.healthPermission,
            connectedProviders: context.connectedProviders,
            aiProcessing: context.aiProcessing
        ))
    }
}

@MainActor
enum OnboardingPreviewFactory {
    static func services() -> OnboardingServices {
        OnboardingServices(
            auth: OnboardingPreviewAuthService(),
            account: OnboardingPreviewAccountService(),
            goals: OnboardingPreviewGoalService(),
            connections: OnboardingPreviewConnectionsService(),
            aiKeys: OnboardingPreviewAiKeyService()
        )
    }

    static func signIn(
        isOffline: Bool = false,
        options: OnboardingPreviewAuthService.Options = .loaded(google: true, emailCode: true)
    ) -> SignInViewModel {
        let progress = OnboardingProgress(currentStep: .signIn)
        return SignInViewModel(
            auth: OnboardingPreviewAuthService(isOffline: isOffline, options: options),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func aboutYou(isOffline: Bool = false) -> AboutYouViewModel {
        let progress = OnboardingProgress(currentStep: .aboutYou)
        return AboutYouViewModel(
            account: OnboardingPreviewAccountService(isOffline: isOffline),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func goal(isOffline: Bool = false) -> GoalViewModel {
        let draft = GoalDraft(
            kind: .event,
            title: "Auckland Half Marathon",
            sport: .run,
            usesTargetDate: true,
            targetDate: "2027-04-18",
            daysPerWeek: 4,
            minutesPerDay: "60"
        )
        let progress = OnboardingProgress(currentStep: .goal, goal: draft)
        return GoalViewModel(
            goals: OnboardingPreviewGoalService(isOffline: isOffline),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func connectSources(
        _ answer: OnboardingPreviewConnectionsService.Answer = .content
    ) -> ConnectSourcesViewModel {
        let progress = OnboardingProgress(currentStep: .connectSources, healthPermission: .requested)
        return ConnectSourcesViewModel(
            connections: OnboardingPreviewConnectionsService(answer: answer),
            health: OnboardingPreviewHealthSource(),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func aiConsent(isOffline: Bool = false) -> AIConsentViewModel {
        let progress = OnboardingProgress(
            currentStep: .aiConsent,
            availableProviders: [.oura, .strava],
            connectedProviders: [.oura]
        )
        let model = AIConsentViewModel(
            account: OnboardingPreviewAccountService(isOffline: isOffline),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
        model.prepare()
        return model
    }

    static func aiKey(
        _ state: AiKeyLoadState = .loaded(.none),
        keyDraft: String = "",
        notice: AiKeyNotice? = nil,
        isSaving: Bool = false
    ) -> AiKeySettingsViewModel {
        AiKeySettingsViewModel(
            service: OnboardingPreviewAiKeyService(),
            initialState: state,
            initialKeyDraft: keyDraft,
            initialNotice: notice,
            initialIsSaving: isSaving
        )
    }

    static func firstSync(_ outcome: OnboardingPreviewSyncRunner.Outcome? = nil) -> FirstSyncViewModel {
        let progress = OnboardingProgress(
            currentStep: .firstSync,
            healthPermission: .requested,
            connectedProviders: [.oura],
            aiConsent: AIConsentDraft(selectedSources: [.appleHealth, .oura], decision: .allowed)
        )
        return FirstSyncViewModel(
            runner: OnboardingPreviewSyncRunner(outcome: outcome),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func firstPlan(isOffline: Bool = false) -> FirstPlanViewModel {
        let progress = OnboardingProgress(
            currentStep: .firstPlan,
            goalId: "goal-preview",
            goalTitle: "Auckland Half Marathon"
        )
        let model = FirstPlanViewModel(
            goals: OnboardingPreviewGoalService(isOffline: isOffline),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
        model.prepare()
        return model
    }
}

@MainActor
struct OnboardingPreviewHost<Content: View>: View {
    let mode: PreviewMode
    let content: Content

    init(_ mode: PreviewMode, @ViewBuilder content: () -> Content) {
        self.mode = mode
        self.content = content()
    }

    var body: some View {
        content
            .fuelstrideScheme(mode.scheme)
            .dynamicTypeSize(mode.dynamicTypeSize)
            .environment(\.colorScheme, mode.scheme.isDark ? .dark : .light)
    }
}
#endif
