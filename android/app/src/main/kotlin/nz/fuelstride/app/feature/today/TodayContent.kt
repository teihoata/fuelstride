package nz.fuelstride.app.feature.today

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt
import nz.fuelstride.core.model.ReadinessDriverKey
import nz.fuelstride.design.Energy
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.StatTile
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Ticket
import nz.fuelstride.design.Toast
import nz.fuelstride.design.chromeInsets

private val GUTTER = 20.dp
private val GAP = 12.dp

/** Above this font scale the tiles stack rather than sit side by side. */
private const val STACK_FONT_SCALE: Float = 1.3f

/** Draws this node [overlap] higher, over what is above it, without leaving a gap below. */
internal fun Modifier.overlapUp(overlap: Dp): Modifier = layout { measurable, constraints ->
    val placeable = measurable.measure(constraints)
    val shift = overlap.roundToPx()
    layout(placeable.width, (placeable.height - shift).coerceAtLeast(0)) {
        placeable.place(0, -shift)
    }
}

/** Everything on Today once it has loaded: the hero, three tiles, the drivers and the ticket. */
@Composable
internal fun TodayContentColumn(content: TodayContent, isStale: Boolean, screenHeight: Dp, actions: TodayActions) {
    val toasts = listOfNotNull(content.notice, isStale.takeIf { it }).size
    Column(modifier = Modifier.fillMaxWidth()) {
        TodayHero(content, screenHeight)
        val refuel = content.refuel
        if (refuel == null) {
            TodayTiles(content, actions, Modifier.overlapUp(HERO_OVERLAP))
        } else {
            TodayRefuelCard(
                refuel,
                actions,
                Modifier
                    .padding(horizontal = GUTTER)
                    .overlapUp(HERO_OVERLAP)
            )
            TodayTiles(content, actions, Modifier.padding(top = GAP))
        }
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = GUTTER, end = GUTTER, top = GAP)
                .padding(bottom = chromeInsets().bottom + 24.dp + TOAST_SPACE * toasts),
            verticalArrangement = Arrangement.spacedBy(GAP)
        ) {
            DriverTiles(content.readiness)
            NoReadingNote(content.readiness)
            content.review?.let { TodayReviewCard(it, actions.onOpenReview) }
            ProposalTicket(content, actions.onOpenTrain)
            Text(
                text = content.lastSyncLabel,
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.Eyebrow,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

private data class DriverStyle(val label: String, val energy: Energy)

private fun driverStyle(key: ReadinessDriverKey): DriverStyle = when (key) {
    ReadinessDriverKey.HRV -> DriverStyle("HRV", Energy.Stride)
    ReadinessDriverKey.RESTING_HR -> DriverStyle("Rest HR", Energy.Stride)
    ReadinessDriverKey.SLEEP -> DriverStyle("Sleep", Energy.Dusk)
    ReadinessDriverKey.LOAD -> DriverStyle("Load", Energy.Fuel)
}

internal fun signedContribution(value: Double): String {
    val rounded = value.roundToInt()
    return if (rounded > 0) "+$rounded" else rounded.toString()
}

/** What moved the readiness score, four to a row, or two at large text. */
@Composable
private fun DriverTiles(readiness: ReadinessUi) {
    val drivers = (readiness as? ReadinessUi.Ready)?.drivers.orEmpty()
    if (drivers.isEmpty()) return
    val perRow = if (LocalDensity.current.fontScale > STACK_FONT_SCALE) 2 else 4
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        drivers.chunked(perRow).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { driver ->
                    val style = driverStyle(driver.key)
                    StatTile(
                        label = style.label,
                        value = signedContribution(driver.contribution),
                        energy = style.energy,
                        contentDescription = "${driver.label} ${signedContribution(driver.contribution)}",
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

/** Says which drivers had nothing to go on, so their points are not read as a measurement. */
@Composable
private fun NoReadingNote(readiness: ReadinessUi) {
    val note = noReadingNote((readiness as? ReadinessUi.Ready)?.noReading.orEmpty()) ?: return
    Text(text = note, role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
}

internal fun noReadingNote(missing: List<String>): String? {
    if (missing.isEmpty()) return null
    val names = when (missing.size) {
        1 -> missing.single()
        else -> "${missing.dropLast(1).joinToString(", ")} or ${missing.last()}"
    }
    val counted = if (missing.size == 1) "it counts" else "each counts"
    return "No $names reading today, so $counted as average."
}

@Composable
private fun ProposalTicket(content: TodayContent, onReview: () -> Unit) {
    val first = content.waitingProposals.firstOrNull() ?: return
    val count = content.waitingProposals.size
    Ticket(
        title = first.summary,
        eyebrow = if (count == 1) "Proposal waiting" else "$count proposals waiting",
        energy = Energy.Stride,
        declineLabel = "Review",
        onDecline = onReview
    ) {
        if (count > 1) {
            Text(text = "And ${count - 1} more.", role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
        }
    }
}

private val TOAST_SPACE = 72.dp

/** Offline and saved-change news floats on glass above the tab bar, never pushing content. */
@Composable
internal fun BoxScope.TodayToasts(state: TodayUiState.Content, onDismiss: () -> Unit) {
    val notice = state.data.notice
    if (!state.isStale && notice == null) return
    Column(
        modifier = Modifier
            .align(Alignment.BottomCenter)
            .padding(start = GUTTER, end = GUTTER, bottom = chromeInsets().bottom + 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        if (state.isStale) {
            Toast(message = "You're offline. Showing saved data.", symbol = FuelstrideSymbols.CloudOff)
        }
        if (notice != null) {
            Toast(message = notice, actionLabel = "Dismiss", onAction = onDismiss)
        }
    }
}

/** A skeleton in the shape of the loaded screen, hero included. */
@Composable
internal fun TodayLoading(screenHeight: Dp) {
    Column(modifier = Modifier.fillMaxWidth()) {
        HeroFrame(energy = Energy.Stride, screenHeight = screenHeight) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = GUTTER, vertical = 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Skeleton(
                    modifier = Modifier.width(160.dp).height(16.dp).align(Alignment.Start),
                    contentDescription = "Loading today"
                )
                Skeleton(
                    modifier = Modifier
                        .padding(top = 40.dp)
                        .size(208.dp),
                    shape = CircleShape,
                    contentDescription = "Loading readiness"
                )
            }
            Skeleton(
                modifier = Modifier
                    .padding(start = GUTTER, bottom = HERO_OVERLAP + 24.dp)
                    .width(260.dp)
                    .height(72.dp),
                contentDescription = "Loading statement"
            )
        }
        LoadingTiles()
    }
}

@Composable
private fun LoadingTiles() {
    Row(
        modifier = Modifier
            .overlapUp(HERO_OVERLAP)
            .horizontalScroll(rememberScrollState(), enabled = false)
            .padding(horizontal = GUTTER),
        horizontalArrangement = Arrangement.spacedBy(GAP)
    ) {
        listOf("Loading workout", "Loading fuel", "Loading shopping").forEach { description ->
            Skeleton(
                modifier = Modifier.width(156.dp).height(180.dp),
                shape = nz.fuelstride.design.FuelstrideTokens.cardShape,
                contentDescription = description
            )
        }
    }
}
