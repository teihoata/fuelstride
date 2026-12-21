import Foundation

/// Cached-first, then fresh access to the account area.
public struct AccountRepository: Sendable {
    let api: APIClient
    let cache: any CacheStore
    let loader: RepositoryLoader

    public init(
        api: APIClient,
        cache: any CacheStore,
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.api = api
        self.cache = cache
        self.loader = RepositoryLoader(cache: cache, now: now)
    }

    public func me() -> AsyncStream<Loadable<MeResponse>> {
        loader.stream(key: "account.me") { [api] in await api.getMe() }
    }

    public func consent() -> AsyncStream<Loadable<Consent>> {
        loader.stream(key: "account.consent") { [api] in await api.getConsent() }
    }

    public func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        await api.updateMe(body)
    }

    public func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent> {
        await api.updateConsent(body)
    }

    public func exportAccount() async -> APIResult<AccountExportResponse> {
        await api.exportAccount()
    }

    public func deleteAccount() async -> APIResult<EmptyResponse> {
        await api.deleteAccount()
    }
}
