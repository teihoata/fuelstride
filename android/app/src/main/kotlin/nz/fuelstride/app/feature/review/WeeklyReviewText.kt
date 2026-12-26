package nz.fuelstride.app.feature.review

import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.roundToLong
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.formatDurationSpoken
import nz.fuelstride.core.model.ReviewArea
import nz.fuelstride.core.model.ReviewFigure
import nz.fuelstride.core.model.ReviewGroceryBasis
import nz.fuelstride.core.model.ReviewUnit
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.design.Energy

/** A small figure under the findings, as shown and as TalkBack says it. */
internal data class ReviewTileUi(val label: String, val value: String, val energy: Energy, val spoken: String)

/** A finding's number split for the hero: the figure itself and what stands beside it. */
internal data class ReviewFigureUi(val number: String, val unit: String?) {
    val text: String get() = listOfNotNull(number, unit).joinToString(" ")
}

internal fun ReviewArea.energy(): Energy = when (this) {
    ReviewArea.TRAINING -> Energy.Stride
    ReviewArea.RECOVERY -> Energy.Dusk
    ReviewArea.FOOD -> Energy.Fuel
}

internal fun reviewWeekLabel(review: WeeklyReview): String = "Week of ${formatDate(review.weekStart)}"

private fun signed(value: Double, text: String): String = when {
    value > 0 -> "+$text"
    value < 0 -> "−$text"
    else -> text
}

private fun plural(count: Int, noun: String): String = if (count == 1) noun else "${noun}s"

private fun oneDecimal(value: Double): String = String.format(Locale.ROOT, "%.1f", value)

/** Whole dollars: a week's shopping is an estimate, and the server's sentence rounds it too. */
private fun wholeDollars(cents: Long): String = "$${(cents / CENTS_IN_DOLLAR).roundToLong()}"

internal fun figureUi(figure: ReviewFigure): ReviewFigureUi {
    val whole = figure.value.roundToInt()
    return when (figure.unit) {
        ReviewUnit.SESSIONS -> {
            val outOf = figure.outOf
            ReviewFigureUi(
                number = whole.toString(),
                unit = if (outOf == null) plural(whole, "session") else "of $outOf"
            )
        }

        ReviewUnit.PERCENT_CHANGE -> ReviewFigureUi("${signed(figure.value, abs(whole).toString())}%", null)

        ReviewUnit.POINTS -> ReviewFigureUi(whole.toString(), null)

        ReviewUnit.KG_CHANGE -> ReviewFigureUi(signed(figure.value, oneDecimal(abs(figure.value))), "kg")

        ReviewUnit.DAYS -> ReviewFigureUi(whole.toString(), plural(whole, "day"))

        ReviewUnit.CENTS -> ReviewFigureUi(wholeDollars(figure.value.roundToLong()), null)
    }
}

/** The numbers the findings have not already given. A zero is left out: it would only read as blame. */
internal fun reviewTiles(review: WeeklyReview): List<ReviewTileUi> {
    val told = review.findings.mapNotNull { it.figure?.unit }.toSet()
    val training = review.training
    return buildList {
        if (ReviewUnit.SESSIONS !in told && training.recordedSessions > 0) {
            val count = training.recordedSessions
            add(ReviewTileUi("Sessions", "$count", Energy.Stride, "$count ${plural(count, "session")}"))
        }
        if (training.minutes > 0) {
            val seconds = training.minutes * SECONDS_IN_MINUTE
            add(
                ReviewTileUi(
                    "Time",
                    formatDuration(seconds),
                    Energy.Stride,
                    "Training time ${formatDurationSpoken(seconds)}"
                )
            )
        }
        review.fitness?.let { fitness ->
            val change = signed(fitness.fitnessChange, oneDecimal(abs(fitness.fitnessChange)))
            val now = fitness.fitness.roundToInt()
            add(ReviewTileUi("Fitness", "$now", Energy.Stride, "Fitness $now, change $change"))
            val fatigue = fitness.fatigue.roundToInt()
            add(ReviewTileUi("Fatigue", "$fatigue", Energy.Dusk, "Fatigue $fatigue"))
        }
        review.readiness?.takeIf { ReviewUnit.POINTS !in told }?.let {
            add(ReviewTileUi("Readiness", "${it.average}", Energy.Dusk, "Average readiness ${it.average} out of 100"))
        }
        review.weight?.let {
            val kilograms = oneDecimal(it.weightKg)
            add(ReviewTileUi("Weight", "$kilograms kg", Energy.Dusk, "Weight $kilograms kilograms"))
        }
        if (ReviewUnit.DAYS !in told && review.meals.plannedMeals > 0) {
            val meals = review.meals.plannedMeals
            add(ReviewTileUi("Meals", "$meals", Energy.Fuel, "$meals ${plural(meals, "meal")} planned"))
        }
        review.groceries?.takeIf { ReviewUnit.CENTS !in told }?.let {
            val dollars = wholeDollars(it.cents)
            // Many foods have no price, so the tile says where its number comes from.
            val basis = if (it.basis == ReviewGroceryBasis.RECEIPTS) "receipts" else "estimate"
            add(ReviewTileUi("Groceries, $basis", dollars, Energy.Fuel, "Groceries, $basis, about $dollars"))
        }
    }
}

private const val SECONDS_IN_MINUTE: Double = 60.0
private const val CENTS_IN_DOLLAR: Double = 100.0
