package nz.fuelstride.app.feature.train

import java.time.LocalDate

internal data class TrainActions(
    val onRetry: () -> Unit = {},
    val onSelectDay: (LocalDate) -> Unit = {},
    val onPreviousWeek: () -> Unit = {},
    val onNextWeek: () -> Unit = {},
    val onOpenPlanned: (String) -> Unit = {},
    val onOpenWorkout: (String) -> Unit = {},
    val onOpenProposal: (String) -> Unit = {},
    val onStartGenerate: () -> Unit = {},
    val onDismissNotice: () -> Unit = {},
    val onDone: (String) -> Unit = {},
    val onSkip: (String) -> Unit = {}
)
