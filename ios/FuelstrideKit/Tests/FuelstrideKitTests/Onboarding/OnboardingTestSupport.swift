import Foundation
import Testing
@testable import FuelstrideKit

func onboardingFixture<T: Decodable>(_ file: String, as type: T.Type) throws -> T {
    let data = try FixtureLoader.data(named: file)
    return try StrictJSONDecoder().decode(type, from: data)
}

func makeConnection(
    provider: SourceId,
    status: ConnectionStatus = .disconnected,
    available: Bool = true
) throws -> Connection {
    let json = """
    {"provider":"\(provider.rawValue)","status":"\(status.rawValue)","available":\(available),"connectMethod":"oauth",
    "attribution":null,"policyNote":null}
    """
    return try StrictJSONDecoder().decode(Connection.self, from: Data(json.utf8))
}

func stubAPIError(_ code: APIErrorCode = .internalError) -> APIError {
    APIError(code: code, message: "Stub error")
}

func testNow() -> Date {
    // 21/12/2026 12:00 Pacific/Auckland.
    Date(timeIntervalSince1970: 1_797_807_600)
}

actor StubAiKeyServiceForOnboarding: AiKeyServicing {
    var getResult: APIResult<AiSettingsResponse> = .failure(stubAPIError())
    var updateResult: APIResult<AiSettingsResponse> = .failure(stubAPIError())
    var deleteResult: APIResult<EmptyResponse> = .success(EmptyResponse())
    private(set) var updateBodies: [UpdateAiSettingsBody] = []
    private(set) var deleteCalls = 0

    func getAiSettings() async -> APIResult<AiSettingsResponse> {
        getResult
    }

    func updateAiSettings(_ body: UpdateAiSettingsBody) async -> APIResult<AiSettingsResponse> {
        updateBodies.append(body)
        return updateResult
    }

    func deleteAiSettings() async -> APIResult<EmptyResponse> {
        deleteCalls += 1
        return deleteResult
    }

    func setGetResult(_ result: APIResult<AiSettingsResponse>) {
        getResult = result
    }
}

actor StubAuthService: OnboardingAuthService {
    var requestResult: APIResult<OkResponse>
    var verifyResult: APIResult<VerifyOtpResponse>
    var hasSessionResult: Bool
    var delayNanoseconds: UInt64
    private(set) var requestEmails: [String] = []
    private(set) var verifyCalls: [(email: String, code: String)] = []
    private(set) var clearSessionCalls = 0
    var optionsResult: APIResult<SignInOptions> = .success(SignInOptions(google: true, emailCode: true))
    var beginResult: APIResult<GoogleSignInTicket> = .success(
        GoogleSignInTicket(authorizationUrl: "https://accounts.example.test/auth", state: "state-1")
    )
    var finishResult: APIResult<VerifyOtpResponse> = .failure(stubAPIError())
    private(set) var challenges: [String] = []
    private(set) var finishCalls: [(code: String, verifier: String)] = []
    private(set) var optionsCalls = 0

    func signInOptions() async -> APIResult<SignInOptions> {
        optionsCalls += 1
        return optionsResult
    }

    func beginGoogleSignIn(codeChallenge: String) async -> APIResult<GoogleSignInTicket> {
        challenges.append(codeChallenge)
        return beginResult
    }

    func finishGoogleSignIn(code: String, codeVerifier: String) async -> APIResult<VerifyOtpResponse> {
        finishCalls.append((code: code, verifier: codeVerifier))
        return finishResult
    }

    func set(
        optionsResult: APIResult<SignInOptions>? = nil,
        beginResult: APIResult<GoogleSignInTicket>? = nil,
        finishResult: APIResult<VerifyOtpResponse>? = nil
    ) {
        if let optionsResult { self.optionsResult = optionsResult }
        if let beginResult { self.beginResult = beginResult }
        if let finishResult { self.finishResult = finishResult }
    }

    init(
        requestResult: APIResult<OkResponse> = .failure(stubAPIError()),
        verifyResult: APIResult<VerifyOtpResponse> = .failure(stubAPIError()),
        hasSessionResult: Bool = false,
        delayNanoseconds: UInt64 = 0
    ) {
        self.requestResult = requestResult
        self.verifyResult = verifyResult
        self.hasSessionResult = hasSessionResult
        self.delayNanoseconds = delayNanoseconds
    }

    func requestOtp(email: String) async -> APIResult<OkResponse> {
        await sleepIfNeeded()
        requestEmails.append(email)
        return requestResult
    }

    func verifyOtp(email: String, code: String) async -> APIResult<VerifyOtpResponse> {
        await sleepIfNeeded()
        verifyCalls.append((email: email, code: code))
        return verifyResult
    }

    func hasSession() async -> Bool {
        hasSessionResult
    }

    func clearSession() async {
        clearSessionCalls += 1
        hasSessionResult = false
    }

    func set(requestResult: APIResult<OkResponse>? = nil, verifyResult: APIResult<VerifyOtpResponse>? = nil) {
        if let requestResult { self.requestResult = requestResult }
        if let verifyResult { self.verifyResult = verifyResult }
    }

    private func sleepIfNeeded() async {
        if delayNanoseconds > 0 {
            try? await Task.sleep(nanoseconds: delayNanoseconds)
        }
    }
}

