package nz.fuelstride.app.feature.coach

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.serialization.json.JsonObject
import nz.fuelstride.core.model.CoachMessage
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.CoachThread
import nz.fuelstride.core.model.CoachThreadCreateBody
import nz.fuelstride.core.model.CoachThreadDetail
import nz.fuelstride.core.model.CoachThreadListResponse
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalCreator
import nz.fuelstride.core.model.ProposalKind
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable

internal data class SentMessage(val threadId: String, val content: String)

internal sealed interface StreamScript {
    data class Events(val events: List<CoachStreamEvent>, val failure: Throwable? = null) : StreamScript

    data class FromFlow(val factory: () -> Flow<CoachStreamEvent>) : StreamScript

    data object Offline : StreamScript

    data class ApiError(val code: ErrorCode, val message: String) : StreamScript
}

internal class FakeCoachService : CoachServicing {
    var consentStates: List<Loadable<Consent>> = emptyList()
    var threadStates: List<Loadable<CoachThreadListResponse>> = emptyList()
    var selectedThreadStates: List<Loadable<CoachThreadDetail>> = emptyList()
    var proposalStates: List<Loadable<ProposalListResponse>> = emptyList()
    var createThreadResult: ApiResult<CoachThread> = ApiResult.Offline
    var createThreadGate: CompletableDeferred<Unit>? = null
    var acceptResult: ApiResult<Proposal> = ApiResult.Offline
    var rejectResult: ApiResult<Proposal> = ApiResult.Offline
    val streamScripts: ArrayDeque<StreamScript> = ArrayDeque()

    var threadsCallCount: Int = 0
    var createThreadCallCount: Int = 0
    var streamCallCount: Int = 0
    val sentMessages: MutableList<SentMessage> = mutableListOf()
    val acceptedIds: MutableList<String> = mutableListOf()
    val rejectedIds: MutableList<String> = mutableListOf()

    fun enqueueStream(script: StreamScript) {
        streamScripts.addLast(script)
    }

    override fun consent(): Flow<Loadable<Consent>> = flowOfStates(consentStates)

    override fun threads(): Flow<Loadable<CoachThreadListResponse>> {
        threadsCallCount += 1
        return flowOfStates(threadStates)
    }

    override fun thread(id: String): Flow<Loadable<CoachThreadDetail>> = flowOfStates(selectedThreadStates)

    override fun pendingProposals(): Flow<Loadable<ProposalListResponse>> = flowOfStates(proposalStates)

    override suspend fun createThread(body: CoachThreadCreateBody): ApiResult<CoachThread> {
        createThreadCallCount += 1
        createThreadGate?.await()
        return createThreadResult
    }

    override suspend fun sendMessage(threadId: String, content: String): ApiResult<Flow<CoachStreamEvent>> {
        streamCallCount += 1
        sentMessages += SentMessage(threadId, content)
        val script = streamScripts.removeFirstOrNull()
            ?: StreamScript.Events(listOf(CoachStreamEvent.Done("m-default")))
        return when (script) {
            StreamScript.Offline -> ApiResult.Offline

            is StreamScript.ApiError -> ApiResult.Error(script.code, script.message)

            is StreamScript.Events -> ApiResult.Success(
                flow {
                    script.events.forEach { emit(it) }
                    script.failure?.let { throw it }
                }
            )

            is StreamScript.FromFlow -> ApiResult.Success(script.factory())
        }
    }

    override suspend fun acceptProposal(id: String): ApiResult<Proposal> {
        acceptedIds += id
        return acceptResult
    }

    override suspend fun rejectProposal(id: String): ApiResult<Proposal> {
        rejectedIds += id
        return rejectResult
    }
}

internal fun <T> flowOfStates(states: List<Loadable<T>>): Flow<Loadable<T>> = flow {
    states.forEach { emit(it) }
}

internal fun makeModel(service: FakeCoachService, maxReconnects: Int = 1): CoachViewModel {
    var nextId = 0
    return CoachViewModel(
        service = service,
        maxReconnects = maxReconnects,
        sleep = {},
        idGenerator = { "id-${++nextId}" }
    )
}

internal fun makeConsent(aiProcessing: Boolean = true): Consent = Consent(
    userId = "u1",
    aiProcessing = aiProcessing,
    aiSources = listOf(SourceId.MANUAL),
    grantedAt = "2026-12-01T08:05:00Z"
)

internal fun makeThread(id: String = "t1", title: String = "Half marathon block"): CoachThread = CoachThread(
    id = id,
    userId = "u1",
    title = title,
    createdAt = "2026-12-18T08:00:00Z",
    updatedAt = "2026-12-20T09:30:00Z"
)

internal fun makeThreadPage(threads: List<CoachThread>): CoachThreadListResponse =
    CoachThreadListResponse(items = threads, nextCursor = null)

internal data class TestMessage(val id: String, val role: CoachMessageRole, val content: String)

internal fun makeThreadDetail(id: String = "t1", messages: List<TestMessage>): CoachThreadDetail = CoachThreadDetail(
    id = id,
    userId = "u1",
    title = "Half marathon block",
    createdAt = "2026-12-18T08:00:00Z",
    updatedAt = "2026-12-20T09:30:00Z",
    messages = messages.map { message ->
        CoachMessage(
            id = message.id,
            threadId = id,
            role = message.role,
            content = message.content,
            createdAt = "2026-12-20T09:30:00Z"
        )
    }
)

internal fun makeProposal(
    id: String = "p1",
    status: ProposalStatus = ProposalStatus.PENDING,
    summary: String = "A four-week threshold block with a cutback week.",
    kind: ProposalKind = ProposalKind.TRAINING_PLAN
): Proposal = Proposal(
    id = id,
    userId = "u1",
    kind = kind,
    payload = JsonObject(emptyMap()),
    summary = summary,
    status = status,
    createdBy = ProposalCreator.COACH
)

internal fun makeProposalPage(proposals: List<Proposal>): ProposalListResponse =
    ProposalListResponse(items = proposals, nextCursor = null)

internal suspend fun makeLoadedConversationModel(
    service: FakeCoachService,
    messages: List<TestMessage> = listOf(
        TestMessage("m1", CoachMessageRole.ASSISTANT, "For race week, keep the easy runs short.")
    ),
    proposals: List<Proposal> = emptyList()
): CoachViewModel {
    val thread = makeThread()
    val detail = makeThreadDetail(messages = messages)
    service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
    service.threadStates = listOf(Loadable.Content(makeThreadPage(listOf(thread)), isStale = false))
    service.selectedThreadStates = listOf(Loadable.Content(detail, isStale = false))
    service.proposalStates = listOf(Loadable.Content(makeProposalPage(proposals), isStale = false))
    val model = makeModel(service)
    model.start()
    return model
}
