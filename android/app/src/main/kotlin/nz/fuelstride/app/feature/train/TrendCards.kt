package nz.fuelstride.app.feature.train

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.FitnessTrendDay
import nz.fuelstride.core.model.FitnessTrendResponse
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.design.Card
import nz.fuelstride.design.Chip
import nz.fuelstride.design.Energy
import nz.fuelstride.design.LocalEnergy
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.TrendChart
import nz.fuelstride.design.accentRole

private const val TREND_UNAVAILABLE = "Couldn't load this trend. Try again when you're online."

/** Fitness and fatigue, both the server's numbers, with today's form under them. */
@Composable
internal fun FitnessTrends(fitness: Loadable<FitnessTrendResponse>) {
    // Nothing but zeros is an account with no training, not a trend to draw.
    val days = (fitness as? Loadable.Content)?.data?.days.orEmpty()
        .takeIf { all -> all.any { it.fitness > 0 } }.orEmpty()
    val message = if (fitness is Loadable.Error) TREND_UNAVAILABLE else "No training yet."
    val loading = fitness is Loadable.Loading
    FitnessCard("Fitness", days, days.map { it.fitness }, Energy.Stride, loading, message)
    FitnessCard("Fatigue", days, days.map { it.fatigue }, Energy.Dusk, loading, message)
    days.lastOrNull()?.let { latest ->
        Text(
            text = "Fitness is your 42-day load; fatigue is your 7-day load. ${formText(latest.form)}",
            colorRole = Role.OnSurfaceVariant,
            tabularNumbers = true
        )
    }
}

@Composable
private fun FitnessCard(
    title: String,
    days: List<FitnessTrendDay>,
    values: List<Double>,
    energy: Energy,
    loading: Boolean,
    emptyMessage: String
) {
    Card {
        Text(text = title, role = TextRole.Eyebrow, colorRole = energy.accentRole())
        when {
            loading -> ChartSkeleton(title)

            days.isEmpty() -> Message(emptyMessage)

            else -> {
                TrendChart(
                    values = values.map { it.toFloat() },
                    modifier = Modifier.padding(top = 12.dp),
                    label = title,
                    valueFormatter = { "${formatLoad(it.toDouble())} load" },
                    role = energy.accentRole()
                )
                DateRange(
                    first = parseLocalDate(days.first().date)?.let(::formatDateLabel).orEmpty(),
                    last = parseLocalDate(days.last().date)?.let(::formatDateLabel).orEmpty()
                )
            }
        }
    }
}

/** Weight, sleep or HRV over a range the person picks. Days without a reading are gaps. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun HealthTrendCard(measure: HealthMeasure, daily: Loadable<DailyResponse>, today: LocalDate) {
    var range by rememberSaveable(measure) { mutableStateOf(TrendRange.FOUR_WEEKS) }
    // Weight is not a recovery measure, so only sleep and HRV take Dusk.
    val energy = if (measure == HealthMeasure.WEIGHT) Energy.Stride else Energy.Dusk
    Card {
        Text(text = measure.title, role = TextRole.Eyebrow, colorRole = energy.accentRole())
        // Chips wrap onto a second line at large text, where a segmented row would break words.
        CompositionLocalProvider(LocalEnergy provides energy) {
            FlowRow(
                modifier = Modifier
                    .padding(top = 8.dp)
                    .selectableGroup(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                TrendRange.entries.forEach {
                    Chip(label = it.label, onClick = { range = it }, selected = it == range)
                }
            }
        }
        when (daily) {
            is Loadable.Loading -> ChartSkeleton(measure.title)

            is Loadable.Error -> Message(TREND_UNAVAILABLE)

            else -> {
                val days = (daily as? Loadable.Content)?.data?.days.orEmpty()
                val trend = healthTrend(measure, range, days, today)
                val empty = trend.emptyMessage
                if (empty != null) {
                    Message(empty)
                } else {
                    TrendChart(
                        values = trend.values,
                        modifier = Modifier.padding(top = 12.dp),
                        label = measure.title,
                        valueFormatter = { measure.text(it.toDouble()) },
                        role = energy.accentRole(),
                        spokenSummary = trend.spokenSummary
                    )
                    DateRange(formatDateLabel(trend.firstDate), formatDateLabel(trend.lastDate))
                }
            }
        }
    }
}

@Composable
private fun Message(text: String) {
    Text(text = text, modifier = Modifier.padding(top = 12.dp), colorRole = Role.OnSurfaceVariant)
}

@Composable
private fun ChartSkeleton(title: String) {
    Skeleton(
        modifier = Modifier
            .padding(top = 12.dp)
            .fillMaxWidth()
            .height(150.dp),
        contentDescription = "Loading the $title trend"
    )
}

/** The first and last dates under a chart. */
@Composable
internal fun DateRange(first: String, last: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        listOf(first, last).forEach {
            Text(text = it, role = TextRole.LabelSmall, colorRole = Role.OnSurfaceVariant, tabularNumbers = true)
        }
    }
}
