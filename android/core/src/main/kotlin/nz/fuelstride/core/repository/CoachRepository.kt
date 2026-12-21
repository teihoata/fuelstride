package nz.fuelstride.core.repository

import kotlinx.coroutines.flow.Flow
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.model.AcceptProposalRequest
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.CoachThread
import nz.fuelstride.core.model.CoachThreadCreateBody
import nz.fuelstride.core.model.CoachThreadDetail
import nz.fuelstride.core.model.CoachThreadListResponse
import nz.fuelstride.core.model.CoachThreadParams
import nz.fuelstride.core.model.CreateCoachThreadRequest
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GetCoachThreadRequest
import nz.fuelstride.core.model.ListCoachThreadsRequest
import nz.fuelstride.core.model.ListProposalsRequest
import nz.fuelstride.core.model.PaginationQuery
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalListQuery
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalParams
import nz.fuelstride.core.model.RejectProposalBody
import nz.fuelstride.core.model.RejectProposalRequest
import nz.fuelstride.core.model.SendCoachMessageRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult

/** Coach threads, streamed replies and proposals. */
public class CoachRepository(
    private val api: ApiClient,
    private val cache: ResponseCache,
    private val outbox: Outbox,
    private val clock: () -> Long = System::currentTimeMillis
) {
    public fun threads(query: PaginationQuery = PaginationQuery()): Flow<Loadable<CoachThreadListResponse>> =
        CachedRead(
            cache = cache,
            cacheKey = "coach:threads:${query.cursor ?: ""}:${query.limit ?: ""}",
            area = AREA,
            serializer = CoachThreadListResponse.serializer(),
            clock = clock,
            fetch = { api.listCoachThreads(ListCoachThreadsRequest(query)) }
        ).observe()

    public fun thread(id: String): Flow<Loadable<CoachThreadDetail>> = CachedRead(
        cache = cache,
        cacheKey = "coach:thread:$id",
        area = AREA,
        serializer = CoachThreadDetail.serializer(),
        clock = clock,
        fetch = { api.getCoachThread(GetCoachThreadRequest(CoachThreadParams(id))) }
    ).observe()

    public fun proposals(query: ProposalListQuery = ProposalListQuery()): Flow<Loadable<ProposalListResponse>> {
        val key = "coach:proposals:${query.kind?.name ?: ""}:${query.status?.name ?: ""}:" +
            "${query.limit ?: ""}:${query.cursor ?: ""}"
        return CachedRead(
            cache = cache,
            cacheKey = key,
            area = AREA,
            serializer = ProposalListResponse.serializer(),
            clock = clock,
            fetch = { api.listProposals(ListProposalsRequest(query)) }
        ).observe()
    }

    public suspend fun createThread(request: CreateCoachThreadRequest): ApiResult<CoachThread> {
        val result = api.createCoachThread(request)
        if (result is ApiResult.Offline) {
            outbox.enqueue(
                area = AREA,
                operation = "create-coach-thread",
                method = "POST",
                path = "/v1/coach/threads",
                body = FuelstrideJson.encodeToString(CoachThreadCreateBody.serializer(), request.body)
            )
        }
        return result
    }

    public suspend fun sendMessage(request: SendCoachMessageRequest): ApiResult<Flow<CoachStreamEvent>> =
        api.sendCoachMessage(request)

    public suspend fun acceptProposal(request: AcceptProposalRequest): ApiResult<Proposal> {
        val result = api.acceptProposal(request)
        if (result is ApiResult.Offline) {
            outbox.enqueue(
                area = AREA,
                operation = "accept-proposal",
                method = "POST",
                path = "/v1/proposals/${request.params.id}/accept"
            )
        }
        return result
    }

    public suspend fun rejectProposal(request: RejectProposalRequest): ApiResult<Proposal> {
        val result = api.rejectProposal(request)
        if (result is ApiResult.Offline) {
            outbox.enqueue(
                area = AREA,
                operation = "reject-proposal",
                method = "POST",
                path = "/v1/proposals/${request.params.id}/reject",
                body = FuelstrideJson.encodeToString(RejectProposalBody.serializer(), request.body)
            )
        }
        return result
    }

    public suspend fun acceptProposal(proposalId: String): ApiResult<Proposal> =
        acceptProposal(AcceptProposalRequest(ProposalParams(proposalId)))

    public suspend fun rejectProposal(proposalId: String): ApiResult<Proposal> =
        rejectProposal(RejectProposalRequest(ProposalParams(proposalId), RejectProposalBody()))

    private companion object {
        private const val AREA = "coach"
    }
}
