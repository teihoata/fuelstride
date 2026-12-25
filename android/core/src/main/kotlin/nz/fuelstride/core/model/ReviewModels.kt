package nz.fuelstride.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** What a finding is about, which decides its colour. */
@Serializable
public enum class ReviewArea {
    @SerialName("training")
    TRAINING,

    @SerialName("recovery")
    RECOVERY,

    @SerialName("food")
    FOOD
}

@Serializable
public enum class ReviewUnit {
    @SerialName("sessions")
    SESSIONS,

    @SerialName("percent_change")
    PERCENT_CHANGE,

    @SerialName("points")
    POINTS,

    @SerialName("kg_change")
    KG_CHANGE,

    @SerialName("days")
    DAYS,

    @SerialName("cents")
    CENTS
}

@Serializable
public enum class ReviewAction {
    @SerialName("plan_meals")
    PLAN_MEALS,

    @SerialName("ask_coach")
    ASK_COACH
}

@Serializable
public enum class ReviewGroceryBasis {
    @SerialName("receipts")
    RECEIPTS,

    @SerialName("estimate")
    ESTIMATE
}

@Serializable
public data class ReviewFigure(public val value: Double, public val unit: ReviewUnit, public val outOf: Int? = null)

/** One plain finding, in the server's words. [figure] is absent where a number would read as blame. */
@Serializable
public data class ReviewFinding(
    public val rule: String,
    public val area: ReviewArea,
    public val title: String,
    public val detail: String,
    public val figure: ReviewFigure? = null
)

/** The one suggestion for the week starting [weekStart]. [message] is what to put to the coach. */
@Serializable
public data class ReviewSuggestion(
    public val action: ReviewAction,
    public val title: String,
    public val detail: String,
    public val weekStart: String,
    public val message: String? = null
)

@Serializable
public data class ReviewTraining(
    public val plannedSessions: Int,
    public val doneSessions: Int,
    public val recordedSessions: Int,
    public val minutes: Int,
    public val load: Double,
    public val usualLoad: Double? = null,
    public val loadChangePct: Int? = null
)

@Serializable
public data class ReviewFitness(
    public val fitness: Double,
    public val fitnessChange: Double,
    public val fatigue: Double
)

@Serializable
public data class ReviewReadiness(public val average: Int, public val days: Int)

@Serializable
public data class ReviewWeight(public val weightKg: Double, public val changeKg: Double)

@Serializable
public data class ReviewMeals(public val plannedMeals: Int, public val plannedDays: Int)

@Serializable
public data class ReviewGroceries(
    public val basis: ReviewGroceryBasis,
    public val cents: Long,
    public val unpricedItems: Int,
    public val budgetCents: Long? = null
)

@Serializable
public data class ReviewLoadWeek(public val weekStart: String, public val load: Double)

@Serializable
public data class ReviewReadinessDay(public val date: String, public val score: Int)

/** One finished Monday-to-Sunday week. The newest has no [nextWeekStart] and holds the [suggestion]. */
@Serializable
public data class WeeklyReview(
    public val weekStart: String,
    public val weekEnd: String,
    public val previousWeekStart: String? = null,
    public val nextWeekStart: String? = null,
    public val quiet: Boolean,
    public val findings: List<ReviewFinding>,
    public val suggestion: ReviewSuggestion? = null,
    public val training: ReviewTraining,
    public val fitness: ReviewFitness? = null,
    public val readiness: ReviewReadiness? = null,
    public val weight: ReviewWeight? = null,
    public val meals: ReviewMeals,
    public val groceries: ReviewGroceries? = null,
    public val loadWeeks: List<ReviewLoadWeek>,
    public val readinessDays: List<ReviewReadinessDay>
)

/** [weekStart] is a Monday; without one the answer is the newest finished week. */
@Serializable
public data class WeeklyReviewQuery(public val weekStart: String? = null)

@Serializable
public data class GetWeeklyReviewRequest(public val query: WeeklyReviewQuery)
