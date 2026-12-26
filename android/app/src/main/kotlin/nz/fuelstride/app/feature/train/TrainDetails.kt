package nz.fuelstride.app.feature.train

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.time.ZoneId
import kotlin.math.roundToInt
import nz.fuelstride.app.navigation.HeroUnderTopBar
import nz.fuelstride.app.navigation.heroTopInset
import nz.fuelstride.core.formatDistance
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.Workout
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyField
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.HeroNumber
import nz.fuelstride.design.HeroNumberStyle
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.MetricTile
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.ZoneBar
import nz.fuelstride.design.chromeInsets
import nz.fuelstride.design.fieldScrim

/**
 * The hero the detail and plan flow screens open with, Stride unless told otherwise: a back button,
 * an eyebrow and what the screen says. It runs under the top chrome to the screen edges.
 */
@Composable
internal fun FieldHero(
    eyebrow: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    energy: Energy = Energy.Stride,
    content: @Composable () -> Unit
) {
    val top = heroTopInset()
    EnergyField(energy = energy, modifier = modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fieldScrim()
                .padding(top = top + 4.dp, start = 8.dp, end = 20.dp, bottom = 24.dp)
        ) {
            IconButton(
                symbol = FuelstrideSymbols.ArrowBack,
                contentDescription = "Back",
                onClick = onBack,
                role = Role.OnField
            )
            Column(modifier = Modifier.padding(start = 12.dp, top = 16.dp)) {
                Text(text = eyebrow, role = TextRole.Eyebrow, colorRole = Role.OnField)
                content()
            }
        }
    }
}

/** A detail or flow screen: its hero full-bleed, then its content in the gutters. */
@Composable
internal fun FieldScreen(modifier: Modifier = Modifier, hero: @Composable () -> Unit, content: @Composable () -> Unit) {
    val chrome = chromeInsets()
    val listState = rememberLazyListState()
    HeroUnderTopBar(scrolled = listState.canScrollBackward)
    Screen(modifier = modifier) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = chrome.bottom + 32.dp)
        ) {
            item(key = "hero") { hero() }
            item(key = "content") {
                Column(
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    content()
                }
            }
        }
    }
}

@Composable
internal fun PlannedWorkoutDetailScreen(
    workout: PlannedWorkout,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    openKey: String? = null
) {
    FieldScreen(
        modifier = modifier,
        hero = {
            FieldHero(
                eyebrow = "Planned workout · ${statusLabel(workout.status)}",
                onBack = onBack,
                modifier = Modifier.openAsShape(openKey)
            ) {
                Duration(
                    minutes = workout.durationMin.roundToInt(),
                    style = HeroNumberStyle.Hero,
                    colorRole = Role.OnField
                )
                Text(
                    text = workout.title,
                    modifier = Modifier.semantics { heading() },
                    role = TextRole.HeadlineSmall,
                    colorRole = Role.OnField
                )
                val date = parseLocalDate(workout.date)?.let(::formatDateLabel) ?: workout.date
                Text(
                    text = "$date · ${sportLabel(workout.sport)} · ${intensityLabel(workout.intensity)}",
                    colorRole = Role.OnField,
                    tabularNumbers = true
                )
            }
        }
    ) {
        if (workout.purpose.isNotBlank()) {
            Text(text = workout.purpose, role = TextRole.TitleMedium)
        }
        Card {
            Text(text = "Steps", role = TextRole.Eyebrow, colorRole = Role.Primary)
            if (workout.steps.isEmpty()) {
                Text(
                    text = "No steps listed for this session.",
                    modifier = Modifier.padding(top = 8.dp),
                    colorRole = Role.OnSurfaceVariant
                )
            }
            workout.steps.forEachIndexed { index, step ->
                if (index > 0) Divider()
                Text(
                    text = "${index + 1}. ${stepSummary(step)}",
                    modifier = Modifier
                        .padding(vertical = 10.dp)
                        .semantics { contentDescription = "${index + 1}. ${stepSummary(step, spoken = true)}" },
                    role = TextRole.TitleMedium
                )
            }
        }
    }
}

