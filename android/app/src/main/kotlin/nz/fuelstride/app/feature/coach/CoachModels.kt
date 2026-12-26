package nz.fuelstride.app.feature.coach

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import nz.fuelstride.core.model.CoachMessage
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.CoachThread
import nz.fuelstride.core.model.CoachThreadCreateBody
import nz.fuelstride.core.model.CoachThreadDetail
import nz.fuelstride.core.model.CoachThreadListResponse
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ToolActivityStatus
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

/** The load failure a Coach screen shows when there is no saved conversation. */
internal sealed interface CoachLoadError {
    data object Offline : CoachLoadError

    data class Message(val message: String) : CoachLoadError
}

/** The top-level state of the Coach screen. */
internal sealed interface CoachScreenState {
    data object Loading : CoachScreenState

    data object NoConsent : CoachScreenState

    data object ServerUnavailable : CoachScreenState

    data class Error(val error: CoachLoadError) : CoachScreenState

    data object Empty : CoachScreenState

    data object Content : CoachScreenState
}

/** One tool the coach used while composing a reply. */
internal data class CoachToolActivity(
    val id: String,
    val tool: String,
    val label: String,
    val status: ToolActivityStatus
)

/** A proposal shown inline in the conversation. */
internal data class CoachProposalItem(
    val proposal: Proposal,
    val isBusy: Boolean = false,
    val errorMessage: String? = null
)

/** One message in the visible conversation, including local stream state. */
internal data class CoachMessageItem(
    val id: String,
    val role: CoachMessageRole,
    val text: String,
    val toolActivities: List<CoachToolActivity> = emptyList(),
    val proposals: List<CoachProposalItem> = emptyList(),
    val isStreaming: Boolean = false,
    val errorMessage: String? = null,
    val canRetry: Boolean = false
) {
    companion object {
        fun from(message: CoachMessage): CoachMessageItem = CoachMessageItem(
            id = message.id,
            role = message.role,
            text = message.content
        )
    }
}

/** The state of the Coach screen. */
internal data class CoachUiState(
    val screen: CoachScreenState = CoachScreenState.Loading,
    val messages: List<CoachMessageItem> = emptyList(),
    val input: String = "",
    val isSending: Boolean = false,
    val isReconnecting: Boolean = false,
    val isStale: Boolean = false,
    val composerError: String? = null,
    val threadId: String? = null
) {
    val trimmedInput: String get() = input.trim()

    val isComposing: Boolean get() = screen == CoachScreenState.Content || screen == CoachScreenState.Empty

    val canSend: Boolean get() = trimmedInput.isNotEmpty() && !isSending && isComposing
}

/** Text shown across the Coach screen, kept in one place so the copy stays consistent. */
internal object CoachCopy {
    const val DISCLAIMER: String =
        "General guidance, not medical advice. Talk to a health professional about injury or illness."
    const val AI_OFF_TITLE: String = "AI is off"
    const val AI_OFF_MESSAGE: String =
        "Turn on AI processing in Settings › Privacy and data to chat with the coach. " +
            "Nothing is sent to AI until you allow it."
    const val AI_OFF_ACTION: String = "Check again"
    const val SERVER_OFF_TITLE: String = "Coach is switched off"
    const val SERVER_OFF_MESSAGE: String =
        "The coach isn't set up on this server yet. Ask the person running this server to " +
            "configure the AI key, or try again later."
    const val SERVER_OFF_ACTION: String = "Try again"
    const val CONNECT_AI_ACTION: String = "Connect an AI"
    const val LOAD_ERROR_TITLE: String = "Couldn't load the coach"
    const val LOAD_ERROR_OFFLINE: String =
        "You're offline. Connect to the internet to see your conversation."
    const val LOAD_ERROR_DEFAULT: String = "The coach could not load your conversation."
    const val CONSENT_CHECK_ERROR: String = "The coach could not check your AI setting. Try again."
    const val EMPTY_TITLE: String = "Ask me about your week."
    const val EMPTY_MESSAGE: String =
        "Questions about your training, recovery, meals or grocery list? " +
            "The coach reads your data and suggests changes for you to accept."
    val SUGGESTIONS: List<String> = listOf(
        "How is my training going?",
        "What should I eat before my long run?",
        "Can I move a session this week?"
    )
    const val PROPOSAL: String = "Proposal"
    const val STALE_TITLE: String = "You're offline"
    const val STALE_MESSAGE: String = "Showing your saved conversation."
    const val RECONNECTING: String = "Reconnecting…"
    const val RECONNECTING_ACCESSIBILITY: String = "Reconnecting to the coach"
    const val REPLYING: String = "Coach is replying"
    const val SEND_LABEL: String = "Send message"
    const val INPUT_LABEL: String = "Message the coach"
    const val ACCEPT: String = "Accept"
    const val REJECT: String = "Reject"
    const val SAVING: String = "Saving…"
    const val TRY_AGAIN: String = "Try again"
    const val OFFLINE_SEND_ERROR: String =
        "You're offline. Connect to the internet to send a message."
    const val OFFLINE_REPLY_ERROR: String = "You're offline. Reconnect and try again."
    const val OFFLINE_PROPOSAL_ERROR: String =
        "You're offline. Connect to the internet to respond."
    const val CREATE_CONVERSATION_ERROR: String =
        "The coach could not start a conversation. Try again."
    const val REPLY_ERROR: String = "The coach couldn't reply. Try again."
    const val STOPPED_REPLYING_ERROR: String = "The coach stopped replying. Try again."
    const val INTERRUPTED_ERROR: String = "The reply was interrupted. Try again."
    const val PROPOSAL_ERROR: String = "Couldn't update the proposal. Try again."
    const val IN_PROGRESS: String = "in progress"
    const val DONE: String = "done"
    const val TRAINING_PLAN: String = "Training plan"
    const val MEAL_PLAN: String = "Meal plan"
    const val GROCERY_LIST: String = "Grocery list"
    const val PLAN_CHANGE: String = "Plan change"
    const val ACCEPTED: String = "Accepted"
    const val REJECTED: String = "Rejected"
}

/**
 * The Coach screen's data boundary. The live implementation wraps the core repositories; tests
 * inject a fake.
 */
interface CoachServicing {
    fun consent(): Flow<Loadable<Consent>>

    fun threads(): Flow<Loadable<CoachThreadListResponse>>

    fun thread(id: String): Flow<Loadable<CoachThreadDetail>>

    fun pendingProposals(): Flow<Loadable<ProposalListResponse>>

    /** Emits after the training plan is stopped. */
    fun planChanges(): Flow<Unit> = emptyFlow()

    suspend fun createThread(body: CoachThreadCreateBody): ApiResult<CoachThread>

    suspend fun sendMessage(threadId: String, content: String): ApiResult<Flow<CoachStreamEvent>>

    suspend fun acceptProposal(id: String): ApiResult<Proposal>

    suspend fun rejectProposal(id: String): ApiResult<Proposal>
}

/** Maps the core repositories' load failures into the Coach error states. */
internal fun coachLoadError(error: Loadable.Error): CoachLoadError = when (error.kind) {
    LoadErrorKind.OFFLINE -> CoachLoadError.Offline

    LoadErrorKind.API -> CoachLoadError.Message(
        error.message?.ifEmpty { CoachCopy.LOAD_ERROR_DEFAULT }
            ?: CoachCopy.LOAD_ERROR_DEFAULT
    )
}
