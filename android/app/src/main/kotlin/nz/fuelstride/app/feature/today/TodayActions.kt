package nz.fuelstride.app.feature.today

internal data class TodayActions(
    val onRetry: () -> Unit = {},
    val onDone: (String) -> Unit = {},
    val onSkip: (String) -> Unit = {},
    val onDismissNotice: () -> Unit = {}
)
