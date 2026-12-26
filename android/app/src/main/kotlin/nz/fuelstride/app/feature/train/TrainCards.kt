@file:Suppress("TooManyFunctions")

package nz.fuelstride.app.feature.train

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.time.ZoneId
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.roundToInt
import nz.fuelstride.core.formatDistance
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.formatDurationSpoken
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalCreator
import nz.fuelstride.core.model.Workout
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.Energy
import nz.fuelstride.design.FuelstrideHaptics
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.HeroCard
import nz.fuelstride.design.HeroNumber
import nz.fuelstride.design.HeroNumberStyle
import nz.fuelstride.design.Icon
import nz.fuelstride.design.ListGroup
import nz.fuelstride.design.ListRow
import nz.fuelstride.design.Role
import nz.fuelstride.design.ScallopBadge
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Ticket
import nz.fuelstride.design.TrendChart
import nz.fuelstride.design.pressSquash
import nz.fuelstride.design.rememberFuelstrideHaptics

private val NewZealand: Locale = Locale.forLanguageTag("en-NZ")

@Composable
internal fun SectionTitle(text: String) {
    Text(
        text = text,
        modifier = Modifier.semantics { heading() },
        role = TextRole.HeadlineSmall,
        colorRole = Role.OnSurface
    )
}

/** The selected day: its session as the hero card, any others below it, or a rest day. */
@Composable
internal fun SelectedDay(content: TrainContent, actions: TrainActions) {
    if (content.plan == null) {
        HeroCard {
            Text(text = "No training plan yet", role = TextRole.TitleLarge)
            Text(
                text = "Generate a plan from your goal to get a weekly schedule.",
                modifier = Modifier.padding(top = 4.dp),
                colorRole = Role.OnSurfaceVariant
            )
            Button(
                text = "Generate plan",
                onClick = actions.onStartGenerate,
                modifier = Modifier.padding(top = 16.dp),
                symbol = FuelstrideSymbols.Add
            )
        }
        return
    }
    if (content.selectedDayWorkouts.isEmpty()) {
        Card {
            Text(text = "Recovery", role = TextRole.Eyebrow, colorRole = Role.Secondary)
            Text(
                text = "Rest day · No session planned.",
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.TitleLarge
            )
        }
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        content.selectedDayWorkouts.forEachIndexed { index, workout ->
            SessionCard(workout = workout, content = content, actions = actions, hero = index == 0)
        }
    }
}

@Composable
private fun SessionCard(workout: PlannedWorkout, content: TrainContent, actions: TrainActions, hero: Boolean) {
    val key = cardKey(workout.id)
    val open = { actions.onOpenPlanned(workout.id, key) }
    val modifier = Modifier.openAsShape(key)
    val busy = content.submittingWorkoutId == workout.id
    if (hero) {
        HeroCard(modifier = modifier, onClick = open, edgeZone = intensityZone(workout.intensity)) {
            SessionBody(workout, actions, busy)
            MovedNote(workout, content.moved, actions)
        }
    } else {
        Card(modifier = modifier, onClick = open) {
            SessionBody(workout, actions, busy)
            MovedNote(workout, content.moved, actions)
        }
    }
}

