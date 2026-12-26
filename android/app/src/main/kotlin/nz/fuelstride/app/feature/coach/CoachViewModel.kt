@file:Suppress(
    "ReturnCount",
    "TooManyFunctions",
    "LargeClass",
    "LongMethod",
    "CyclomaticComplexMethod",
    "NestedBlockDepth",
    "SwallowedException"
)

package nz.fuelstride.app.feature.coach

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.takeWhile
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.CoachThreadCreateBody
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalKind
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.ToolActivityStatus
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable

private const val DEFAULT_RECONNECT_DELAY_MS: Long = 600L
private const val DEFAULT_MAX_RECONNECTS: Int = 1
private const val PENDING_PROPOSALS_ID: String = "pending-proposals"

// Matches the error event the core ApiClient emits when the SSE connection drops mid-stream.
private const val INTERRUPTED_STREAM_MESSAGE: String = "The coach reply was interrupted"

private sealed interface StreamOutcome {
    data object Completed : StreamOutcome

    data object Gated : StreamOutcome

    data object EndedEarly : StreamOutcome

    data class Retryable(val message: String) : StreamOutcome

    data class Failed(val message: String) : StreamOutcome
}

/**
 * Drives the Coach screen: history, streamed replies with reconnect, tool activity, proposals
 * and the AI-off gates.
 */
