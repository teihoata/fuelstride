package nz.fuelstride.app.feature.review

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.app.feature.train.formatLoad
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.design.Card
import nz.fuelstride.design.Energy
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.TrendChart
import nz.fuelstride.design.accentRole

/** Fewer points than this make a line that says nothing. */
private const val MIN_CHART_POINTS: Int = 3

@Composable
internal fun LoadChart(review: WeeklyReview) {
    val weeks = review.loadWeeks
    if (weeks.size < MIN_CHART_POINTS) return
    ChartCard(
        title = "Training load by week",
        energy = Energy.Stride,
        values = weeks.map { it.load.toFloat() },
        first = weeks.first().weekStart,
        last = weeks.last().weekStart
    )
}

@Composable
internal fun ReadinessChart(review: WeeklyReview) {
    val days = review.readinessDays
    if (days.size < MIN_CHART_POINTS) return
    ChartCard(
        title = "Readiness by day",
        energy = Energy.Dusk,
        values = days.map { it.score.toFloat() },
        first = days.first().date,
        last = days.last().date
    )
}

@Composable
private fun ChartCard(title: String, energy: Energy, values: List<Float>, first: String, last: String) {
    Card(modifier = Modifier.fillMaxWidth()) {
        Text(text = title, role = TextRole.Eyebrow, colorRole = energy.accentRole())
        TrendChart(
            values = values,
            modifier = Modifier.padding(top = GAP),
            label = title,
            valueFormatter = { formatLoad(it.toDouble()) },
            role = energy.accentRole()
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            listOf(first, last).forEach {
                Text(
                    text = formatDate(it),
                    role = TextRole.LabelSmall,
                    colorRole = Role.OnSurfaceVariant,
                    tabularNumbers = true
                )
            }
        }
    }
}
