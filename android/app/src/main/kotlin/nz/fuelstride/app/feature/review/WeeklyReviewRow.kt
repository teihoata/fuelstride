package nz.fuelstride.app.feature.review

import androidx.compose.runtime.Composable
import nz.fuelstride.design.Energy
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.ListGroup
import nz.fuelstride.design.ListRow

/** Where the review lives once it has left Today: above Train's trends. */
@Composable
internal fun WeeklyReviewRow(onClick: () -> Unit) {
    ListGroup {
        ListRow(
            headline = "Your week",
            supportingText = "Last week and the ones before",
            leadingSymbol = FuelstrideSymbols.CalendarMonth,
            trailingSymbol = FuelstrideSymbols.ChevronRight,
            leadingEnergy = Energy.Stride,
            onClick = onClick
        )
    }
}
