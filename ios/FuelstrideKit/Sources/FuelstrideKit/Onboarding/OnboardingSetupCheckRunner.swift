import Foundation

/// The first sync runner wired today: it checks the account, connections and AI settings with
/// real API calls. The HealthKit sync engine replaces it behind `OnboardingFirstSyncRunning`.
public struct OnboardingSetupCheckRunner: OnboardingFirstSyncRunning {
    private let account: any OnboardingAccountService
    private let connections: any OnboardingConnectionsService

    public init(
        account: any OnboardingAccountService,
        connections: any OnboardingConnectionsService
    ) {
        self.account = account
        self.connections = connections
    }

    public func run(
        context: FirstSyncContext,
        progress: @escaping @Sendable (FirstSyncProgress) async -> Void
    ) async -> Result<FirstSyncSummary, FirstSyncError> {
        await progress(FirstSyncProgress(
            stage: "account",
            detail: "Checking your Fuelstride account",
            fraction: 0.15
        ))
        if let failure = await checkAccount() {
            return .failure(failure)
        }

        await progress(FirstSyncProgress(
            stage: "connections",
            detail: "Checking connected services",
            fraction: 0.4
        ))
        let connected: [SourceId]
        switch await checkConnections() {
        case .success(let providers):
            connected = providers
        case .failure(let failure):
            return .failure(failure)
        }

        await progress(FirstSyncProgress(
            stage: "consent",
            detail: "Checking AI settings",
            fraction: 0.65
        ))
        let aiProcessing: Bool
        switch await checkConsent() {
        case .success(let enabled):
            aiProcessing = enabled
        case .failure(let failure):
            return .failure(failure)
        }

        await progress(FirstSyncProgress(
            stage: "finishing",
            detail: "Getting everything ready",
            fraction: 0.9
        ))
        await progress(FirstSyncProgress(
            stage: "done",
            detail: "Setup check complete",
            fraction: 1
        ))
        return .success(FirstSyncSummary(
            healthPermission: context.healthPermission,
            connectedProviders: connected,
            aiProcessing: aiProcessing
        ))
    }

    private func checkAccount() async -> FirstSyncError? {
        switch await account.getMe() {
        case .success:
            return nil
        case .failure(let apiError):
            return .api(apiError.code)
        case .offline:
            return .offline
        }
    }

    private func checkConnections() async -> Result<[SourceId], FirstSyncError> {
        switch await connections.listConnections(query: PaginationQuery()) {
        case .success(let page):
            let connected = page.items
                .filter {
                    $0.available
                        && CloudProviderCatalog.isCloud($0.provider)
                        && $0.status == .connected
                }
                .map(\.provider)
            return .success(connected)
        case .failure(let apiError):
            return .failure(.api(apiError.code))
        case .offline:
            return .failure(.offline)
        }
    }

    private func checkConsent() async -> Result<Bool, FirstSyncError> {
        switch await account.getConsent() {
        case .success(let consent):
            return .success(consent.aiProcessing)
        case .failure(let apiError):
            return .failure(.api(apiError.code))
        case .offline:
            return .failure(.offline)
        }
    }
}
