package nz.fuelstride.app.feature.today

import java.time.LocalDate
import nz.fuelstride.app.feature.review.energy
import nz.fuelstride.app.feature.review.reviewWeekLabel
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.design.Energy

/** The week that has just ended, as Today points to it. */
internal data class TodayReviewUi(val eyebrow: String, val headline: String, val detail: String, val energy: Energy)

/** Whether [review] is of the week that ended last Sunday, and not one saved before it. */
internal fun isLastWeek(review: WeeklyReview, today: LocalDate): Boolean {
    val monday = today.minusDays(today.dayOfWeek.ordinal.toLong())
    return review.weekStart == monday.minusWeeks(1).toString()
}

/** Last week's review until it is opened here: its headline is all Today says of it. */
internal fun todayReviewUi(review: WeeklyReview?, openedWeek: String?, today: LocalDate): TodayReviewUi? {
    val waiting = review?.takeIf { isLastWeek(it, today) && it.weekStart > openedWeek.orEmpty() }
    val headline = waiting?.findings?.firstOrNull() ?: return null
    return TodayReviewUi(
        eyebrow = reviewWeekLabel(waiting),
        headline = headline.title,
        detail = headline.detail,
        energy = headline.area.energy()
    )
}
