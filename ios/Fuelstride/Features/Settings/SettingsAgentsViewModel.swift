import Foundation
import FuelstrideDesign
import FuelstrideKit
import Observation

/// Drives the Agents screen: personal access tokens and the MCP endpoint.
@MainActor
@Observable
final class SettingsAgentsViewModel {
    let mcpEndpoint: String

    private(set) var state: SettingsScreenState<SettingsAgentsContent>
    private(set) var isShowingCreateForm = false
    private(set) var tokenName = ""
    private(set) var selectedScopes: Set<AccessTokenScope> = Set(AccessTokenScope.allCases)
    private(set) var isSubmittingToken = false
    private(set) var createError: SettingsError?
    private(set) var nameError: String?
    private(set) var scopeError: String?
    private(set) var createdToken: SettingsCreatedToken?
    private(set) var secretCopied = false
    private(set) var tokenPendingRevoke: AccessToken?
    private(set) var isRevoking = false
    private(set) var revokeError: SettingsError?
    private(set) var notice: SettingsNotice?

    @ObservationIgnored private let services: any SettingsService
    @ObservationIgnored private var hasLoaded: Bool

    init(
        services: any SettingsService,
        mcpEndpoint: String,
        initialState: SettingsScreenState<SettingsAgentsContent>? = nil
    ) {
        self.services = services
        self.mcpEndpoint = mcpEndpoint
        self.state = initialState ?? .loading
        self.hasLoaded = initialState != nil
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        state = .loading
        createError = nil
        revokeError = nil
        let result = await services.listAccessTokens(query: PaginationQuery())
        switch result {
        case .success(let page):
            applyTokens(page.items)
        case .failure(let error):
            state = .error(.api(error.code))
        case .offline:
            state = .error(.offline)
        }
    }

    var tokens: [AccessToken] {
        if case .content(let content, _) = state {
            return content.tokens
        }
        return []
    }

    var canCreateToken: Bool {
        !isSubmittingToken
    }

    // MARK: - Creating a token

    func beginCreateToken() {
        tokenName = ""
        selectedScopes = Set(AccessTokenScope.allCases)
        nameError = nil
        scopeError = nil
        createError = nil
        isShowingCreateForm = true
    }

    func cancelCreateToken() {
        isShowingCreateForm = false
        createError = nil
        nameError = nil
        scopeError = nil
    }

    func setTokenName(_ name: String) {
        tokenName = name
        nameError = nil
        createError = nil
    }

    func setScope(_ scope: AccessTokenScope, isOn: Bool) {
        if isOn {
            selectedScopes.insert(scope)
        } else {
            selectedScopes.remove(scope)
        }
        scopeError = nil
        createError = nil
    }

    func isScopeSelected(_ scope: AccessTokenScope) -> Bool {
        selectedScopes.contains(scope)
    }

    /// Creates a token and shows its secret once. Returns true on success.
    @discardableResult
    func createToken() async -> Bool {
        guard !isSubmittingToken else { return false }
        createError = nil
        nameError = nil
        scopeError = nil
        let name = tokenName.trimmingCharacters(in: .whitespacesAndNewlines)
        let orderedScopes = AccessTokenScope.allCases.filter { selectedScopes.contains($0) }
        var valid = true
        if name.isEmpty {
            nameError = "Enter a name for this token, like Training agent."
            valid = false
        }
        if orderedScopes.isEmpty {
            scopeError = "Choose at least one scope."
            valid = false
        }
        guard valid else { return false }
        isSubmittingToken = true
        defer { isSubmittingToken = false }
        let body = AccessTokenCreateBody(name: name, scopes: orderedScopes)
        switch await services.createAccessToken(body) {
        case .success(let response):
            createdToken = SettingsCreatedToken(token: response.token, secret: response.secret)
            secretCopied = false
            isShowingCreateForm = false
            tokenName = ""
            addToken(response.token)
            notice = SettingsNotice(
                kind: .success,
                title: "Token created",
                message: "Copy the secret now. It won't be shown again."
            )
            return true
        case .failure(let error):
            createError = .api(error.code)
            return false
        case .offline:
            createError = .offline
            return false
        }
    }

    /// Confirms the person has seen the secret; it cannot be shown again.
    func acknowledgeSecret() {
        createdToken = nil
        secretCopied = false
    }

    func markSecretCopied() {
        secretCopied = true
    }

    // MARK: - Revoking a token

    func requestRevoke(_ token: AccessToken) {
        guard !isRevoking else { return }
        revokeError = nil
        tokenPendingRevoke = token
    }

    func cancelRevoke() {
        tokenPendingRevoke = nil
    }

    /// Revokes the token chosen for confirmation. Returns true on success.
    @discardableResult
    func confirmRevoke() async -> Bool {
        guard !isRevoking, let token = tokenPendingRevoke else { return false }
        tokenPendingRevoke = nil
        isRevoking = true
        revokeError = nil
        defer { isRevoking = false }
        switch await services.deleteAccessToken(id: token.id) {
        case .success:
            removeToken(id: token.id)
            notice = SettingsNotice(kind: .success, title: "\(token.name) revoked")
            return true
        case .failure(let error):
            revokeError = .api(error.code)
            return false
        case .offline:
            revokeError = .offline
            return false
        }
    }

    func dismissNotice() {
        notice = nil
    }

    // MARK: - Helpers

    private func applyTokens(_ tokens: [AccessToken]) {
        if tokens.isEmpty {
            state = .empty
        } else {
            state = .content(
                SettingsAgentsContent(tokens: tokens, mcpEndpoint: mcpEndpoint),
                isStale: false
            )
        }
    }

    private func addToken(_ token: AccessToken) {
        var updated = tokens
        updated.removeAll { $0.id == token.id }
        updated.insert(token, at: 0)
        applyTokens(updated)
    }

    private func removeToken(id: String) {
        let updated = tokens.filter { $0.id != id }
        applyTokens(updated)
    }
}
