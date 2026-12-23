import Foundation
import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Invented sample data and factories for the Settings previews.
enum SettingsPreviewData {
    static let meResponse = decode(MeResponse.self, from: meJSON)
    static let accountContent = SettingsAccountContent(
        user: meResponse.user,
        profile: meResponse.profile
    )
    static let connections = decode(ConnectionListResponse.self, from: connectionsJSON).items
    static let consent = decode(Consent.self, from: consentJSON)
    static let tokens = decode(AccessTokenListResponse.self, from: tokensJSON).items
    static let createdToken = SettingsCreatedToken(
        token: decode(AccessTokenListResponse.self, from: tokensJSON).items[0],
        secret: "fsk_example_secret"
    )

    static let healthConnected = SettingsHealthInfo(
        authorization: .authorized,
        lastSyncAt: Formatters.parseISODateTime("2026-12-21T05:00:00Z")
    )

    static let rootContent = SettingsRootContent(
        email: meResponse.user.email,
        displayName: meResponse.profile.displayName
    )

    static let privacyContent = SettingsPrivacyContent(
        aiProcessing: true,
        availableSources: [.appleHealth, .oura],
        selectedSources: [.appleHealth, .oura],
        withheldSources: [.strava]
    )

    static let agentsContent = SettingsAgentsContent(
        tokens: tokens,
        mcpEndpoint: "http://localhost:8787/mcp"
    )

    @MainActor
    static func theme() -> ThemeSettings {
        ThemeSettings()
    }

    @MainActor
    static func root(_ state: SettingsScreenState<SettingsRootContent>) -> SettingsRootViewModel {
        SettingsRootViewModel(
            services: SettingsPreviewService(),
            healthService: SettingsPreviewHealthService(),
            theme: theme(),
            mcpEndpoint: "http://localhost:8787/mcp",
            initialState: state
        )
    }

    @MainActor
    static func account(
        _ state: SettingsScreenState<SettingsAccountContent>
    ) -> SettingsAccountViewModel {
        SettingsAccountViewModel(services: SettingsPreviewService(), initialState: state)
    }

    @MainActor
    static func editor() -> SettingsProfileEditorViewModel {
        SettingsProfileEditorViewModel(response: meResponse, services: SettingsPreviewService())
    }

    @MainActor
    static func connections(
        _ state: SettingsScreenState<[Connection]>,
        health: SettingsHealthInfo = healthConnected
    ) -> SettingsConnectionsViewModel {
        SettingsConnectionsViewModel(
            services: SettingsPreviewService(),
            healthService: SettingsPreviewHealthService(),
            initialState: state,
            initialHealth: health
        )
    }

    @MainActor
    static func aiKey(
        _ state: AiKeyLoadState,
        provider: AiProvider? = nil,
        keyDraft: String = "",
        notice: AiKeyNotice? = nil,
        isSaving: Bool = false,
        isRemoving: Bool = false
    ) -> AiKeySettingsViewModel {
        AiKeySettingsViewModel(
            service: SettingsPreviewService(),
            initialState: state,
            initialProvider: provider,
            initialKeyDraft: keyDraft,
            initialNotice: notice,
            initialIsSaving: isSaving,
            initialIsRemoving: isRemoving
        )
    }

    @MainActor
    static func privacy(
        _ state: SettingsScreenState<SettingsPrivacyContent>
    ) -> SettingsPrivacyViewModel {
        SettingsPrivacyViewModel(services: SettingsPreviewService(), initialState: state)
    }

    @MainActor
    static func agents(_ state: SettingsScreenState<SettingsAgentsContent>) -> SettingsAgentsViewModel {
        SettingsAgentsViewModel(
            services: SettingsPreviewService(),
            mcpEndpoint: "http://localhost:8787/mcp",
            initialState: state
        )
    }

    @MainActor
    static func appearance(
        _ state: SettingsScreenState<SettingsAppearanceContent>
    ) -> SettingsAppearanceViewModel {
        SettingsAppearanceViewModel(
            services: SettingsPreviewService(),
            theme: theme(),
            initialState: state
        )
    }

    private static func decode<T: Decodable>(_ type: T.Type, from json: String) -> T {
        guard let data = json.data(using: .utf8),
              let value = try? StrictJSONDecoder().decode(type, from: data)
        else {
            fatalError("Invalid Settings preview fixture for \(type)")
        }
        return value
    }