@Composable
internal fun WorkoutDetailScreen(
    workout: Workout,
    zone: ZoneId,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    openKey: String? = null
) {
    FieldScreen(
        modifier = modifier,
        hero = {
            val date = workoutLocalDate(workout, zone)?.let(::formatDateLabel) ?: ""
            val time = formatWorkoutTime(workout.startTime, zone)
            FieldHero(
                eyebrow = listOf(date, time).filter { it.isNotBlank() }.joinToString(" "),
                onBack = onBack,
                modifier = Modifier.openAsShape(openKey)
            ) {
                WorkoutNumber(workout)
                Text(
                    text = sportLabel(workout.sport),
                    modifier = Modifier.semantics { heading() },
                    role = TextRole.HeadlineSmall,
                    colorRole = Role.OnField
                )
                Text(text = sourceAttribution(workout), colorRole = Role.OnField)
            }
        }
    ) {
        ZonesCard(workout)
        WorkoutMetrics(workout)
        if (!workout.notes.isNullOrBlank()) {
            Card {
                Text(text = "Notes", role = TextRole.Eyebrow, colorRole = Role.Primary)
                Text(text = workout.notes.orEmpty(), modifier = Modifier.padding(top = 8.dp))
            }
        }
    }
}

/** The workout's main number: its distance, or its duration when there is none. */
@Composable
private fun WorkoutNumber(workout: Workout) {
    val distance = workout.distanceM
    if (distance == null) {
        Duration(
            minutes = (workout.durationS / SECONDS_IN_MINUTE).roundToInt(),
            style = HeroNumberStyle.Hero,
            colorRole = Role.OnField
        )
    } else {
        val parts = formatDistance(distance).split(" ", limit = 2)
        HeroNumber(
            value = distance.roundToInt().toLong(),
            unit = parts.getOrNull(1),
            colorRole = Role.OnField,
            startFromZero = true,
            // Large text shrinks the number to fit beside its unit instead of clipping it.
            fit = LocalDensity.current.fontScale > 1f,
            formatter = { formatDistance(it.toDouble()).substringBefore(' ') }
        )
    }
}

@Composable
private fun ZonesCard(workout: Workout) {
    Card {
        Text(text = "Heart-rate zones", role = TextRole.Eyebrow, colorRole = Role.Primary)
        val zones = workout.hrZoneSeconds
        if (zones == null || zones.all { it <= 0.0 }) {
            Text(
                text = "No heart-rate zones for this workout.",
                modifier = Modifier.padding(top = 8.dp),
                colorRole = Role.OnSurfaceVariant
            )
        } else {
            ZoneBar(
                zoneSeconds = zones.map { it.toFloat() },
                modifier = Modifier.padding(top = 12.dp),
                label = "Heart rate zones"
            )
        }
    }
}

/** What the hero doesn't already say: two tiles to a row, one when text is large. */
@Composable
private fun WorkoutMetrics(workout: Workout) {
    val tiles = buildList<@Composable (Modifier) -> Unit> {
        if (workout.distanceM == null) {
            add { modifier ->
                MetricTile(label = "Distance", value = "—", modifier = modifier, deltaText = "Not recorded")
            }
        } else {
            add { modifier ->
                MetricTile(
                    label = "Duration",
                    value = formatDuration(workout.durationS),
                    modifier = modifier,
                    symbol = FuelstrideSymbols.Timer
                )
            }
        }
        add { modifier -> HeartRateTile(workout, modifier) }
        add { modifier -> PowerTile(workout, modifier) }
    }
    val columns = if (LocalDensity.current.fontScale > LARGE_FONT_SCALE) 1 else 2
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        tiles.chunked(columns).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { tile -> tile(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun HeartRateTile(workout: Workout, modifier: Modifier) {
    val average = workout.avgHr
    val highest = workout.maxHr
    MetricTile(
        label = "Heart rate",
        value = average?.roundToInt()?.toString() ?: "—",
        modifier = modifier,
        unit = if (average != null) "bpm" else null,
        symbol = FuelstrideSymbols.Favorite,
        deltaText = when {
            average == null -> "Not recorded"
            highest != null -> "Max ${highest.roundToInt()} bpm"
            else -> null
        }
    )
}

@Composable
private fun PowerTile(workout: Workout, modifier: Modifier) {
    val average = workout.avgPowerW
    val normalised = workout.normPowerW
    MetricTile(
        label = "Power",
        value = average?.roundToInt()?.toString() ?: "—",
        modifier = modifier,
        unit = if (average != null) "W" else null,
        symbol = FuelstrideSymbols.Bolt,
        deltaText = when {
            average == null -> "Not recorded"
            normalised != null -> "Normalised ${normalised.roundToInt()} W"
            else -> null
        }
    )
}

private const val SECONDS_IN_MINUTE: Double = 60.0
