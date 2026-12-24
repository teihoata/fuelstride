import Foundation

/// Cached-first, then fresh access to coach threads and proposals, plus the
/// streamed coach reply.
public struct CoachRepository: Sendable {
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
        self.loader = RepositoryLoader(cache: cache, now: now, hasConnection: api.hasConnection)
    }

    public func threads(
        query: PaginationQuery = PaginationQuery()
    ) -> AsyncStream<Loadable<CoachThreadListResponse>> {
        loader.stream(
            key: cacheKey("coach.threads", query: query),
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.listCoachThreads(query: query)
            }
        )
    }

    public func thread(id: String) -> AsyncStream<Loadable<CoachThreadDetail>> {
        loader.stream(
            key: "coach.thread.\(id)",
            isEmpty: { $0.messages.isEmpty },
            fetch: { [api] in
                await api.getCoachThread(id: id)
            }
        )
    }

    public func proposals(
        query: ProposalListQuery = ProposalListQuery()
    ) -> AsyncStream<Loadable<ProposalListResponse>> {
        loader.stream(
            key: cacheKey("coach.proposals", query: query),
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.listProposals(query: query)
            }
        )
    }

    public func createThread(_ body: CoachThreadCreateBody) async -> APIResult<CoachThread> {
        await api.createCoachThread(body)
    }

    public func sendMessage(
        threadId: String,
        content: String
    ) -> AsyncThrowingStream<CoachStreamEvent, Error> {
        api.streamCoachMessage(threadId: threadId, content: content)
    }

    public func acceptProposal(id: String) async -> APIResult<Proposal> {
        await api.acceptProposal(id: id)
    }

    public func rejectProposal(
        id: String,
        body: RejectProposalBody = RejectProposalBody()
    ) async -> APIResult<Proposal> {
        await api.rejectProposal(id: id, body: body)
    }
}
