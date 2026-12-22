package nz.fuelstride.app.feature.train

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.unit.dp
import java.time.ZoneId
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyField
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.LoadSkyline
import nz.fuelstride.design.Role
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.chromeInsets
import nz.fuelstride.design.fieldScrim

internal const val SKYLINE_TAG: String = "train-skyline"

/** The short hero on `field.stride`: the week as a statement, its skyline on the bottom edge (§9.2). */
@Composable
internal fun TrainHero(content: TrainContent, actions: TrainActions, zone: ZoneId, pulse: Int) {
    val chrome = chromeInsets()
    val week = skylineWeek(content) { workoutLocalDate(it, zone) }
    EnergyField(energy = Energy.Stride, modifier = Modifier.fillMaxWidth(), pulse = pulse) {
        // One scrim over the whole hero, so it never ends in a visible edge.
        Column(
            modifier = Modifier
                .fieldScrim()
                .semantics { isTraversalGroup = true }
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = chrome.top + 8.dp, start = 20.dp, end = 8.dp)
            ) {
                WeekHeader(content, actions)
                Statement(
                    text = weekStatement(content),
                    modifier = Modifier
                        .padding(end = 12.dp)
                        .semantics { heading() },
                    colorRole = Role.OnField
                )
            }
            // The skyline is the screen's one obvious thing, so TalkBack reaches it first.
            LoadSkyline(
                loads = week.loads,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 16.dp)
                    .padding(horizontal = 12.dp)
                    .height(184.dp)
                    .testTag(SKYLINE_TAG)
                    .semantics {
                        isTraversalGroup = true
                        traversalIndex = -1f
                    },
                todayIndex = week.todayIndex,
                selectedIndex = week.selectedIndex,
                onSelect = { index -> content.weekDays.getOrNull(index)?.let { actions.onSelectDay(it.date) } },
                labels = week.letters,
                onField = true,
                descriptions = week.descriptions
            )
        }
    }
}

/** The week's eyebrow and arrows. Large text gets the arrows on their own line. */
@Composable
private fun WeekHeader(content: TrainContent, actions: TrainActions) {
    val arrows: @Composable () -> Unit = {
        Row {
            IconButton(
                symbol = FuelstrideSymbols.ArrowBack,
                contentDescription = "Previous week",
                onClick = actions.onPreviousWeek,
                role = Role.OnField
            )
            IconButton(
                symbol = FuelstrideSymbols.ArrowForward,
                contentDescription = "Next week",
                onClick = actions.onNextWeek,
                role = Role.OnField
            )
        }
    }
    val eyebrow: @Composable (Modifier) -> Unit = { modifier ->
        Text(
            text = weekEyebrow(content),
            modifier = modifier,
            role = TextRole.Eyebrow,
            colorRole = Role.OnField,
            tabularNumbers = true
        )
    }
    if (LocalDensity.current.fontScale > LARGE_FONT_SCALE) {
        eyebrow(Modifier.padding(end = 12.dp))
        arrows()
    } else {
        Row(verticalAlignment = Alignment.CenterVertically) {
            eyebrow(Modifier.weight(1f))
            arrows()
        }
    }
}