@Suppress("LongMethod")
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SessionBody(workout: PlannedWorkout, actions: TrainActions, busy: Boolean) {
    val haptics = rememberFuelstrideHaptics()
    val day = parseLocalDate(workout.date)?.dayOfWeek?.getDisplayName(TextStyle.FULL, NewZealand).orEmpty()
    Column(modifier = Modifier.padding(start = 6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = "$day · ${intensityLabel(workout.intensity)}",
                modifier = Modifier.weight(1f),
                role = TextRole.Eyebrow,
                colorRole = Role.OnSurfaceVariant
            )
            Icon(
                symbol = FuelstrideSymbols.ChevronRight,
                contentDescription = "Open planned workout",
                tintRole = Role.OnSurfaceVariant
            )
        }
        Text(text = workout.title, modifier = Modifier.padding(top = 4.dp), role = TextRole.HeadlineSmall)
        FlowRow(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.Bottom
        ) {
            Duration(minutes = workout.durationMin.roundToInt(), style = HeroNumberStyle.HeroSmall)
            workout.steps.firstNotNullOfOrNull { it.target }?.let { target ->
                Column(modifier = Modifier.padding(bottom = 10.dp)) {
                    Text(text = "Target", role = TextRole.Eyebrow, colorRole = Role.OnSurfaceVariant)
                    Text(text = target, role = TextRole.TitleLarge, tabularNumbers = true)
                }
            }
        }
        if (workout.purpose.isNotBlank()) {
            Text(text = workout.purpose, colorRole = Role.OnSurfaceVariant)
        }
        SessionActions(workout, actions, busy, haptics)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SessionActions(workout: PlannedWorkout, actions: TrainActions, busy: Boolean, haptics: FuelstrideHaptics) {
    if (workout.isOpen()) {
        FlowRow(
            modifier = Modifier.padding(top = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Button(
                text = "Done",
                onClick = {
                    haptics.success()
                    actions.onDone(workout.id)
                },
                enabled = !busy
            )
            Button(
                text = "Skip",
                onClick = { actions.onSkip(workout.id) },
                style = ButtonStyle.Tonal,
                enabled = !busy
            )
            Button(
                text = "Move",
                onClick = { actions.onMove(workout.id) },
                style = ButtonStyle.Text,
                enabled = !busy
            )
        }
    } else {
        Row(
            modifier = Modifier.padding(top = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val done = workout.status == PlannedWorkoutStatus.DONE
            ScallopBadge(
                contentDescription = statusLabel(workout.status),
                symbol = if (done) FuelstrideSymbols.CheckCircle else FuelstrideSymbols.Cancel,
                filled = done,
                energy = Energy.Stride,
                size = 48.dp
            )
            Text(text = statusLabel(workout.status), role = TextRole.TitleMedium)
        }
    }
}

/** A duration as a hero number in the same compact format as every other duration. */
@Composable
internal fun Duration(minutes: Int, style: HeroNumberStyle, colorRole: Role = Role.OnSurface) {
    val seconds = minutes * SECONDS_IN_MINUTE.toDouble()
    HeroNumber(
        value = minutes.toLong(),
        modifier = Modifier.clearAndSetSemantics { contentDescription = formatDurationSpoken(seconds) },
        style = style,
        colorRole = colorRole,
        startFromZero = true,
        formatter = { formatDuration(it.toDouble() * SECONDS_IN_MINUTE) }
    )
}

@Composable
internal fun ProposalTicket(proposal: Proposal, onReview: () -> Unit) {
    val coach = proposal.createdBy == ProposalCreator.COACH
    Ticket(
        title = proposal.summary,
        eyebrow = if (coach) "Proposal · from your coach" else "Proposal · new plan",
        energy = if (coach) Energy.Dusk else Energy.Stride,
        declineLabel = "Review",
        onDecline = onReview
    ) {
        Text(text = "Proposal waiting. Nothing changes until you accept.", colorRole = Role.OnSurfaceVariant)
    }
}

/** The week's sessions in date order, each opening its detail. */
@Composable
internal fun PlanCalendar(weekWorkouts: List<PlannedWorkout>, hasPlan: Boolean, actions: TrainActions) {
    val sorted = weekWorkouts.sortedBy { it.date }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionTitle("Plan calendar")
        if (sorted.isEmpty()) {
            Card { Text(text = "No sessions planned this week.", colorRole = Role.OnSurfaceVariant) }
        } else {
            ListGroup {
                sorted.forEachIndexed { index, workout ->
                    if (index > 0) Divider()
                    val date = parseLocalDate(workout.date)
                    val day = date?.dayOfWeek?.getDisplayName(TextStyle.SHORT, NewZealand).orEmpty()
                    val label = date?.let(::formatDateLabel) ?: workout.date
                    val seconds = workout.durationMin * SECONDS_IN_MINUTE
                    val details = "${intensityLabel(workout.intensity)} · ${statusLabel(workout.status)}"
                    ListRow(
                        headline = workout.title,
                        modifier = Modifier.openAsShape(rowKey(workout.id)),
                        supportingText = "$day $label · ${formatDuration(seconds)} · $details",
                        supportingDescription = "$day $label · ${formatDurationSpoken(seconds)} · $details",
                        leadingSymbol = sportSymbol(workout.sport),
                        trailingSymbol = FuelstrideSymbols.ChevronRight,
                        trailingDescription = "Open planned workout",
                        onClick = { actions.onOpenPlanned(workout.id, rowKey(workout.id)) }
                    )
                }
            }
        }
        if (hasPlan) {
            Button(
                text = "Regenerate",
                onClick = actions.onStartGenerate,
                style = ButtonStyle.Tonal,
                symbol = FuelstrideSymbols.Refresh
            )
            Button(text = "Stop plan", onClick = actions.onStopPlan, style = ButtonStyle.Text)
        }
    }
}

@Composable
internal fun TrendsSection(content: TrainContent) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionTitle("Trends")
        LoadTrend(content)
        FitnessTrends(content.fitness)
        VolumeTrend(content.weeklyVolume)
        HealthMeasure.entries.forEach { HealthTrendCard(it, content.daily, content.today) }
    }
}

@Composable
private fun LoadTrend(content: TrainContent) {
    val insights = content.insights
    val weeks = insights?.weeks.orEmpty().sortedBy { it.weekStart }
    Card {
        Text(text = "Training load", role = TextRole.Eyebrow, colorRole = Role.Primary)
        if (weeks.isEmpty()) {
            Text(
                text = "No load data yet.",
                modifier = Modifier.padding(top = 4.dp),
                colorRole = Role.OnSurfaceVariant
            )
            return@Card
        }
        Text(
            text = "Average ${formatLoad(insights?.averageWeeklyLoad ?: 0.0)} a week",
            modifier = Modifier.padding(top = 4.dp),
            role = TextRole.TitleLarge,
            tabularNumbers = true
        )
        TrendChart(
            values = weeks.map { it.load.toFloat() },
            modifier = Modifier.padding(top = 12.dp),
            label = "Training load",
            valueFormatter = { formatLoad(it.toDouble()) }
        )
        DateRange(
            first = parseLocalDate(weeks.first().weekStart)?.let(::formatDateLabel).orEmpty(),
            last = parseLocalDate(weeks.last().weekStart)?.let(::formatDateLabel).orEmpty()
        )
        weeks.mapNotNull { it.plannedLoad }.lastOrNull()?.let { planned ->
            Text(
                text = "Planned load ${formatLoad(planned)} for the latest week.",
                modifier = Modifier.padding(top = 8.dp),
                colorRole = Role.OnSurfaceVariant,
                tabularNumbers = true
            )
        }
    }
}

