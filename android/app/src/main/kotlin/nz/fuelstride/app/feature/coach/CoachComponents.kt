@file:Suppress("LongMethod", "MagicNumber")

package nz.fuelstride.app.feature.coach

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.ToolActivityStatus
import nz.fuelstride.design.ActivityLine
import nz.fuelstride.design.Bubble
import nz.fuelstride.design.BubbleAuthor
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.ComposerBar
import nz.fuelstride.design.Eyebrow
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.FuelstrideTokens
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Ticket

/** One message in the conversation: its bubble, tool activity, proposals and any error. */
@Composable
internal fun CoachMessageBubble(
    message: CoachMessageItem,
    isReconnecting: Boolean,
    onRetry: (String) -> Unit,
    onAccept: (String) -> Unit,
    onReject: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val isUser = message.role == CoachMessageRole.USER
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        message.toolActivities.forEach { activity -> CoachToolLine(activity) }
        if (message.text.isNotEmpty()) {
            Bubble(
                text = message.text,
                author = if (isUser) BubbleAuthor.User else BubbleAuthor.Coach,
                streaming = message.isStreaming && !isReconnecting
            )
        } else if (message.isStreaming && !isReconnecting) {
            Bubble(text = CoachCopy.REPLYING, author = BubbleAuthor.Coach, streaming = true)
        }
        if (isReconnecting) {
            ActivityLine(
                label = CoachCopy.RECONNECTING,
                symbol = FuelstrideSymbols.Refresh,
                description = CoachCopy.RECONNECTING_ACCESSIBILITY
            )
        }
        message.proposals.forEach { item ->
            CoachProposalCard(
                item = item,
                onAccept = { onAccept(item.proposal.id) },
                onReject = { onReject(item.proposal.id) }
            )
        }
        val error = message.errorMessage
        if (error != null) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(text = error, role = TextRole.BodyMedium, colorRole = Role.Error)
                if (message.canRetry) {
                    Button(
                        text = CoachCopy.TRY_AGAIN,
                        onClick = { onRetry(message.id) },
                        style = ButtonStyle.Tonal
                    )
                }
            }
        }
    }
}

@Composable
private fun CoachToolLine(activity: CoachToolActivity) {
    val started = activity.status == ToolActivityStatus.STARTED
    val state = if (started) CoachCopy.IN_PROGRESS else CoachCopy.DONE
    ActivityLine(
        label = activity.label,
        symbol = if (started) FuelstrideSymbols.Timer else FuelstrideSymbols.CheckCircle,
        description = "${activity.label}, $state"
    )
}

/** A proposal as a ticket in the thread, with Accept as its only filled button. */
@Composable
internal fun CoachProposalCard(
    item: CoachProposalItem,
    onAccept: () -> Unit,
    onReject: () -> Unit,
    modifier: Modifier = Modifier
) {
    val proposal = item.proposal
    val pending = proposal.status == ProposalStatus.PENDING
    Ticket(
        title = proposalKindTitle(proposal.kind),
        modifier = modifier,
        eyebrow = CoachCopy.PROPOSAL,
        acceptLabel = if (pending) CoachCopy.ACCEPT else null,
        onAccept = if (pending) onAccept else null,
        declineLabel = if (pending) CoachCopy.REJECT else null,
        onDecline = if (pending) onReject else null,
        actionsEnabled = !item.isBusy
    ) {
        Text(text = proposal.summary, role = TextRole.BodyLarge, colorRole = Role.OnSurface)
        if (!pending) {
            ActivityLine(
                label = proposalStatusTitle(proposal.status),
                symbol = if (proposal.status == ProposalStatus.ACCEPTED) {
                    FuelstrideSymbols.CheckCircle
                } else {
                    FuelstrideSymbols.Cancel
                },
                modifier = Modifier.padding(top = 12.dp),
                colorRole = if (proposal.status == ProposalStatus.ACCEPTED) {
                    Role.Secondary
                } else {
                    Role.OnSurfaceVariant
                }
            )
        }
        val error = item.errorMessage
        if (error != null) {
            Text(
                text = error,
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodySmall,
                colorRole = Role.Error
            )
        }
        if (item.isBusy) {
            Text(
                text = CoachCopy.SAVING,
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.LabelMedium,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

/** The standing note that the coach is not medical advice. */
@Composable
internal fun CoachDisclaimer(modifier: Modifier = Modifier) {
    Text(
        text = CoachCopy.DISCLAIMER,
        modifier = modifier.fillMaxWidth(),
        role = TextRole.BodySmall,
        colorRole = Role.OnSurfaceVariant,
        textAlign = TextAlign.Center
    )
}

/** The message input on glass, staying above the keyboard and the tab bar. */
@Composable
internal fun CoachBottomBar(
    state: CoachUiState,
    onInputChange: (String) -> Unit,
    onSend: () -> Unit,
    showDisclaimer: Boolean,
    modifier: Modifier = Modifier
) {
    val composerError = state.composerError
    ComposerBar(
        value = state.input,
        onValueChange = onInputChange,
        onSend = onSend,
        canSend = state.canSend,
        label = CoachCopy.INPUT_LABEL,
        sendDescription = CoachCopy.SEND_LABEL,
        modifier = modifier
            .padding(horizontal = 16.dp)
            .padding(bottom = 8.dp),
        header = if (composerError == null && !showDisclaimer) {
            null
        } else {
            {
                if (composerError != null) {
                    Text(text = composerError, role = TextRole.LabelLarge, colorRole = Role.Error)
                }
                if (showDisclaimer) CoachDisclaimer()
            }
        }
    )
}

/** The loading skeleton in the shape of a conversation with a ticket. */
@Composable
internal fun CoachLoadingView(modifier: Modifier = Modifier) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Skeleton(
            modifier = Modifier
                .align(Alignment.End)
                .fillMaxWidth(0.66f)
                .height(64.dp),
            shape = FuelstrideTokens.cardShape,
            contentDescription = "Loading conversation"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth(0.8f)
                .height(112.dp),
            shape = FuelstrideTokens.cardShape,
            contentDescription = "Loading message"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth()
                .height(184.dp),
            shape = FuelstrideTokens.cardShape,
            contentDescription = "Loading message"
        )
    }
}