internal class CoachViewModel(
    private val service: CoachServicing,
    private val maxReconnects: Int = DEFAULT_MAX_RECONNECTS,
    private val reconnectDelayMs: Long = DEFAULT_RECONNECT_DELAY_MS,
    private val sleep: suspend (Long) -> Unit = { delay(it) },
    private val idGenerator: () -> String = { UUID.randomUUID().toString() }
) : ViewModel() {
    private val mutableState = MutableStateFlow(CoachUiState())
    val state: StateFlow<CoachUiState> = mutableState.asStateFlow()
    private var hasStarted: Boolean = false

    init {
        viewModelScope.launch { service.planChanges().collect { if (hasStarted) refresh() } }
    }

    fun onInputChange(value: String) {
        update { it.copy(input = value) }
    }

    suspend fun start() {
        if (hasStarted) return
        hasStarted = true
        load()
    }

    suspend fun refresh() {
        hasStarted = true
        load()
    }

    suspend fun send() {
        val current = state.value
        val content = current.trimmedInput
        if (content.isEmpty() || current.isSending || !current.isComposing) return
        update { it.copy(composerError = null, isSending = true) }
        var threadId = state.value.threadId
        if (threadId == null) {
            if (!ensureThread()) return
            threadId = state.value.threadId
        }
        if (threadId == null) {
            update {
                it.copy(isSending = false, composerError = CoachCopy.CREATE_CONVERSATION_ERROR)
            }
            return
        }
        val userId = "local-user-${idGenerator()}"
        val assistantId = "local-assistant-${idGenerator()}"
        update { s ->
            s.copy(
                input = "",
                screen = CoachScreenState.Content,
                isSending = true,
                isReconnecting = false,
                messages = s.messages +
                    CoachMessageItem(id = userId, role = CoachMessageRole.USER, text = content) +
                    CoachMessageItem(
                        id = assistantId,
                        role = CoachMessageRole.ASSISTANT,
                        text = "",
                        isStreaming = true
                    )
            )
        }
        streamReply(threadId, content, assistantId)
    }

    suspend fun retry(messageId: String) {
        val current = state.value
        val threadId = current.threadId
        if (current.isSending || threadId == null) return
        val index = current.messages.indexOfFirst { it.id == messageId }
        if (index < 0) return
        val userMessage = current.messages.subList(0, index).lastOrNull {
            it.role == CoachMessageRole.USER
        } ?: return
        update { s ->
            s.copy(
                isSending = true,
                messages = s.messages.map { message ->
                    if (message.id == messageId) {
                        message.copy(
                            text = "",
                            toolActivities = emptyList(),
                            errorMessage = null,
                            canRetry = false,
                            isStreaming = true
                        )
                    } else {
                        message
                    }
                }
            )
        }
        streamReply(threadId, userMessage.text, messageId)
    }

    suspend fun acceptProposal(id: String) {
        respondToProposal(id, accept = true)
    }

    suspend fun rejectProposal(id: String) {
        respondToProposal(id, accept = false)
    }

    private suspend fun load() {
        update {
            it.copy(
                screen = CoachScreenState.Loading,
                composerError = null,
                isSending = false,
                isReconnecting = false
            )
        }
        if (!consentAllowsChat()) return
        loadThreads()
    }

    private suspend fun consentAllowsChat(): Boolean = when (val consentState = service.consent().terminal()) {
        is Loadable.Content -> {
            if (consentState.data.aiProcessing) {
                true
            } else {
                showGate(CoachScreenState.NoConsent)
                false
            }
        }

        is Loadable.Empty -> {
            showGate(CoachScreenState.NoConsent)
            false
        }

        is Loadable.Error -> {
            if (handleGate(consentState)) {
                false
            } else {
                showLoadError(consentState)
                false
            }
        }

        Loadable.Loading -> {
            update {
                it.copy(screen = CoachScreenState.Error(CoachLoadError.Message(CoachCopy.CONSENT_CHECK_ERROR)))
            }
            false
        }
    }

    private suspend fun loadThreads() {
        var loadedThread: Boolean = false
        var stale: Boolean = false
        var loadError: Loadable.Error? = null
        var stopped: Boolean = false
        service.threads().collect { threadState ->
            if (stopped) return@collect
            when (threadState) {
                is Loadable.Loading -> Unit

                is Loadable.Content -> {
                    loadError = null
                    stale = threadState.isStale
                    val first = threadState.data.items.firstOrNull()
                    if (first != null) {
                        loadedThread = true
                        update { it.copy(threadId = first.id) }
                        if (!loadThread(first.id)) stopped = true
                    } else {
                        loadedThread = false
                        update { it.copy(threadId = null, messages = emptyList()) }
                    }
                }

                is Loadable.Empty -> {
                    loadError = null
                    loadedThread = false
                    stale = false
                    update { it.copy(threadId = null, messages = emptyList()) }
                }

                is Loadable.Error -> loadError = threadState
            }
        }
        if (stopped) return
        val failure = loadError
        if (failure != null) {
            if (handleGate(failure)) return
            showLoadError(failure)
            return
        }
        update { it.copy(isStale = stale) }
        if (loadedThread) {
            if (!loadPendingProposals()) {
                update { it.copy(screen = CoachScreenState.Content) }
            }
        } else {
            update { it.copy(messages = emptyList(), screen = CoachScreenState.Empty) }
        }
    }

    @Suppress("ReturnCount")
    private suspend fun loadThread(id: String): Boolean {
        var failure: Loadable.Error? = null
        service.thread(id).collect { threadState ->
            when (threadState) {
                is Loadable.Loading -> Unit

                is Loadable.Content -> {
                    failure = null
                    update {
                        it.copy(
                            isStale = threadState.isStale,
                            messages = threadState.data.messages.map(CoachMessageItem::from)
                        )
                    }
                }

                is Loadable.Empty -> {
                    failure = null
                    update { it.copy(messages = emptyList()) }
                }

                is Loadable.Error -> failure = threadState
            }
        }
        val error = failure ?: return true
        if (handleGate(error)) return false
        showLoadError(error)
        return false
    }

    private suspend fun loadPendingProposals(): Boolean =
        when (val proposalsState = service.pendingProposals().terminal()) {
            is Loadable.Content -> {
                val existing = state.value.messages.flatMap { message ->
                    message.proposals.map { it.proposal.id }
                }.toSet()
                val cards = proposalsState.data.items
                    .filter { it.id !in existing }
                    .map { CoachProposalItem(proposal = it) }
                if (cards.isNotEmpty()) {
                    update {
                        it.copy(
                            messages = it.messages + CoachMessageItem(
                                id = PENDING_PROPOSALS_ID,
                                role = CoachMessageRole.ASSISTANT,
                                text = "",
                                proposals = cards
                            )
                        )
                    }
                }
                false
            }

            is Loadable.Error -> handleGate(proposalsState)

            Loadable.Empty, Loadable.Loading -> false
        }

    private suspend fun ensureThread(): Boolean = when (val result = service.createThread(CoachThreadCreateBody())) {
        is ApiResult.Success -> {
            update { it.copy(threadId = result.data.id, isStale = false) }
            true
        }

        is ApiResult.Error -> {
            if (applyGate(result.code)) {
                false
            } else {
                update {
                    it.copy(
                        isSending = false,
                        composerError = result.message.ifEmpty { CoachCopy.CREATE_CONVERSATION_ERROR }
                    )
                }
                false
            }
        }

        ApiResult.Offline -> {
            update { it.copy(isSending = false, composerError = CoachCopy.OFFLINE_SEND_ERROR) }
            false
        }
    }

    private suspend fun respondToProposal(id: String, accept: Boolean) {
        val busy = state.value.messages.any { message ->
            message.proposals.any { it.proposal.id == id && it.isBusy }
        }
        if (busy) return
        updateProposalCard(id) { it.copy(isBusy = true, errorMessage = null) }
        val result = if (accept) service.acceptProposal(id) else service.rejectProposal(id)
        when (result) {
            is ApiResult.Success -> updateProposalCard(id) {
                it.copy(proposal = result.data, isBusy = false, errorMessage = null)
            }

            is ApiResult.Error -> {
                if (applyGate(result.code)) {
                    updateProposalCard(id) { it.copy(isBusy = false) }
                    return
                }
                val message = result.message.ifEmpty { CoachCopy.PROPOSAL_ERROR }
                updateProposalCard(id) { it.copy(isBusy = false, errorMessage = message) }
            }

            ApiResult.Offline -> updateProposalCard(id) {
                it.copy(isBusy = false, errorMessage = CoachCopy.OFFLINE_PROPOSAL_ERROR)
            }
        }
    }

    private fun updateProposalCard(id: String, transform: (CoachProposalItem) -> CoachProposalItem) {
        update { current ->
            current.copy(
                messages = current.messages.map { message ->
                    if (message.proposals.none { it.proposal.id == id }) {
                        message
                    } else {
                        message.copy(
                            proposals = message.proposals.map { item ->
                                if (item.proposal.id == id) transform(item) else item
                            }
                        )
                    }
                }
            )
        }
    }

    @Suppress("LongMethod")
    private suspend fun streamReply(threadId: String, content: String, assistantId: String) {
        var reconnects = 0
        try {
            while (true) {
                update { it.copy(isReconnecting = false) }
                when (val outcome = consumeOnce(threadId, content, assistantId)) {
                    StreamOutcome.Completed, StreamOutcome.Gated -> {
                        finishSend()
                        return
                    }

                    is StreamOutcome.Failed -> {
                        failDraft(assistantId, outcome.message)
                        finishSend()
                        return
                    }

                    StreamOutcome.EndedEarly -> {
                        if (!canReconnect(reconnects)) {
                            failDraft(assistantId, CoachCopy.STOPPED_REPLYING_ERROR)
                            finishSend()
                            return
                        }
                        reconnects += 1
                        prepareReconnect(assistantId)
                    }

                    is StreamOutcome.Retryable -> {
                        if (!canReconnect(reconnects)) {
                            failDraft(assistantId, outcome.message)
                            finishSend()
                            return
                        }
                        reconnects += 1
                        prepareReconnect(assistantId)
                    }
                }
            }
        } catch (e: CancellationException) {
            failDraft(assistantId, CoachCopy.INTERRUPTED_ERROR)
            finishSend()
            throw e
        }
    }

    private fun canReconnect(reconnects: Int): Boolean = reconnects < maxReconnects

    @Suppress("LongMethod")
    private suspend fun consumeOnce(threadId: String, content: String, assistantId: String): StreamOutcome {
        val result = try {
            service.sendMessage(threadId, content)
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            return StreamOutcome.Retryable(CoachCopy.OFFLINE_REPLY_ERROR)
        }
        when (result) {
            ApiResult.Offline -> return StreamOutcome.Retryable(CoachCopy.OFFLINE_REPLY_ERROR)

            is ApiResult.Error -> {
                if (applyGate(result.code)) return StreamOutcome.Gated
                val message = result.message.ifEmpty { CoachCopy.REPLY_ERROR }
                return if (shouldReconnect(result.code)) {
                    StreamOutcome.Retryable(message)
                } else {
                    StreamOutcome.Failed(message)
                }
            }

            is ApiResult.Success -> Unit
        }
        val flow = result.data
        var outcome: StreamOutcome? = null
        try {
            flow.takeWhile { event ->
                when (event) {
                    is CoachStreamEvent.TextDelta -> {
                        appendText(event.delta, assistantId)
                        true
                    }

                    is CoachStreamEvent.ToolActivity -> {
                        applyToolActivity(event.tool, event.status, event.summary, assistantId)
                        true
                    }

                    is CoachStreamEvent.ProposalEvent -> {
                        applyProposal(event.proposal, assistantId)
                        true
                    }

                    is CoachStreamEvent.Done -> {
                        finishDraft(assistantId)
                        outcome = StreamOutcome.Completed
                        false
                    }

                    is CoachStreamEvent.ErrorEvent -> {
                        val errorCode = event.error.code
                        val message = event.error.message.ifEmpty { CoachCopy.REPLY_ERROR }
                        outcome = when {
                            applyGate(errorCode) -> StreamOutcome.Gated
                            isInterruptedStreamError(errorCode, message) -> StreamOutcome.Retryable(message)
                            else -> StreamOutcome.Failed(message)
                        }
                        false
                    }
                }
            }.collect { }
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            return StreamOutcome.Retryable(CoachCopy.OFFLINE_REPLY_ERROR)
        }
        return outcome ?: StreamOutcome.EndedEarly
    }

    private fun applyGate(code: ErrorCode): Boolean = when (code) {
        ErrorCode.CONSENT_REQUIRED -> {
            showGate(CoachScreenState.NoConsent)
            true
        }

        ErrorCode.FEATURE_UNAVAILABLE -> {
            showGate(CoachScreenState.ServerUnavailable)
            true
        }

        else -> false
    }

    private fun handleGate(error: Loadable.Error): Boolean {
        val code = error.code
        return code != null && applyGate(code)
    }

    private fun shouldReconnect(code: ErrorCode): Boolean =
        code == ErrorCode.UPSTREAM_ERROR || code == ErrorCode.INTERNAL_ERROR

    private fun isInterruptedStreamError(code: ErrorCode, message: String): Boolean =
        code == ErrorCode.INTERNAL_ERROR && message == INTERRUPTED_STREAM_MESSAGE

    private fun showGate(screen: CoachScreenState) {
        update { current ->
            current.copy(
                screen = screen,
                isSending = false,
                isReconnecting = false,
                messages = current.messages.map { message ->
                    if (message.isStreaming) message.copy(isStreaming = false) else message
                }
            )
        }
    }

    private fun showLoadError(error: Loadable.Error) {
        update {
            it.copy(
                screen = CoachScreenState.Error(coachLoadError(error)),
                isSending = false,
                isReconnecting = false
            )
        }
    }

    private fun appendText(delta: String, assistantId: String) {
        update { current ->
            current.copy(
                messages = current.messages.map { message ->
                    if (message.id == assistantId) message.copy(text = message.text + delta) else message
                }
            )
        }
    }

    private fun applyToolActivity(tool: String, status: ToolActivityStatus, summary: String?, assistantId: String) {
        update { current ->
            current.copy(
                messages = current.messages.map { message ->
                    if (message.id != assistantId) {
                        message
                    } else {
                        message.copy(
                            toolActivities = updatedActivities(message.toolActivities, tool, status, summary)
                        )
                    }
                }
            )
        }
    }

    private fun updatedActivities(
        activities: List<CoachToolActivity>,
        tool: String,
        status: ToolActivityStatus,
        summary: String?
    ): List<CoachToolActivity> {
        val startedIndex = activities.indexOfLast {
            it.tool == tool && it.status == ToolActivityStatus.STARTED
        }
        if (startedIndex >= 0) {
            val existing = activities[startedIndex]
            val updated = existing.copy(
                status = status,
                label = toolLabel(tool, summary, existing.label)
            )
            return activities.toMutableList().also { it[startedIndex] = updated }
        }
        val added = CoachToolActivity(
            id = "$tool-${activities.size}",
            tool = tool,
            label = toolLabel(tool, summary, null),
            status = status
        )
        return activities + added
    }

    private fun applyProposal(proposal: Proposal, assistantId: String) {
        val exists = state.value.messages.any { message ->
            message.proposals.any { it.proposal.id == proposal.id }
        }
        if (exists) {
            update { current ->
                current.copy(
                    messages = current.messages.map { message ->
                        if (message.proposals.none { it.proposal.id == proposal.id }) {
                            message
                        } else {
                            message.copy(
                                proposals = message.proposals.map { item ->
                                    if (item.proposal.id == proposal.id) {
                                        item.copy(proposal = proposal)
                                    } else {
                                        item
                                    }
                                }
                            )
                        }
                    }
                )
            }
            return
        }
        update { current ->
            current.copy(
                messages = current.messages.map { message ->
                    if (message.id == assistantId) {
                        message.copy(proposals = message.proposals + CoachProposalItem(proposal))
                    } else {
                        message
                    }
                }
            )
        }
    }

    private suspend fun prepareReconnect(assistantId: String) {
        update { current ->
            current.copy(
                isReconnecting = true,
                messages = current.messages.map { message ->
                    if (message.id == assistantId) {
                        message.copy(
                            text = "",
                            toolActivities = emptyList(),
                            errorMessage = null,
                            canRetry = false,
                            isStreaming = true
                        )
                    } else {
                        message
                    }
                }
            )
        }
        sleep(reconnectDelayMs)
    }

    private fun finishDraft(assistantId: String) {
        update { current ->
            current.copy(
                messages = current.messages.map { message ->
                    if (message.id == assistantId) {
                        message.copy(isStreaming = false, errorMessage = null, canRetry = false)
                    } else {
                        message
                    }
                }
            )
        }
    }

    private fun failDraft(assistantId: String, message: String) {
        update { current ->
            current.copy(
                messages = current.messages.map { item ->
                    if (item.id == assistantId) {
                        item.copy(isStreaming = false, errorMessage = message, canRetry = true)
                    } else {
                        item
                    }
                }
            )
        }
    }

    private fun finishSend() {
        update { current ->
            current.copy(
                isSending = false,
                isReconnecting = false,
                messages = current.messages.map { message ->
                    if (message.isStreaming) message.copy(isStreaming = false) else message
                }
            )
        }
    }

    private fun update(transform: (CoachUiState) -> CoachUiState) {
        mutableState.value = transform(mutableState.value)
    }

    private suspend fun <T> Flow<Loadable<T>>.terminal(): Loadable<T> {
        var last: Loadable<T> = Loadable.Loading
        collect { last = it }
        return last
    }

    private fun toolLabel(tool: String, summary: String?, current: String?): String {
        if (!summary.isNullOrBlank()) return summary
        if (!current.isNullOrEmpty()) return current
        knownToolLabels[tool]?.let { return it }
        val words = tool.replace('_', ' ')
        return if (words.isEmpty()) "Checking your data" else "Checking $words"
    }

    private companion object {
        val knownToolLabels: Map<String, String> = mapOf(
            "get_profile_and_goal" to "Reading your profile and goal",
            "get_training_summary" to "Looking at your recent training",
            "list_workouts" to "Looking at your workouts",
            "get_recovery_trend" to "Looking at your recovery",
            "get_active_plan" to "Reading your active plan",
            "get_nutrition_targets" to "Checking your nutrition targets",
            "get_meal_plan" to "Reading your meal plan",
            "get_grocery_list" to "Reading your grocery list",
            "get_pantry" to "Checking your pantry",
            "propose_plan_adjustment" to "Drafting a plan change",
            "propose_meal_swap" to "Drafting a meal swap",
            "propose_grocery_change" to "Drafting a grocery change"
        )
    }
}

internal fun proposalKindTitle(kind: ProposalKind): String = when (kind) {
    ProposalKind.TRAINING_PLAN -> CoachCopy.TRAINING_PLAN
    ProposalKind.MEAL_PLAN -> CoachCopy.MEAL_PLAN
    ProposalKind.GROCERY_LIST -> CoachCopy.GROCERY_LIST
    ProposalKind.PLAN_ADJUSTMENT -> CoachCopy.PLAN_CHANGE
}

internal fun proposalStatusTitle(status: ProposalStatus): String = when (status) {
    ProposalStatus.PENDING -> ""
    ProposalStatus.ACCEPTED -> CoachCopy.ACCEPTED
    ProposalStatus.REJECTED -> CoachCopy.REJECTED
}
