package nz.fuelstride.app.feature.train

import java.time.LocalDate

internal data class TrainActions(
    val onRetry: () -> Unit = {},
    val onSelectDay: (LocalDate) -> Unit = {},
    val onPreviousWeek: () -> Unit = {},
    val onNextWeek: () -> Unit = {},
    /** The session to open and the key of the shape it opens from. */
    val onOpenPlanned: (id: String, from: String) -> Unit = { _, _ -> },
    val onOpenWorkout: (String) -> Unit = {},
    val onOpenProposal: (String) -> Unit = {},
    val onStartGenerate: () -> Unit = {},
    val onStopPlan: () -> Unit = {},
    val onOpenGoal: () -> Unit = {},
    val onOpenReview: () -> Unit = {},
    val onDismissNotice: () -> Unit = {},
    val onDone: (String) -> Unit = {},
    val onSkip: (String) -> Unit = {},
    val onMove: (String) -> Unit = {},
    val onUndoMove: () -> Unit = {}
)
