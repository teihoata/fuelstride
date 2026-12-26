package nz.fuelstride.app.feature.review

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import nz.fuelstride.core.model.ReviewAction
import nz.fuelstride.core.model.ReviewArea
import nz.fuelstride.core.model.ReviewFigure
import nz.fuelstride.core.model.ReviewFinding
import nz.fuelstride.core.model.ReviewFitness
import nz.fuelstride.core.model.ReviewGroceries
import nz.fuelstride.core.model.ReviewGroceryBasis
import nz.fuelstride.core.model.ReviewLoadWeek
import nz.fuelstride.core.model.ReviewMeals
import nz.fuelstride.core.model.ReviewReadiness
import nz.fuelstride.core.model.ReviewReadinessDay
import nz.fuelstride.core.model.ReviewSuggestion
import nz.fuelstride.core.model.ReviewTraining
import nz.fuelstride.core.model.ReviewUnit
import nz.fuelstride.core.model.ReviewWeight
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.repository.Loadable

/** Weeks as the server words them; the great one is the contract's own example. */
internal object ReviewSamples {
    val great = WeeklyReview(
        weekStart = "2026-12-14",
        weekEnd = "2026-12-20",
        previousWeekStart = "2026-12-07",
        quiet = false,
        findings = listOf(
            ReviewFinding(
                "all_sessions_done",
                ReviewArea.TRAINING,
                "Every session done.",
                "4 planned sessions, done. 3 h 25 min recorded in all.",
                ReviewFigure(4.0, ReviewUnit.SESSIONS, 4)
            ),
            ReviewFinding(
                "readiness_good",
                ReviewArea.RECOVERY,
                "You recovered well.",
                "Readiness averaged 74 out of 100 over 7 days.",
                ReviewFigure(74.0, ReviewUnit.POINTS)
            ),
            ReviewFinding(
                "load_steady",
                ReviewArea.TRAINING,
                "Steady training.",
                "Your training load was close to your recent weeks.",
                ReviewFigure(7.0, ReviewUnit.PERCENT_CHANGE)
            ),
            ReviewFinding(
                "meals_planned",
                ReviewArea.FOOD,
                "Meals were sorted.",
                "21 meals planned across 7 days.",
                ReviewFigure(7.0, ReviewUnit.DAYS)
            )
        ),
        suggestion = ReviewSuggestion(
            ReviewAction.ASK_COACH,
            "Talk through this week.",
            "Your training and meals are planned. The coach can check they still fit.",
            "2026-12-21",
            "How was my week, and should anything in this week’s plan change?"
        ),
        training = ReviewTraining(4, 4, 5, 205, 320.0, 300.0, 7),
        fitness = ReviewFitness(41.2, 0.8, 45.6),
        readiness = ReviewReadiness(74, 7),
        weight = ReviewWeight(72.4, -0.3),
        meals = ReviewMeals(21, 7),
        groceries = ReviewGroceries(ReviewGroceryBasis.ESTIMATE, 14_250, 2, 18_000),
        loadWeeks = listOf(260.0, 285.0, 310.0, 280.0, 325.0, 320.0).zip(
            listOf("2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14")
        ) { load, week -> ReviewLoadWeek(week, load) },
        readinessDays = listOf(71, 76, 68, 74, 77, 72, 80).mapIndexed { index, score ->
            ReviewReadinessDay("2026-12-${14 + index}", score)
        }
    )

    /** A sick week: nothing recorded, and no number anywhere. */
    val quiet = WeeklyReview(
        weekStart = "2026-12-14",
        weekEnd = "2026-12-20",
        previousWeekStart = "2026-12-07",
        quiet = true,
        findings = listOf(
            ReviewFinding(
                "quiet_week",
                ReviewArea.RECOVERY,
                "A quiet week.",
                "Not much was recorded, and that is fine. Pick up from where you are."
            )
        ),
        suggestion = ReviewSuggestion(
            ReviewAction.PLAN_MEALS,
            "Plan this week’s meals.",
            "There are no meals planned for this week yet.",
            "2026-12-21"
        ),
        training = ReviewTraining(0, 0, 0, 0, 0.0),
        meals = ReviewMeals(0, 0),
        loadWeeks = emptyList(),
        readinessDays = emptyList()
    )

    val weekBefore = great.copy(
        weekStart = "2026-12-07",
        weekEnd = "2026-12-13",
        previousWeekStart = null,
        nextWeekStart = "2026-12-14",
        suggestion = null
    )
}

internal class FakeReviewGateway(
    private val weeks: Map<String?, Flow<Loadable<WeeklyReview>>> = mapOf(
        null to flowOf(Loadable.Content(ReviewSamples.great, isStale = false)),
        "2026-12-07" to flowOf(Loadable.Content(ReviewSamples.weekBefore, isStale = false)),
        "2026-12-14" to flowOf(Loadable.Content(ReviewSamples.great, isStale = false))
    )
) : ReviewGateway {
    val asked = mutableListOf<String?>()
    val opened = mutableListOf<String>()

    override fun review(weekStart: String?): Flow<Loadable<WeeklyReview>> {
        asked += weekStart
        return weeks.getValue(weekStart)
    }

    override fun openedWeek(): String? = opened.maxOrNull()

    override fun markOpened(weekStart: String) {
        opened += weekStart
    }
}
