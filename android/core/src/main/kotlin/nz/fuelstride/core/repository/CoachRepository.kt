package nz.fuelstride.core.repository

import java.time.Instant
import java.util.UUID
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
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.PaginationQuery
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalListQuery
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalParams
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.RejectProposalBody
import nz.fuelstride.core.model.RejectProposalRequest
import nz.fuelstride.core.model.SendCoachMessageRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult

/** Coach threads, streamed replies and proposals. */
@Suppress("TooManyFunctions")
public class CoachRepository(
    private val api: ApiClient,
    private val cache: ResponseCache,
    private val outbox: Outbox,
    private val clock: () -> Long = System::currentTimeMillis,
    private val idGenerator: () -> String = { UUID.randomUUID().toString() }
) {
    public fun threads(query: PaginationQuery = PaginationQuery()): Flow<Loadable<CoachThreadListResponse>> =
        CachedRead(
            cache = cache,
            cacheKey = threadsKey(query),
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
        val key = proposalsKey(query)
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
        when (result) {
            is ApiResult.Success -> applyNewThread(result.data)

            is ApiResult.Offline -> {
                val now = Instant.ofEpochMilli(clock()).toString()
                val local = CoachThread(
                    id = idGenerator(),
                    userId = currentUserId(),
                    title = request.body.title ?: DEFAULT_THREAD_TITLE,
                    createdAt = now,
                    updatedAt = now
                )
                applyNewThread(local)
                outbox.enqueue(
                    area = AREA,
                    operation = "create-coach-thread",
                    method = "POST",
                    path = "/v1/coach/threads",
                    body = FuelstrideJson.encodeToString(CoachThreadCreateBody.serializer(), request.body)
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    public suspend fun sendMessage(request: SendCoachMessageRequest): ApiResult<Flow<CoachStreamEvent>> =
        api.sendCoachMessage(request)

    public suspend fun acceptProposal(request: AcceptProposalRequest): ApiResult<Proposal> {
        val result = api.acceptProposal(request)
        when (result) {
            is ApiResult.Success -> patchCachedProposal(request.params.id, result.data)

            is ApiResult.Offline -> {
                patchCachedProposalStatus(request.params.id, ProposalStatus.ACCEPTED)
                outbox.enqueue(
                    area = AREA,
                    operation = "accept-proposal",
                    method = "POST",
                    path = "/v1/proposals/${request.params.id}/accept"
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    public suspend fun rejectProposal(request: RejectProposalRequest): ApiResult<Proposal> {
        val result = api.rejectProposal(request)
        when (result) {
            is ApiResult.Success -> patchCachedProposal(request.params.id, result.data)

            is ApiResult.Offline -> {
                patchCachedProposalStatus(request.params.id, ProposalStatus.REJECTED)
                outbox.enqueue(
                    area = AREA,
                    operation = "reject-proposal",
                    method = "POST",
                    path = "/v1/proposals/${request.params.id}/reject",
                    body = FuelstrideJson.encodeToString(RejectProposalBody.serializer(), request.body)
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    public suspend fun acceptProposal(proposalId: String): ApiResult<Proposal> =
        acceptProposal(AcceptProposalRequest(ProposalParams(proposalId)))

    public suspend fun rejectProposal(proposalId: String): ApiResult<Proposal> =
        rejectProposal(RejectProposalRequest(ProposalParams(proposalId), RejectProposalBody()))

    private suspend fun applyNewThread(thread: CoachThread) {
        val detail = CoachThreadDetail(
            id = thread.id,
            userId = thread.userId,
            title = thread.title,
            createdAt = thread.createdAt,
            updatedAt = thread.updatedAt,
            messages = emptyList()
        )
        cache.put("coach:thread:${thread.id}", AREA, detail, CoachThreadDetail.serializer(), clock())
        val keys = cache.keysForArea(AREA).filter { it.startsWith(THREADS_KEY_PREFIX) }
        keys.forEach { key ->
            val cached = cache.get(key, CoachThreadListResponse.serializer()) ?: return@forEach
            val updated = cached.data.copy(items = listOf(thread) + cached.data.items)
            cache.put(key, AREA, updated, CoachThreadListResponse.serializer(), clock())
        }
    }

    private suspend fun patchCachedProposal(proposalId: String, proposal: Proposal) {
        patchCachedProposals { list ->
            list.map { existing -> if (existing.id == proposalId) proposal else existing }
        }
    }

    private suspend fun patchCachedProposalStatus(proposalId: String, status: ProposalStatus) {
        patchCachedProposals { list ->
            list.map { existing ->
                if (existing.id == proposalId) existing.copy(status = status) else existing
            }
        }
    }

    private suspend fun patchCachedProposals(transform: (List<Proposal>) -> List<Proposal>) {
        val keys = cache.keysForArea(AREA).filter { it.startsWith(PROPOSALS_KEY_PREFIX) }
        keys.forEach { key ->
            val cached = cache.get(key, ProposalListResponse.serializer()) ?: return@forEach
            val updated = cached.data.copy(items = transform(cached.data.items))
            cache.put(key, AREA, updated, ProposalListResponse.serializer(), clock())
        }
    }

    private suspend fun currentUserId(): String = cache.get("account:me", MeResponse.serializer())?.data?.user?.id ?: ""

    private fun threadsKey(query: PaginationQuery): String =
        "$THREADS_KEY_PREFIX${query.cursor ?: ""}:${query.limit ?: ""}"

    private fun proposalsKey(query: ProposalListQuery): String =
        "$PROPOSALS_KEY_PREFIX${query.kind?.name ?: ""}:${query.status?.name ?: ""}:" +
            "${query.limit ?: ""}:${query.cursor ?: ""}"

    private companion object {
        private const val AREA = "coach"
        private const val THREADS_KEY_PREFIX = "coach:threads:"
        private const val PROPOSALS_KEY_PREFIX = "coach:proposals:"
        private const val DEFAULT_THREAD_TITLE = "Coach thread"
    }
}