actor StubAccountService: OnboardingAccountService {
    var meResult: APIResult<MeResponse>
    var updateMeResult: APIResult<MeResponse>
    var consentResult: APIResult<Consent>
    var updateConsentResult: APIResult<Consent>
    var delayNanoseconds: UInt64
    private(set) var updateMeBodies: [UpdateMeBody] = []
    private(set) var updateConsentBodies: [UpdateConsentBody] = []
    private(set) var getMeCalls = 0
    private(set) var getConsentCalls = 0

    init(
        meResult: APIResult<MeResponse> = .failure(stubAPIError()),
        updateMeResult: APIResult<MeResponse> = .failure(stubAPIError()),
        consentResult: APIResult<Consent> = .failure(stubAPIError()),
        updateConsentResult: APIResult<Consent> = .failure(stubAPIError()),
        delayNanoseconds: UInt64 = 0
    ) {
        self.meResult = meResult
        self.updateMeResult = updateMeResult
        self.consentResult = consentResult
        self.updateConsentResult = updateConsentResult
        self.delayNanoseconds = delayNanoseconds
    }

    func getMe() async -> APIResult<MeResponse> {
        await sleepIfNeeded()
        getMeCalls += 1
        return meResult
    }

    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        await sleepIfNeeded()
        updateMeBodies.append(body)
        return updateMeResult
    }

    func getConsent() async -> APIResult<Consent> {
        await sleepIfNeeded()
        getConsentCalls += 1
        return consentResult
    }

    func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent> {
        await sleepIfNeeded()
        updateConsentBodies.append(body)
        return updateConsentResult
    }

    func set(updateMeResult: APIResult<MeResponse>? = nil, updateConsentResult: APIResult<Consent>? = nil) {
        if let updateMeResult { self.updateMeResult = updateMeResult }
        if let updateConsentResult { self.updateConsentResult = updateConsentResult }
    }

    private func sleepIfNeeded() async {
        if delayNanoseconds > 0 {
            try? await Task.sleep(nanoseconds: delayNanoseconds)
        }
    }
}

actor StubGoalService: OnboardingGoalService {
    var createResult: APIResult<Goal>
    var updateResult: APIResult<Goal>
    var generateResult: APIResult<JobAcceptedResponse>
    var delayNanoseconds: UInt64
    private(set) var createBodies: [GoalCreateBody] = []
    private(set) var updateCalls: [(id: String, body: GoalUpdateBody)] = []
    private(set) var generateGoalIds: [String] = []

    init(
        createResult: APIResult<Goal> = .failure(stubAPIError()),
        updateResult: APIResult<Goal> = .failure(stubAPIError()),
        generateResult: APIResult<JobAcceptedResponse> = .failure(stubAPIError()),
        delayNanoseconds: UInt64 = 0
    ) {
        self.createResult = createResult
        self.updateResult = updateResult
        self.generateResult = generateResult
        self.delayNanoseconds = delayNanoseconds
    }

    var currentResult: APIResult<GoalCurrentResponse> = .failure(stubAPIError())

    func currentGoal() async -> APIResult<GoalCurrentResponse> {
        await sleepIfNeeded()
        return currentResult
    }

    func setCurrent(_ result: APIResult<GoalCurrentResponse>) {
        currentResult = result
    }

    func createGoal(_ body: GoalCreateBody) async -> APIResult<Goal> {
        await sleepIfNeeded()
        createBodies.append(body)
        return createResult
    }

    func updateGoal(id: String, _ body: GoalUpdateBody) async -> APIResult<Goal> {
        await sleepIfNeeded()
        updateCalls.append((id: id, body: body))
        return updateResult
    }

    func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse> {
        await sleepIfNeeded()
        generateGoalIds.append(goalId)
        return generateResult
    }

    func set(
        createResult: APIResult<Goal>? = nil,
        updateResult: APIResult<Goal>? = nil,
        generateResult: APIResult<JobAcceptedResponse>? = nil
    ) {
        if let createResult { self.createResult = createResult }
        if let updateResult { self.updateResult = updateResult }
        if let generateResult { self.generateResult = generateResult }
    }

    private func sleepIfNeeded() async {
        if delayNanoseconds > 0 {
            try? await Task.sleep(nanoseconds: delayNanoseconds)
        }
    }
}

