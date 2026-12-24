package nz.fuelstride.app.feature.goal

import androidx.compose.runtime.Composable
import java.time.LocalDate
import nz.fuelstride.core.model.Goal
import nz.fuelstride.design.Energy
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.ListGroup
import nz.fuelstride.design.ListRow

/** The goal in one line: its title and, if it has one, its date. */
internal fun goalSummaryText(goal: Goal?): String {
    if (goal == null) return "Add a goal"
    val date = goal.targetDate?.let { LocalDate.parse(it) }
        ?.let { "%02d/%02d/%04d".format(it.dayOfMonth, it.monthValue, it.year) }
    return listOfNotNull(goal.title, date).joinToString(" · ")
}

/** The goal in use, opening the form filled in. */
@Composable
internal fun GoalRow(summary: String, onClick: () -> Unit) {
    ListGroup {
        ListRow(
            headline = "Goal",
            supportingText = summary,
            leadingSymbol = FuelstrideSymbols.Bolt,
            trailingSymbol = FuelstrideSymbols.ChevronRight,
            leadingEnergy = Energy.Stride,
            onClick = onClick
        )
    }
}
