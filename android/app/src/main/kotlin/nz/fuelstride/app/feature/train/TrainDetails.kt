package nz.fuelstride.app.feature.train

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.time.ZoneId
import kotlin.math.roundToInt
import nz.fuelstride.core.formatDistance
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.Workout
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.MetricTile
import nz.fuelstride.design.Role
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.ZoneBar

@Composable
internal fun DetailTopBar(title: String, onBack: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        IconButton(
            symbol = FuelstrideSymbols.ArrowBack,
            contentDescription = "Back",
            onClick = onBack
        )
        Text(
            text = title,
            modifier = Modifier
                .weight(1f)
                .semantics { heading() },
            role = TextRole.TitleLarge,
            colorRole = Role.OnSurface
        )
    }
}

@Suppress("LongMethod")
@Composable
internal fun PlannedWorkoutDetailScreen(workout: PlannedWorkout, onBack: () -> Unit, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surface)
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, top = 8.dp, end = 16.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item(key = "bar") { DetailTopBar(title = "Planned workout", onBack = onBack) }
            item(key = "summary") {
                Card(tonalLevel = SurfaceLevel.Low) {
                    Text(
                        text = workout.title,
                        role = TextRole.HeadlineSmall,
                        colorRole = Role.OnSurface
                    )
                    val date = parseLocalDate(workout.date)?.let(::formatDateLabel) ?: workout.date
                    Text(
                        text = "$date · ${sportLabel(workout.sport)} · " +
                            "${formatDuration(workout.durationMin * 60)}",
                        modifier = Modifier.padding(top = 4.dp),
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                    Text(
                        text = "${intensityLabel(workout.intensity)} · ${statusLabel(workout.status)}",
                        modifier = Modifier.padding(top = 2.dp),
                        role = TextRole.LabelLarge,
                        colorRole = Role.Primary
                    )
                    if (workout.purpose.isNotBlank()) {
                        Text(
                            text = workout.purpose,
                            modifier = Modifier.padding(top = 12.dp),
                            role = TextRole.BodyMedium,
                            colorRole = Role.OnSurface
                        )
                    }
                }
            }
            item(key = "steps") {
                Card(tonalLevel = SurfaceLevel.Low) {
                    Text(text = "Steps", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
                    if (workout.steps.isEmpty()) {
                        Text(
                            text = "No steps listed for this session.",
                            modifier = Modifier.padding(top = 8.dp),
                            role = TextRole.BodySmall,
                            colorRole = Role.OnSurfaceVariant
                        )
                    } else {
                        workout.steps.forEachIndexed { index, step ->
                            if (index > 0) {
                                Divider(modifier = Modifier.padding(vertical = 8.dp))
                            }
                            Column(modifier = Modifier.padding(top = if (index == 0) 8.dp else 0.dp)) {
                                Text(
                                    text = "${index + 1}. ${stepSummary(step)}",
                                    role = TextRole.BodyMedium,
                                    colorRole = Role.OnSurface
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Suppress("LongMethod", "CyclomaticComplexMethod")
@Composable
internal fun WorkoutDetailScreen(workout: Workout, zone: ZoneId, onBack: () -> Unit, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surface)
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, top = 8.dp, end = 16.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item(key = "bar") { DetailTopBar(title = "Workout", onBack = onBack) }
            item(key = "summary") {
                Card(tonalLevel = SurfaceLevel.Low) {
                    val date = workoutLocalDate(workout, zone)?.let(::formatDateLabel) ?: ""
                    val time = formatWorkoutTime(workout.startTime, zone)
                    val dateTime = listOf(date, time).filter { it.isNotBlank() }.joinToString(" ")
                    Text(
                        text = workoutDetailTitle(workout),
                        role = TextRole.HeadlineSmall,
                        colorRole = Role.OnSurface
                    )
                    Text(
                        text = listOf(dateTime, sourceAttribution(workout)).filter {
                            it.isNotBlank()
                        }.joinToString(" · "),
                        modifier = Modifier.padding(top = 4.dp),
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
            }
            item(key = "metrics") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        MetricTile(
                            label = "Duration",
                            value = formatDuration(workout.durationS),
                            modifier = Modifier.weight(1f),
                            symbol = FuelstrideSymbols.Timer
                        )
                        if (workout.distanceM != null) {
                            val distanceParts = formatDistance(workout.distanceM ?: 0.0).split(" ", limit = 2)
                            MetricTile(
                                label = "Distance",
                                value = distanceParts.first(),
                                modifier = Modifier.weight(1f),
                                unit = distanceParts.getOrNull(1),
                                symbol = sportSymbol(workout.sport)
                            )
                        } else {
                            MetricTile(
                                label = "Distance",
                                value = "—",
                                modifier = Modifier.weight(1f),
                                deltaText = "Not recorded"
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        val avgHr = workout.avgHr
                        val maxHr = workout.maxHr
                        MetricTile(
                            label = "Heart rate",
                            value = avgHr?.let { it.roundToInt().toString() } ?: "—",
                            modifier = Modifier.weight(1f),
                            unit = if (avgHr != null) "bpm" else null,
                            symbol = FuelstrideSymbols.Favorite,
                            deltaText = when {
                                avgHr == null -> "Not recorded"
                                maxHr != null -> "Max ${maxHr.roundToInt()} bpm"
                                else -> null
                            }
                        )
                        val avgPower = workout.avgPowerW
                        val normPower = workout.normPowerW
                        MetricTile(
                            label = "Power",
                            value = avgPower?.roundToInt()?.toString() ?: "—",
                            modifier = Modifier.weight(1f),
                            unit = if (avgPower != null) "W" else null,
                            symbol = FuelstrideSymbols.Bolt,
                            deltaText = when {
                                avgPower == null -> "Not recorded"
                                normPower != null -> "Normalised ${normPower.roundToInt()} W"
                                else -> null
                            }
                        )
                    }
                }
            }
            item(key = "zones") {
                Card(tonalLevel = SurfaceLevel.Low) {
                    Text(
                        text = "Heart-rate zones",
                        role = TextRole.TitleMedium,
                        colorRole = Role.OnSurface
                    )
                    val zones = workout.hrZoneSeconds
                    if (zones == null || zones.isEmpty() || zones.all { it <= 0.0 }) {
                        Text(
                            text = "No heart-rate zones for this workout.",
                            modifier = Modifier.padding(top = 8.dp),
                            role = TextRole.BodySmall,
                            colorRole = Role.OnSurfaceVariant
                        )
                    } else {
                        // ZoneBar weights every segment; a zero-length zone would crash the Row weight.
                        val weights = List(ZONE_COUNT) { index ->
                            zones.getOrElse(index) { 0.0 }.coerceAtLeast(MIN_VISIBLE_ZONE_SECONDS).toFloat()
                        }
                        ZoneBar(
                            zoneSeconds = weights,
                            modifier = Modifier.padding(top = 12.dp),
                            label = "Heart rate zones"
                        )
                    }
                }
            }
            if (!workout.notes.isNullOrBlank()) {
                item(key = "notes") {
                    Card(tonalLevel = SurfaceLevel.Low) {
                        Text(text = "Notes", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
                        Text(
                            text = workout.notes.orEmpty(),
                            modifier = Modifier.padding(top = 6.dp),
                            role = TextRole.BodyMedium,
                            colorRole = Role.OnSurface
                        )
                    }
                }
            }
        }
    }
}

private fun workoutDetailTitle(workout: Workout): String {
    val distance = workout.distanceM?.let { " · ${formatDistance(it)}" }.orEmpty()
    return "${sportLabel(workout.sport)}$distance"
}

private const val ZONE_COUNT: Int = 5
private const val MIN_VISIBLE_ZONE_SECONDS: Double = 0.001