actor StubConnectionsService: OnboardingConnectionsService {
    var listResult: APIResult<ConnectionListResponse>
    var startResult: APIResult<ConnectionStartResponse>
    var importResult: APIResult<JobAcceptedResponse>
    var delayNanoseconds: UInt64
    private(set) var listCalls = 0
    private(set) var startedProviders: [SourceId] = []
    private(set) var importBodies: [ImportFileBody] = []

    init(
        listResult: APIResult<ConnectionListResponse> = .failure(stubAPIError()),
        startResult: APIResult<ConnectionStartResponse> = .failure(stubAPIError()),
        importResult: APIResult<JobAcceptedResponse> = .failure(stubAPIError()),
        delayNanoseconds: UInt64 = 0
    ) {
        self.listResult = listResult
        self.startResult = startResult
        self.importResult = importResult
        self.delayNanoseconds = delayNanoseconds
    }

    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse> {
        await sleepIfNeeded()
        listCalls += 1
        return listResult
    }

    func startConnection(provider: SourceId) async -> APIResult<ConnectionStartResponse> {
        await sleepIfNeeded()
        startedProviders.append(provider)
        return startResult
    }

    func setConnectionKey(provider: SourceId, _ body: ConnectionKeyBody) async -> APIResult<Connection> {
        .failure(stubAPIError())
    }

    func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse> {
        .failure(stubAPIError())
    }

    func importFile(_ body: ImportFileBody) async -> APIResult<JobAcceptedResponse> {
        await sleepIfNeeded()
        importBodies.append(body)
        return importResult
    }

    func set(
        listResult: APIResult<ConnectionListResponse>? = nil,
        startResult: APIResult<ConnectionStartResponse>? = nil,
        importResult: APIResult<JobAcceptedResponse>? = nil
    ) {
        if let listResult { self.listResult = listResult }
        if let startResult { self.startResult = startResult }
        if let importResult { self.importResult = importResult }
    }

    private func sleepIfNeeded() async {
        if delayNanoseconds > 0 {
            try? await Task.sleep(nanoseconds: delayNanoseconds)
        }
    }
}

struct StubHealthError: Error, Sendable {}

actor StubHealthSource: HealthSource {
    var status: HealthPermissionStatus
    var shouldThrow: Bool
    var delayNanoseconds: UInt64
    private(set) var calls = 0

    init(status: HealthPermissionStatus = .requested, shouldThrow: Bool = false, delayNanoseconds: UInt64 = 0) {
        self.status = status
        self.shouldThrow = shouldThrow
        self.delayNanoseconds = delayNanoseconds
    }

    func requestAuthorization() async throws -> HealthPermissionStatus {
        if delayNanoseconds > 0 {
            try? await Task.sleep(nanoseconds: delayNanoseconds)
        }
        calls += 1
        if shouldThrow {
            throw StubHealthError()
        }
        return status
    }
}

actor StubFirstSyncRunner: OnboardingFirstSyncRunning {
    var result: Result<FirstSyncSummary, FirstSyncError>
    var updates: [FirstSyncProgress]
    var delayNanoseconds: UInt64
    private(set) var contexts: [FirstSyncContext] = []

    init(
        result: Result<FirstSyncSummary, FirstSyncError> = .failure(.failed("Stub failure")),
        updates: [FirstSyncProgress] = [],
        delayNanoseconds: UInt64 = 0
    ) {
        self.result = result
        self.updates = updates
        self.delayNanoseconds = delayNanoseconds
    }

    func run(
        context: FirstSyncContext,
        progress: @escaping @Sendable (FirstSyncProgress) async -> Void
    ) async -> Result<FirstSyncSummary, FirstSyncError> {
        contexts.append(context)
        for update in updates {
            if delayNanoseconds > 0 {
                try? await Task.sleep(nanoseconds: delayNanoseconds)
            }
            await progress(update)
        }
        return result
    }

    func set(result: Result<FirstSyncSummary, FirstSyncError>) {
        self.result = result
    }
}
