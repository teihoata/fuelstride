package nz.fuelstride.app.feature.train

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Role
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

private val NewZealand: Locale = Locale.forLanguageTag("en-NZ")

/** A weekday and date, as in "Thursday 24/12/2026". */
internal fun formatDay(date: LocalDate): String =
    "${date.dayOfWeek.getDisplayName(TextStyle.FULL, NewZealand)} ${formatDateLabel(date)}"

/** The day picker: only the days the server allows, and what moving changes. */
@Composable
internal fun MoveSheet(move: MoveUi, onDismiss: () -> Unit, onPick: (LocalDate) -> Unit, onRetry: (String) -> Unit) {
    Sheet(visible = move != MoveUi.Closed, onDismissRequest = onDismiss, title = "Move this session") {
        Column(
            modifier = Modifier.verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            when (move) {
                MoveUi.Closed -> Unit

                is MoveUi.Loading -> {
                    SessionLine(move.workout)
                    Skeleton(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 120.dp),
                        contentDescription = "Loading the days you can move it to"
                    )
                }

                is MoveUi.Failed -> {
                    SessionLine(move.workout)
                    Problem(move.message)
                    Button(text = "Try again", onClick = { onRetry(move.workout.id) })
                }

                is MoveUi.Choose -> DayChoices(move, onPick)
            }
        }
    }
}

@Composable
private fun DayChoices(move: MoveUi.Choose, onPick: (LocalDate) -> Unit) {
    SessionLine(move.workout)
    if (move.dates.isEmpty()) {
        Text(text = move.unavailable ?: "No other day is free for this session.")
        return
    }
    Text(text = "Fuel targets change on both days.", colorRole = Role.OnSurfaceVariant)
    move.error?.let { Problem(it) }
    move.dates.forEach { date ->
        Button(
            text = if (date == move.movingTo) "Moving…" else formatDay(date),
            onClick = { onPick(date) },
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Tonal,
            enabled = move.movingTo == null
        )
    }
}

@Composable
private fun SessionLine(workout: PlannedWorkout) {
    val day = parseLocalDate(workout.date)?.let(::formatDay) ?: workout.date
    Column {
        Text(text = workout.title, role = TextRole.TitleMedium)
        Text(text = "Now on $day", colorRole = Role.OnSurfaceVariant)
    }
}

@Composable
private fun Problem(message: String) {
    Text(text = message, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
}

/** Under a session just moved: where it came from, what changed, and undo. */
@Composable
internal fun MovedNote(workout: PlannedWorkout, moved: MovedUi?, actions: TrainActions) {
    if (moved == null || moved.workoutId != workout.id) return
    Column(modifier = Modifier.padding(start = 6.dp, top = 12.dp)) {
        Text(
            text = "Moved from ${formatDay(moved.from)}. Fuel targets for both days have changed.",
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            colorRole = Role.OnSurfaceVariant
        )
        Button(
            text = "Undo move",
            onClick = actions.onUndoMove,
            style = ButtonStyle.Text,
            enabled = !moved.isUndoing
        )
    }
}
