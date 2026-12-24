import Foundation

/// Cached-first, then fresh access to the account area.
public struct AccountRepository: Sendable {
    let api: APIClient
    let cache: any CacheStore
    let loader: RepositoryLoader
    let now: @Sendable () -> Date

    public init(
        api: APIClient,
        cache: any CacheStore,
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.api = api
        self.cache = cache
        self.loader = RepositoryLoader(cache: cache, now: now, hasConnection: api.hasConnection)
        self.now = now
    }

    public func me() -> AsyncStream<Loadable<MeResponse>> {
        loader.stream(key: "account.me") { [api] in await api.getMe() }
    }

    public func consent() -> AsyncStream<Loadable<Consent>> {
        loader.stream(key: "account.consent") { [api] in await api.getConsent() }
    }

    /// The account as last saved on this phone.
    public func savedMe() async -> MeResponse? {
        guard let entry = try? await cache.entry(forKey: "account.me") else { return nil }
        return try? JSONDecoder().decode(MeResponse.self, from: entry.data)
    }

    /// The account from the server, never from the cache.
    public func freshMe() async -> APIResult<MeResponse> {
        await remember(api.getMe())
    }

    public func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        await remember(api.updateMe(body))
    }

    /// Caches an answer, so that offline screens show what was last saved.
    private func remember(_ result: APIResult<MeResponse>) async -> APIResult<MeResponse> {
        if case .success(let response) = result, let data = try? JSONEncoder().encode(response) {
            try? await cache.set(CachedEntry(data: data, fetchedAt: now()), forKey: "account.me")
        }
        return result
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

extension AccountRepository: MealPreferencesServicing {}