@Composable
private fun VolumeTrend(weeklyVolume: List<WeeklyVolumePoint>) {
    Card {
        Text(text = "Weekly volume", role = TextRole.Eyebrow, colorRole = Role.Primary)
        if (weeklyVolume.isEmpty()) {
            Text(
                text = "No completed workouts in the last eight weeks.",
                modifier = Modifier.padding(top = 4.dp),
                colorRole = Role.OnSurfaceVariant
            )
            return@Card
        }
        Text(text = "Minutes trained each week", modifier = Modifier.padding(top = 4.dp), role = TextRole.TitleLarge)
        TrendChart(
            values = weeklyVolume.map { it.minutes.toFloat() },
            modifier = Modifier.padding(top = 12.dp),
            label = "Weekly volume",
            valueFormatter = { formatDuration(it.toDouble() * SECONDS_IN_MINUTE) },
            spokenValueFormatter = { formatDurationSpoken(it.toDouble() * SECONDS_IN_MINUTE) }
        )
        DateRange(
            first = formatDateLabel(weeklyVolume.first().weekStart),
            last = formatDateLabel(weeklyVolume.last().weekStart)
        )
    }
}

@Composable
internal fun HistorySection(workouts: List<Workout>, zone: ZoneId, actions: TrainActions) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionTitle("History")
        if (workouts.isEmpty()) {
            Card {
                Text(text = "No workouts yet", role = TextRole.TitleMedium)
                Text(
                    text = "Completed workouts from your sources will appear here.",
                    modifier = Modifier.padding(top = 4.dp),
                    colorRole = Role.OnSurfaceVariant
                )
            }
        } else {
            ListGroup(tonalLevel = SurfaceLevel.Low) {
                workouts.forEachIndexed { index, workout ->
                    if (index > 0) Divider()
                    HistoryRow(workout, zone) { actions.onOpenWorkout(workout.id) }
                }
            }
        }
    }
}

@Composable
private fun HistoryRow(workout: Workout, zone: ZoneId, onClick: () -> Unit) {
    val date = workoutLocalDate(workout, zone)?.let(::formatDateLabel) ?: workout.startTime.take(DATE_LENGTH)
    val distance = workout.distanceM?.let { formatDistance(it) }
    val duration = formatDuration(workout.durationS)
    val spokenDuration = formatDurationSpoken(workout.durationS)
    Row(
        modifier = Modifier
            .openAsShape(historyKey(workout.id))
            .pressSquash()
            .clickable(role = SemanticsRole.Button, onClick = onClick)
            .fillMaxWidth()
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ScallopBadge(
            contentDescription = sportLabel(workout.sport),
            symbol = sportSymbol(workout.sport),
            filled = true,
            energy = Energy.Stride,
            size = 48.dp
        )
        HistoryTexts(
            workout = workout,
            date = date,
            distance = distance,
            duration = duration,
            spokenDuration = spokenDuration,
            modifier = Modifier.weight(1f)
        )
        Icon(
            symbol = FuelstrideSymbols.ChevronRight,
            contentDescription = "Open workout",
            tintRole = Role.OnSurfaceVariant
        )
    }
}

@Composable
private fun HistoryTexts(
    workout: Workout,
    date: String,
    distance: String?,
    duration: String,
    spokenDuration: String,
    modifier: Modifier
) {
    Column(modifier = modifier) {
        Text(text = sourceAttribution(workout), role = TextRole.Eyebrow, colorRole = Role.OnSurfaceVariant)
        Text(
            text = distance ?: duration,
            modifier = if (distance == null) {
                Modifier.clearAndSetSemantics { contentDescription = spokenDuration }
            } else {
                Modifier
            },
            role = TextRole.HeadlineSmall,
            tabularNumbers = true
        )
        val parts = listOf(sportLabel(workout.sport), date)
        val supporting = (parts + listOfNotNull(duration.takeIf { distance != null })).joinToString(" · ")
        val supportingSpoken = (parts + listOfNotNull(spokenDuration.takeIf { distance != null }))
            .joinToString(" · ")
        Text(
            text = supporting,
            modifier = if (distance != null) {
                Modifier.semantics { contentDescription = supportingSpoken }
            } else {
                Modifier
            },
            colorRole = Role.OnSurfaceVariant,
            tabularNumbers = true
        )
    }
}

private const val SECONDS_IN_MINUTE: Int = 60
private const val DATE_LENGTH: Int = 10
