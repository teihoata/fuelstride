import Foundation
import Testing
import FuelstrideDesign
@testable import FuelstrideKit
@testable import Fuelstride

func settingsDecode<Value: Decodable>(_ type: Value.Type, _ json: String) throws -> Value {
    try StrictJSONDecoder().decode(type, from: Data(json.utf8))
}

func settingsJSONString(_ value: String) -> String {
    guard let data = try? JSONEncoder().encode(value),
          let string = String(data: data, encoding: .utf8) else {
        return "\"\""
    }
    return string
}

enum SettingsFixtures {
    static let userId = "01936c8e-1c2a-7000-8000-000000000001"

    static func makeMe(
        energyUnit: EnergyUnit = .kJ,
        displayName: String? = "Alex Tane",
        includePersonalDetails: Bool = true
    ) throws -> MeResponse {
        var fields: [String] = []
        if let displayName {
            fields.append("\"displayName\": \(settingsJSONString(displayName))")
        }
        if includePersonalDetails {
            fields.append("\"birthYear\": 1990")
            fields.append("\"sex\": \"unspecified\"")
            fields.append("\"heightCm\": 175")
            fields.append("\"weightKg\": 72.5")
        }
        fields.append("\"timeZone\": \"Pacific/Auckland\"")
        fields.append("\"locale\": \"en-NZ\"")
        fields.append("\"energyUnit\": \"\(energyUnit.rawValue)\"")
        fields.append(
            "\"dietary\": {\"pattern\": \"omnivore\", \"allergens\": [\"peanuts\"], "
                + "\"dislikes\": [\"coriander\"], \"cookingSkill\": \"confident\", "
                + "\"maxWeeknightMinutes\": 30}"
        )
        fields.append("\"householdSize\": 2")
        fields.append("\"weeklyGroceryBudgetCents\": 18000")
        let profileFields = fields.joined(separator: ",\n            ")
        let json = """
        {
          "user": {
            "id": "\(userId)",
            "email": "alex.tane@example.test",
            "createdAt": "2026-12-01T08:00:00Z"
          },
          "profile": {
            "userId": "\(userId)",
            \(profileFields)
          }
        }
        """
        return try settingsDecode(MeResponse.self, json)
    }

    static func makeConnection(
        provider: SourceId,
        status: ConnectionStatus = .disconnected,
        available: Bool = true,
        attribution: String? = nil,
        lastSyncedAt: String? = nil
    ) throws -> Connection {
        let attributionJSON = attribution.map(settingsJSONString) ?? "null"
        let synced = lastSyncedAt.map { ", \"lastSyncedAt\": \(settingsJSONString($0))" } ?? ""
        let json = """
        {
          "provider": "\(provider.rawValue)",
          "status": "\(status.rawValue)",
          "available": \(available),
          "attribution": \(attributionJSON),
          "policyNote": null\(synced)
        }
        """
        return try settingsDecode(Connection.self, json)
    }

    static func makeConnections(_ items: [Connection]) -> ConnectionListResponse {
        ConnectionListResponse(items: items, nextCursor: nil)
    }

    static func makeConsent(
        aiProcessing: Bool = true,
        aiSources: [SourceId] = [.appleHealth, .oura]
    ) throws -> Consent {
        let sources = aiSources.map { "\"\($0.rawValue)\"" }.joined(separator: ", ")
        let json = """
        {
          "userId": "\(userId)",
          "aiProcessing": \(aiProcessing),
          "aiSources": [\(sources)],
          "grantedAt": "2026-12-01T08:05:00Z"
        }
        """
        return try settingsDecode(Consent.self, json)
    }

    static func makeToken(
        id: String = "01936c8e-1c2a-7000-8000-000000000024",
        name: String = "Training agent",
        scopes: [AccessTokenScope] = [.readTraining, .readRecovery],
        lastUsedAt: String? = "2026-12-20T21:00:00Z"
    ) throws -> AccessToken {
        let scopeJSON = scopes.map { "\"\($0.rawValue)\"" }.joined(separator: ", ")
        let lastUsed = lastUsedAt.map { ", \"lastUsedAt\": \(settingsJSONString($0))" } ?? ""
        let json = """
        {
          "id": "\(id)",
          "name": \(settingsJSONString(name)),
          "scopes": [\(scopeJSON)],
          "createdAt": "2026-12-10T04:00:00Z"\(lastUsed)
        }
        """
        return try settingsDecode(AccessToken.self, json)
    }

