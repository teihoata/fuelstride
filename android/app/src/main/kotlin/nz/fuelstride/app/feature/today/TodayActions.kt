package nz.fuelstride.app.feature.today

import nz.fuelstride.app.navigation.TopLevelDestination

internal data class TodayActions(
    val onRetry: () -> Unit = {},
    val onDone: (String) -> Unit = {},
    val onSkip: (String) -> Unit = {},
    val onDismissNotice: () -> Unit = {},
    val onOpenTrain: () -> Unit = {},
    val onOpenFuel: () -> Unit = {},
    val onOpenCoach: () -> Unit = {},
    val onRefuelEaten: () -> Unit = {},
    val onOpenReview: () -> Unit = {},
    val onOpenShop: () -> Unit = {},
    val onOpenSettings: () -> Unit = {}
)

/** Where the Today screen sends the person: the other tabs its tiles open, Settings and the weekly review. */
internal data class TodayNavigation(
    val openTab: (TopLevelDestination) -> Unit = {},
    val openSettings: () -> Unit = {},
    val openReview: () -> Unit = {}
)
