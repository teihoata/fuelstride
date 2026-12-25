package nz.fuelstride.app.feature.review

/** What the weekly review can ask for. */
internal data class WeeklyReviewActions(
    val onBack: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onPrevious: () -> Unit = {},
    val onNext: () -> Unit = {},
    val onPlanMeals: () -> Unit = {},
    val onAskCoach: (message: String?) -> Unit = {}
)
