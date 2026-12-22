import Foundation
import FuelstrideKit

/// The live service: cached-first repositories over the session API client.
@MainActor
struct CoachLiveService: CoachEngineServicing {
    let coach: CoachRepository
    let account: AccountRepository
    let api: APIClient

    func threads() -> AsyncStream<Loadable<CoachThreadListResponse>> {
        coach.threads()
    }

    func thread(id: String) -> AsyncStream<Loadable<CoachThreadDetail>> {
        coach.thread(id: id)
    }

    func pendingProposals() -> AsyncStream<Loadable<ProposalListResponse>> {
        coach.proposals(query: ProposalListQuery(status: .pending))
    }

    func consent() -> AsyncStream<Loadable<Consent>> {
        account.consent()
    }

    func createThread(_ body: CoachThreadCreateBody) async -> APIResult<CoachThread> {
        await coach.createThread(body)
    }

    func sendMessage(threadId: String, content: String) -> AsyncThrowingStream<CoachStreamEvent, Error> {
        coach.sendMessage(threadId: threadId, content: content)
    }

    func acceptProposal(id: String) async -> APIResult<Proposal> {
        await coach.acceptProposal(id: id)
    }

    func rejectProposal(id: String) async -> APIResult<Proposal> {
        await coach.rejectProposal(id: id)
    }

    func aiSettings() async -> APIResult<AiSettingsResponse> {
        await api.getAiSettings()
    }
}

extension CoachLiveService {
    /// Builds the live service from the app's API base URL and local cache.
    @MainActor
    static func make(baseURL: URL, cache overrideCache: (any CacheStore)? = nil) -> CoachLiveService {
        let api = AppServices.apiClient(baseURL: baseURL)
        let cache: any CacheStore
        if let overrideCache {
            cache = overrideCache
        } else if let stores = AppDataStores.live() {
            cache = stores.cache
        } else {
            cache = InMemoryCacheStore()
        }
        return CoachLiveService(
            coach: CoachRepository(api: api, cache: cache),
            account: AccountRepository(api: api, cache: cache),
            api: api
        )
    }
}
