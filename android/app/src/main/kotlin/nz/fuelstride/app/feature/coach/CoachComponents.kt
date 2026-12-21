@file:Suppress("LongMethod", "MagicNumber")

package nz.fuelstride.app.feature.coach

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface as M3Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.ToolActivityStatus
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.FuelstrideTokens
import nz.fuelstride.design.GlassSurface
import nz.fuelstride.design.Icon
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.IconButtonVariant
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Surface
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole

/** One message bubble in the conversation, with tool chips and inline proposals. */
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
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start
    ) {
        if (isUser) {
            M3Surface(
                modifier = Modifier.widthIn(max = 300.dp),
                shape = FuelstrideTokens.fieldShape,
                color = MaterialTheme.colorScheme.primaryContainer,
                contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                tonalElevation = 0.dp,
                shadowElevation = 0.dp
            ) {
                CoachBubbleContent(
                    message = message,
                    isReconnecting = false,
                    isUser = true,
                    onRetry = onRetry,
                    onAccept = onAccept,
                    onReject = onReject
                )
            }
        } else {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                tonalLevel = SurfaceLevel.Low,
                shape = FuelstrideTokens.fieldShape
            ) {
                CoachBubbleContent(
                    message = message,
                    isReconnecting = isReconnecting,
                    isUser = false,
                    onRetry = onRetry,
                    onAccept = onAccept,
                    onReject = onReject
                )
            }
        }
    }
}

@Suppress("LongParameterList")
@Composable
private fun CoachBubbleContent(
    message: CoachMessageItem,
    isReconnecting: Boolean,
    isUser: Boolean,
    onRetry: (String) -> Unit,
    onAccept: (String) -> Unit,
    onReject: (String) -> Unit
) {
    Column(
        modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        if (message.text.isNotEmpty()) {
            Text(
                text = message.text,
                role = TextRole.BodyLarge,
                colorRole = if (isUser) Role.OnPrimaryContainer else Role.OnSurface
            )
        }
        if (isReconnecting) {
            CoachPassiveChip(
                label = CoachCopy.RECONNECTING,
                symbol = FuelstrideSymbols.Refresh,
                contentDescription = CoachCopy.RECONNECTING_ACCESSIBILITY
            )
        }
        message.toolActivities.forEach { activity -> CoachToolChip(activity) }
        if (message.isStreaming && message.text.isEmpty() && !isReconnecting) {
            Skeleton(
                modifier = Modifier.size(width = 160.dp, height = 14.dp),
                shape = FuelstrideTokens.shapes.extraSmall,
                contentDescription = CoachCopy.REPLYING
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
                Text(text = error, role = TextRole.LabelMedium, colorRole = Role.Error)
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
private fun CoachToolChip(activity: CoachToolActivity) {
    val started = activity.status == ToolActivityStatus.STARTED
    val state = if (started) CoachCopy.IN_PROGRESS else CoachCopy.DONE
    CoachPassiveChip(
        label = activity.label,
        symbol = if (started) FuelstrideSymbols.Timer else FuelstrideSymbols.CheckCircle,
        contentDescription = "${activity.label}, $state"
    )
}

@Composable
private fun CoachPassiveChip(label: String, symbol: ImageVector, contentDescription: String? = null) {
    val chipModifier = if (contentDescription != null) {
        Modifier.semantics { this.contentDescription = contentDescription }
    } else {
        Modifier
    }
    M3Surface(
        modifier = chipModifier,
        shape = FuelstrideTokens.fullShape,
        color = MaterialTheme.colorScheme.surfaceContainerHighest,
        contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
        tonalElevation = 0.dp,
        shadowElevation = 0.dp
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(symbol = symbol, contentDescription = null, size = 16.dp, tintRole = Role.OnSurfaceVariant)
            Text(text = label, role = TextRole.LabelMedium, colorRole = Role.OnSurfaceVariant)
        }
    }
}

/** An inline proposal card with accept and reject actions. */
@Composable
internal fun CoachProposalCard(
    item: CoachProposalItem,
    onAccept: () -> Unit,
    onReject: () -> Unit,
    modifier: Modifier = Modifier
) {
    val proposal = item.proposal
    Card(modifier = modifier.fillMaxWidth(), tonalLevel = SurfaceLevel.High) {
        Row(
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                symbol = FuelstrideSymbols.Checklist,
                contentDescription = null,
                size = 18.dp,
                tintRole = Role.Primary
            )
            Text(
                text = proposalKindTitle(proposal.kind),
                modifier = Modifier.weight(1f),
                role = TextRole.TitleSmall,
                colorRole = Role.OnSurface
            )
            if (proposal.status != ProposalStatus.PENDING) {
                Text(
                    text = proposalStatusTitle(proposal.status),
                    role = TextRole.LabelMedium,
                    colorRole = if (proposal.status == ProposalStatus.ACCEPTED) {
                        Role.Primary
                    } else {
                        Role.OnSurfaceVariant
                    }
                )
            }
        }
        Text(
            text = proposal.summary,
            modifier = Modifier.padding(top = 8.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurface
        )
        val error = item.errorMessage
        if (error != null) {
            Text(
                text = error,
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.LabelSmall,
                colorRole = Role.Error
            )
        }
        if (proposal.status == ProposalStatus.PENDING) {
            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp)
            ) {
                val accept: @Composable () -> Unit = {
                    Button(
                        text = CoachCopy.ACCEPT,
                        onClick = onAccept,
                        enabled = !item.isBusy
                    )
                }
                val reject: @Composable () -> Unit = {
                    Button(
                        text = CoachCopy.REJECT,
                        onClick = onReject,
                        style = ButtonStyle.Outlined,
                        enabled = !item.isBusy
                    )
                }
                if (maxWidth < 280.dp) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        accept()
                        reject()
                    }
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        accept()
                        reject()
                    }
                }
            }
            if (item.isBusy) {
                Text(
                    text = CoachCopy.SAVING,
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.LabelSmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
    }
}

/** The standing note that the coach is not medical advice. */
@Composable
internal fun CoachDisclaimer(modifier: Modifier = Modifier) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) {},
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Icon(
            symbol = FuelstrideSymbols.Info,
            contentDescription = null,
            size = 14.dp,
            tintRole = Role.OnSurfaceVariant
        )
        Text(
            text = CoachCopy.DISCLAIMER,
            modifier = Modifier.weight(1f),
            role = TextRole.LabelSmall,
            colorRole = Role.OnSurfaceVariant
        )
    }
}