    private static let meJSON = """
    {
      "user": {
        "id": "01936c8e-1c2a-7000-8000-000000000001",
        "email": "alex.tane@example.test",
        "createdAt": "2026-12-01T08:00:00Z"
      },
      "profile": {
        "userId": "01936c8e-1c2a-7000-8000-000000000001",
        "displayName": "Alex Tane",
        "birthYear": 1990,
        "sex": "unspecified",
        "heightCm": 175,
        "weightKg": 72.5,
        "timeZone": "Pacific/Auckland",
        "locale": "en-NZ",
        "energyUnit": "kJ",
        "dietary": {
          "pattern": "omnivore",
          "allergens": ["peanuts"],
          "dislikes": ["coriander"],
          "cookingSkill": "confident",
          "maxWeeknightMinutes": 30
        },
        "householdSize": 2,
        "weeklyGroceryBudgetCents": 18000
      }
    }
    """

    private static let connectionsJSON = """
    {
      "items": [
        {
          "provider": "oura",
          "status": "connected",
          "available": true,
          "connectMethod": "oauth",
          "attribution": null,
          "policyNote": null,
          "connectedAt": "2026-12-01T09:00:00Z",
          "lastSyncedAt": "2026-12-21T05:00:00Z"
        },
        {
          "provider": "strava",
          "status": "connected",
          "available": true,
          "connectMethod": "oauth",
          "attribution": "Strava",
          "policyNote": null,
          "connectedAt": "2026-12-02T09:00:00Z",
          "lastSyncedAt": "2026-12-20T19:00:00Z"
        },
        {
          "provider": "garmin",
          "status": "disconnected",
          "available": true,
          "connectMethod": "oauth",
          "attribution": "Garmin",
          "policyNote": null
        }
      ],
      "nextCursor": null
    }
    """

    private static let consentJSON = """
    {
      "userId": "01936c8e-1c2a-7000-8000-000000000001",
      "aiProcessing": true,
      "aiSources": ["apple_health", "oura"],
      "grantedAt": "2026-12-01T08:05:00Z"
    }
    """

    private static let tokensJSON = """
    {
      "items": [
        {
          "id": "01936c8e-1c2a-7000-8000-000000000024",
          "name": "Training agent",
          "scopes": ["read:training", "read:recovery"],
          "createdAt": "2026-12-10T04:00:00Z",
          "lastUsedAt": "2026-12-20T21:00:00Z"
        }
      ],
      "nextCursor": null
    }
    """
}

/// A no-network service for previews; previews start from loaded states.
struct SettingsPreviewService: SettingsService {
    func getMe() async -> APIResult<MeResponse> { .offline }
    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> { .offline }
    func getConsent() async -> APIResult<Consent> { .offline }
    func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent> { .offline }
    func exportAccount() async -> APIResult<AccountExportResponse> { .offline }
    func deleteAccount() async -> APIResult<EmptyResponse> { .offline }
    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse> { .offline }
    func startConnection(provider: SourceId) async -> APIResult<ConnectionStartResponse> { .offline }
    func setConnectionKey(provider: SourceId, _ body: ConnectionKeyBody) async -> APIResult<Connection> { .offline }
    func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse> { .offline }
    func importFile(_ body: ImportFileBody) async -> APIResult<JobAcceptedResponse> { .offline }
    func listAccessTokens(query: PaginationQuery) async -> APIResult<AccessTokenListResponse> { .offline }
    func createAccessToken(_ body: AccessTokenCreateBody) async -> APIResult<AccessTokenCreateResponse> { .offline }
    func deleteAccessToken(id: String) async -> APIResult<EmptyResponse> { .offline }
    func getAiSettings() async -> APIResult<AiSettingsResponse> { .offline }
    func updateAiSettings(_ body: UpdateAiSettingsBody) async -> APIResult<AiSettingsResponse> { .offline }
    func deleteAiSettings() async -> APIResult<EmptyResponse> { .offline }
    func loadSession() async -> AuthTokens? { nil }
    func logout(refreshToken: String) async -> APIResult<OkResponse> { .offline }
    func clearSession() async {}
}

/// A no-network health service for previews.
struct SettingsPreviewHealthService: SettingsHealthService {
    func status() async -> SettingsHealthInfo {
        SettingsPreviewData.healthConnected
    }

    func requestAuthorization() async -> HealthAuthorizationState { .authorized }
    func syncNow() async -> SettingsHealthSyncResult {
        .success(SettingsPreviewData.healthConnected.lastSyncAt)
    }
}

/// Applies a preview mode and a navigation stack to a Settings screen.
struct SettingsPreviewHost<Content: View>: View {
    let mode: PreviewMode
    let content: Content

    init(_ mode: PreviewMode, @ViewBuilder content: () -> Content) {
        self.mode = mode
        self.content = content()
    }

    var body: some View {
        NavigationStack {
            content
        }
        .fuelstrideScheme(mode.scheme)
        .dynamicTypeSize(mode.dynamicTypeSize)
    }
}
