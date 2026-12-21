import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct SettingsAgentsViewModelTests {
    private let endpoint = "http://localhost:8787/mcp"

    private func makeModel(
        service: FakeSettingsService,
        state: SettingsScreenState<SettingsAgentsContent>? = nil
    ) -> SettingsAgentsViewModel {
        SettingsAgentsViewModel(
            services: service,
            mcpEndpoint: endpoint,
            initialState: state
        )
    }

    @Test func loadsTokensAndShowsEndpoint() async throws {
        let service = fakeSettingsService()
        let token = try SettingsFixtures.makeToken()
        service.accessTokenListResults = [
            .success(AccessTokenListResponse(items: [token], nextCursor: nil))
        ]
        let model = makeModel(service: service)
        #expect(model.state == .loading)

        await model.loadIfNeeded()

        guard case .content(let content, let isStale) = model.state else {
            Issue.record("Expected content")
            return
        }
        #expect(!isStale)
        #expect(content.tokens == [token])
        #expect(content.mcpEndpoint == endpoint)
        #expect(model.mcpEndpoint == endpoint)
        #expect(model.tokens == [token])
    }

    @Test func loadShowsEmptyWhenThereAreNoTokens() async {
        let service = fakeSettingsService()
        service.accessTokenListResults = [
            .success(AccessTokenListResponse(items: [], nextCursor: nil))
        ]
        let model = makeModel(service: service)
        await model.load()
        #expect(model.state == .empty)
        #expect(model.tokens.isEmpty)
    }

    @Test func loadMapsErrorsAndOffline() async {
        let service = fakeSettingsService()
        service.accessTokenListResults = [.failure(APIError(code: .forbidden, message: "No"))]
        let model = makeModel(service: service)
        await model.load()
        #expect(model.state == .error(.api(.forbidden)))

        service.accessTokenListResults = [.offline]
        await model.load()
        #expect(model.state == .error(.offline))
    }

    @Test func initialStatesCoverSavedContent() throws {
        let token = try SettingsFixtures.makeToken()
        let content = SettingsAgentsContent(tokens: [token], mcpEndpoint: endpoint)
        let model = makeModel(
            service: fakeSettingsService(),
            state: .content(content, isStale: true)
        )
        #expect(model.state.isStale)
        #expect(model.state.value == content)
    }

    @Test func createFormValidatesNameAndScopes() async {
        let service = fakeSettingsService()
        let model = makeModel(service: service, state: .empty)
        model.beginCreateToken()
        #expect(model.isShowingCreateForm)
        model.setTokenName("   ")
        for scope in AccessTokenScope.allCases {
            model.setScope(scope, isOn: false)
        }
        let created = await model.createToken()
        #expect(!created)
        #expect(model.nameError != nil)
        #expect(model.scopeError != nil)
        #expect(service.createTokenBodies.isEmpty)
    }

    @Test func createTokenShowsSecretOnceAndAddsToken() async throws {
        let service = fakeSettingsService()
        let existing = try SettingsFixtures.makeToken()
        let newToken = try SettingsFixtures.makeToken(
            id: "01936c8e-1c2a-7000-8000-000000000025",
            name: "Meal planner",
            scopes: [.readNutrition, .readGrocery]
        )
        service.createAccessTokenResult = .success(
            try SettingsFixtures.makeTokenResponse(token: newToken, secret: "fsk_new_secret")
        )
        let model = makeModel(
            service: service,
            state: .content(
                SettingsAgentsContent(tokens: [existing], mcpEndpoint: endpoint),
                isStale: false
            )
        )
        model.beginCreateToken()
        #expect(model.selectedScopes == Set(AccessTokenScope.allCases))
        model.setTokenName("  Meal planner  ")
        model.setScope(.readTraining, isOn: false)
        model.setScope(.readRecovery, isOn: false)
        let created = await model.createToken()
        #expect(created)
        let body = try #require(service.createTokenBodies.first)
        #expect(body.name == "Meal planner")
        #expect(body.scopes == [.readNutrition, .readGrocery])
        #expect(model.createdToken?.secret == "fsk_new_secret")
        #expect(!model.isShowingCreateForm)
        #expect(!model.isSubmittingToken)
        #expect(model.tokens.map(\.id) == [newToken.id, existing.id])
        #expect(model.notice?.title == "Token created")
        #expect(model.nameError == nil)
        #expect(model.scopeError == nil)

        model.markSecretCopied()
        #expect(model.secretCopied)
        model.acknowledgeSecret()
        #expect(model.createdToken == nil)
        #expect(!model.secretCopied)
    }

    @Test func createTokenMapsErrorsAndKeepsFormOpen() async {
        let service = fakeSettingsService()
        let model = makeModel(service: service, state: .empty)
        model.beginCreateToken()
        model.setTokenName("Agent")
        service.createAccessTokenResult = .failure(APIError(code: .validationError, message: "No"))
        let failed = await model.createToken()
        #expect(!failed)
        #expect(model.createError == .api(.validationError))
        #expect(model.isShowingCreateForm)
        #expect(model.createdToken == nil)

        service.createAccessTokenResult = .offline
        let offline = await model.createToken()
        #expect(!offline)
        #expect(model.createError == .offline)
    }

    @Test func createTokenFromEmptyStateAddsFirstToken() async throws {
        let service = fakeSettingsService()
        let token = try SettingsFixtures.makeToken(name: "First")
        service.createAccessTokenResult = .success(
            try SettingsFixtures.makeTokenResponse(token: token)
        )
        let model = makeModel(service: service, state: .empty)
        model.beginCreateToken()
        model.setTokenName("First")
        _ = await model.createToken()
        #expect(model.state.value?.tokens == [token])
    }

    @Test func cancelCreateClearsDraftErrors() async {
        let service = fakeSettingsService()
        let model = makeModel(service: service, state: .empty)
        model.beginCreateToken()
        model.setTokenName("")
        _ = await model.createToken()
        #expect(model.nameError != nil)
        model.cancelCreateToken()
        #expect(!model.isShowingCreateForm)
        #expect(model.nameError == nil)
        #expect(model.scopeError == nil)
    }

    @Test func revokeRemovesTokenAndCanEmptyTheList() async throws {
        let service = fakeSettingsService()
        let token = try SettingsFixtures.makeToken()
        let model = makeModel(
            service: service,
            state: .content(
                SettingsAgentsContent(tokens: [token], mcpEndpoint: endpoint),
                isStale: false
            )
        )
        model.requestRevoke(token)
        #expect(model.tokenPendingRevoke == token)
        model.cancelRevoke()
        #expect(model.tokenPendingRevoke == nil)
        #expect(service.deletedTokenIDs.isEmpty)

        model.requestRevoke(token)
        service.deleteAccessTokenResult = .success(EmptyResponse())
        let revoked = await model.confirmRevoke()
        #expect(revoked)
        #expect(service.deletedTokenIDs == [token.id])
        #expect(model.state == .empty)
        #expect(model.notice?.title == "\(token.name) revoked")
        #expect(!model.isRevoking)
    }

    @Test func revokeKeepsTokenOnFailureOrOffline() async throws {
        let service = fakeSettingsService()
        let token = try SettingsFixtures.makeToken()
        let model = makeModel(
            service: service,
            state: .content(
                SettingsAgentsContent(tokens: [token], mcpEndpoint: endpoint),
                isStale: false
            )
        )
        model.requestRevoke(token)
        service.deleteAccessTokenResult = .failure(APIError(code: .notFound, message: "No"))
        let failed = await model.confirmRevoke()
        #expect(!failed)
        #expect(model.revokeError == .api(.notFound))
        #expect(model.tokens == [token])

        model.requestRevoke(token)
        service.deleteAccessTokenResult = .offline
        let offline = await model.confirmRevoke()
        #expect(!offline)
        #expect(model.revokeError == .offline)
        #expect(model.tokens == [token])

        let noPending = await model.confirmRevoke()
        #expect(!noPending)
    }

    @Test func dismissNoticeClearsIt() async throws {
        let service = fakeSettingsService()
        let token = try SettingsFixtures.makeToken(name: "Agent")
        service.createAccessTokenResult = .success(
            try SettingsFixtures.makeTokenResponse(token: token)
        )
        let model = makeModel(service: service, state: .empty)
        model.beginCreateToken()
        model.setTokenName("Agent")
        _ = await model.createToken()
        #expect(model.notice != nil)
        model.dismissNotice()
        #expect(model.notice == nil)
    }
}
