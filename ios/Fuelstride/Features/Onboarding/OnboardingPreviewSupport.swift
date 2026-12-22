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
    {"provider":"\(provider.rawValue)","status":"\(status.rawValue)","available":\(available),
    "attribution":null,"policyNote":null}
    """
    return try? JSONDecoder().decode(Connection.self, from: Data(json.utf8))
}

struct OnboardingPreviewAuthService: OnboardingAuthService {
    func requestOtp(email: String) async -> APIResult<OkResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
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
    func getMe() async -> APIResult<MeResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func getConsent() async -> APIResult<Consent> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }
}

struct OnboardingPreviewGoalService: OnboardingGoalService {
    func createGoal(_ body: GoalCreateBody) async -> APIResult<Goal> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func updateGoal(id: String, _ body: GoalUpdateBody) async -> APIResult<Goal> {
        .failure(APIError(code: .internalError, message: "Preview"))
    }

    func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse> {
        .failure(APIError(code: .internalError, message: "Preview"))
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
    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse> {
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
}

struct OnboardingPreviewHealthSource: HealthSource {
    func requestAuthorization() async throws -> HealthPermissionStatus {
        .requested
    }
}

struct OnboardingPreviewSyncRunner: OnboardingFirstSyncRunning {
    func run(
        context: FirstSyncContext,
        progress: @escaping @Sendable (FirstSyncProgress) async -> Void
    ) async -> Result<FirstSyncSummary, FirstSyncError> {
        await progress(FirstSyncProgress(
            stage: "account",
            detail: "Checking your Fuelstride account",
            fraction: 0.4
        ))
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

    static func signIn() -> SignInViewModel {
        let progress = OnboardingProgress(currentStep: .signIn)
        return SignInViewModel(
            auth: OnboardingPreviewAuthService(),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func aboutYou() -> AboutYouViewModel {
        let progress = OnboardingProgress(currentStep: .aboutYou)
        return AboutYouViewModel(
            account: OnboardingPreviewAccountService(),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func goal() -> GoalViewModel {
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
            goals: OnboardingPreviewGoalService(),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func connectSources() -> ConnectSourcesViewModel {
        let progress = OnboardingProgress(currentStep: .connectSources, healthPermission: .requested)
        return ConnectSourcesViewModel(
            connections: OnboardingPreviewConnectionsService(),
            health: OnboardingPreviewHealthSource(),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func aiConsent() -> AIConsentViewModel {
        let progress = OnboardingProgress(
            currentStep: .aiConsent,
            availableProviders: [.oura, .strava],
            connectedProviders: [.oura]
        )
        let model = AIConsentViewModel(
            account: OnboardingPreviewAccountService(),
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

    static func firstSync() -> FirstSyncViewModel {
        let progress = OnboardingProgress(
            currentStep: .firstSync,
            healthPermission: .requested,
            connectedProviders: [.oura],
            aiConsent: AIConsentDraft(selectedSources: [.appleHealth, .oura], decision: .allowed)
        )
        return FirstSyncViewModel(
            runner: OnboardingPreviewSyncRunner(),
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
    }

    static func firstPlan() -> FirstPlanViewModel {
        let progress = OnboardingProgress(
            currentStep: .firstPlan,
            goalId: "goal-preview",
            goalTitle: "Auckland Half Marathon"
        )
        let model = FirstPlanViewModel(
            goals: OnboardingPreviewGoalService(),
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
