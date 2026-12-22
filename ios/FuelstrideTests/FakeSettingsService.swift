import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

final class FakeSettingsService: SettingsService, @unchecked Sendable {
    var meResult: APIResult<MeResponse> = .offline
    var updateMeResult: APIResult<MeResponse> = .offline
    var consentResult: APIResult<Consent> = .offline
    var updateConsentResult: APIResult<Consent> = .offline
    var exportResult: APIResult<AccountExportResponse> = .offline
    var deleteAccountResult: APIResult<EmptyResponse> = .success(EmptyResponse())
    var connectionsResults: [APIResult<ConnectionListResponse>] = []
    var defaultConnectionsResult: APIResult<ConnectionListResponse> = .offline
    var startConnectionResult: APIResult<ConnectionStartResponse> = .offline
    var callbackResult: APIResult<Connection> = .offline
    var deleteConnectionResult: APIResult<EmptyResponse> = .success(EmptyResponse())
    var importResult: APIResult<JobAcceptedResponse> = .offline
    var accessTokenListResults: [APIResult<AccessTokenListResponse>] = []
    var accessTokenListResult: APIResult<AccessTokenListResponse> = .offline
    var createAccessTokenResult: APIResult<AccessTokenCreateResponse> = .offline
    var deleteAccessTokenResult: APIResult<EmptyResponse> = .success(EmptyResponse())
    var session: AuthTokens?
    var logoutResult: APIResult<OkResponse> = .success(OkResponse(ok: true))

    private(set) var updateMeBodies: [UpdateMeBody] = []
    private(set) var updateConsentBodies: [UpdateConsentBody] = []
    private(set) var startedProviders: [SourceId] = []
    private(set) var callbackCalls: [SettingsCallbackCall] = []
    private(set) var deletedProviders: [SourceId] = []
    private(set) var importBodies: [ImportFileBody] = []
    private(set) var createTokenBodies: [AccessTokenCreateBody] = []
    private(set) var deletedTokenIDs: [String] = []
    private(set) var logoutTokens: [String] = []
    private(set) var clearSessionCalls = 0
    private(set) var deleteAccountCalls = 0
    private var connectionsIndex = 0
    private var tokensIndex = 0

    func getMe() async -> APIResult<MeResponse> {
        meResult
    }

    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        updateMeBodies.append(body)
        return updateMeResult
    }

    func getConsent() async -> APIResult<Consent> {
        consentResult
    }

    func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent> {
        updateConsentBodies.append(body)
        return updateConsentResult
    }

    func exportAccount() async -> APIResult<AccountExportResponse> {
        exportResult
    }

    func deleteAccount() async -> APIResult<EmptyResponse> {
        deleteAccountCalls += 1
        return deleteAccountResult
    }

    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse> {
        guard connectionsIndex < connectionsResults.count else {
            return defaultConnectionsResult
        }
        let result = connectionsResults[connectionsIndex]
        connectionsIndex += 1
        return result
    }

    func startConnection(provider: SourceId) async -> APIResult<ConnectionStartResponse> {
        startedProviders.append(provider)
        return startConnectionResult
    }

    func connectionCallback(
        provider: SourceId,
        code: String?,
        state: String,
        error: String?
    ) async -> APIResult<Connection> {
        callbackCalls.append(
            SettingsCallbackCall(provider: provider, code: code, state: state, error: error)
        )
        return callbackResult
    }

    func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse> {
        deletedProviders.append(provider)
        return deleteConnectionResult
    }

    func importFile(_ body: ImportFileBody) async -> APIResult<JobAcceptedResponse> {
        importBodies.append(body)
        return importResult
    }

    func listAccessTokens(query: PaginationQuery) async -> APIResult<AccessTokenListResponse> {
        guard tokensIndex < accessTokenListResults.count else {
            return accessTokenListResult
        }
        let result = accessTokenListResults[tokensIndex]
        tokensIndex += 1
        return result
    }

    var aiSettingsResult: APIResult<AiSettingsResponse> = .offline
    var updateAiSettingsResult: APIResult<AiSettingsResponse> = .offline
    var deleteAiSettingsResult: APIResult<EmptyResponse> = .success(EmptyResponse())
    private(set) var updateAiSettingsBodies: [UpdateAiSettingsBody] = []
    private(set) var getAiSettingsCalls = 0
    private(set) var deleteAiSettingsCalls = 0

    func getAiSettings() async -> APIResult<AiSettingsResponse> {
        getAiSettingsCalls += 1
        return aiSettingsResult
    }

    func updateAiSettings(_ body: UpdateAiSettingsBody) async -> APIResult<AiSettingsResponse> {
        updateAiSettingsBodies.append(body)
        return updateAiSettingsResult
    }

    func deleteAiSettings() async -> APIResult<EmptyResponse> {
        deleteAiSettingsCalls += 1
        return deleteAiSettingsResult
    }

    func createAccessToken(_ body: AccessTokenCreateBody) async -> APIResult<AccessTokenCreateResponse> {
        createTokenBodies.append(body)
        return createAccessTokenResult
    }

    func deleteAccessToken(id: String) async -> APIResult<EmptyResponse> {
        deletedTokenIDs.append(id)
        return deleteAccessTokenResult
    }

    func loadSession() async -> AuthTokens? {
        session
    }

    func logout(refreshToken: String) async -> APIResult<OkResponse> {
        logoutTokens.append(refreshToken)
        return logoutResult
    }

    func clearSession() async {
        clearSessionCalls += 1
        session = nil
    }
}