    static func makeTokenResponse(
        token: AccessToken,
        secret: String = "fsk_example_secret"
    ) throws -> AccessTokenCreateResponse {
        let tokenData = try JSONEncoder().encode(token)
        let tokenJSON = String(data: tokenData, encoding: .utf8) ?? "{}"
        return try settingsDecode(
            AccessTokenCreateResponse.self,
            """
            {"token": \(tokenJSON), "secret": \(settingsJSONString(secret))}
            """
        )
    }

    static func makeConnectionStart(
        url: String = "https://example.test/oauth/authorize?state=example-state",
        state: String = "example-state"
    ) throws -> ConnectionStartResponse {
        try settingsDecode(
            ConnectionStartResponse.self,
            """
            {"authorizationUrl": \(settingsJSONString(url)), "state": \(settingsJSONString(state))}
            """
        )
    }

    static func makeExport() throws -> AccountExportResponse {
        let me = try makeMe()
        let userData = try JSONEncoder().encode(me.user)
        let profileData = try JSONEncoder().encode(me.profile)
        let userJSON = String(data: userData, encoding: .utf8) ?? "{}"
        let profileJSON = String(data: profileData, encoding: .utf8) ?? "{}"
        let json = """
        {
          "exportedAt": "2026-12-21T06:00:00Z",
          "user": \(userJSON),
          "profile": \(profileJSON),
          "consent": {
            "userId": "\(userId)",
            "aiProcessing": true,
            "aiSources": ["apple_health"],
            "grantedAt": "2026-12-01T08:05:00Z"
          },
          "goals": [],
          "workouts": [],
          "samples": [],
          "sleepSessions": [],
          "dailySummaries": [],
          "trainingPlans": [],
          "mealPlans": [],
          "recipes": [],
          "groceryLists": [],
          "pantryItems": [],
          "priceObservations": [],
          "proposals": []
        }
        """
        return try settingsDecode(AccountExportResponse.self, json)
    }

    static func callbackURL(
        code: String? = "auth-code",
        state: String? = "example-state",
        error: String? = nil,
        scheme: String = "fuelstride",
        host: String = "connections",
        path: String = "/callback"
    ) -> URL {
        var components = URLComponents()
        components.scheme = scheme
        components.host = host
        components.path = path
        var items: [URLQueryItem] = []
        if let code {
            items.append(URLQueryItem(name: "code", value: code))
        }
        if let state {
            items.append(URLQueryItem(name: "state", value: state))
        }
        if let error {
            items.append(URLQueryItem(name: "error", value: error))
        }
        components.queryItems = items
        return components.url ?? URL(fileURLWithPath: "/invalid")
    }
}

@MainActor
func settingsTheme() -> ThemeSettings {
    let suite = "SettingsThemeTests.\(UUID().uuidString)"
    let defaults = UserDefaults(suiteName: suite) ?? .standard
    defaults.removePersistentDomain(forName: suite)
    return ThemeSettings(store: AppearanceStore(defaults: defaults))
}

/// 21/12/2026, midday in Pacific/Auckland.
let fixedSettingsDate = Date(timeIntervalSince1970: 1_797_807_600)

func fixedSettingsNow() -> Date {
    fixedSettingsDate
}

func fakeSettingsService() -> FakeSettingsService {
    FakeSettingsService()
}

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

struct SettingsCallbackCall: Equatable, Sendable {
    let provider: SourceId
    let code: String?
    let state: String
    let error: String?
}

func settingsPending(
    provider: SourceId = .oura,
    state: String = "example-state"
) throws -> ProviderAuthorizationRequest {
    let url = try #require(URL(string: "https://example.test/oauth/authorize?state=example-state"))
    return ProviderAuthorizationRequest(provider: provider, authorizationURL: url, state: state)
}

final class FakeSettingsHealth: SettingsHealthService, @unchecked Sendable {
    var statusInfo = SettingsHealthInfo(authorization: .notDetermined, lastSyncAt: nil)
    var authorizationState: HealthAuthorizationState = .authorized
    var syncResult: SettingsHealthSyncResult = .success(Date(timeIntervalSince1970: 1_797_807_600))
    private(set) var requestCount = 0
    private(set) var syncCount = 0

    func status() async -> SettingsHealthInfo {
        statusInfo
    }

    func requestAuthorization() async -> HealthAuthorizationState {
        requestCount += 1
        statusInfo = SettingsHealthInfo(authorization: authorizationState, lastSyncAt: statusInfo.lastSyncAt)
        return authorizationState
    }

    func syncNow() async -> SettingsHealthSyncResult {
        syncCount += 1
        return syncResult
    }
}