/** The message input on glass, staying above the keyboard and the navigation bar. */
@Composable
internal fun CoachBottomBar(
    state: CoachUiState,
    onInputChange: (String) -> Unit,
    onSend: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
            .padding(bottom = 8.dp)
    ) {
        val composerError = state.composerError
        if (composerError != null) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Icon(
                    symbol = FuelstrideSymbols.Warning,
                    contentDescription = null,
                    size = 16.dp,
                    tintRole = Role.Error
                )
                Text(
                    text = composerError,
                    modifier = Modifier.weight(1f),
                    role = TextRole.LabelMedium,
                    colorRole = Role.Error
                )
            }
        }
        GlassSurface(
            modifier = Modifier.fillMaxWidth(),
            shape = FuelstrideTokens.cardShape
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp)
            ) {
                CoachDisclaimer(modifier = Modifier.padding(bottom = 8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.Bottom,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    TextField(
                        value = state.input,
                        onValueChange = onInputChange,
                        label = CoachCopy.INPUT_LABEL,
                        modifier = Modifier.weight(1f),
                        singleLine = false,
                        minLines = 1
                    )
                    IconButton(
                        symbol = FuelstrideSymbols.ArrowForward,
                        contentDescription = CoachCopy.SEND_LABEL,
                        onClick = onSend,
                        enabled = state.canSend,
                        variant = IconButtonVariant.Filled
                    )
                }
            }
        }
    }
}

/** The loading skeleton for the conversation history. */
@Composable
internal fun CoachLoadingView(modifier: Modifier = Modifier) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Skeleton(
            modifier = Modifier
                .fillMaxWidth(0.5f)
                .height(20.dp),
            shape = FuelstrideTokens.shapes.extraSmall,
            contentDescription = "Loading conversation"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth(0.85f)
                .height(64.dp),
            shape = FuelstrideTokens.fieldShape,
            contentDescription = "Loading message"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth()
                .height(88.dp),
            shape = FuelstrideTokens.fieldShape,
            contentDescription = "Loading message"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth(0.7f)
                .height(52.dp),
            shape = FuelstrideTokens.fieldShape,
            contentDescription = "Loading message"
        )
    }
}
