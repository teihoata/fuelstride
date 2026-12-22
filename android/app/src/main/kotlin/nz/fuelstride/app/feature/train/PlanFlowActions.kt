package nz.fuelstride.app.feature.train

internal data class PlanFlowActions(
    val onBack: () -> Unit = {},
    val onConfirm: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onAccept: () -> Unit = {},
    val onReject: () -> Unit = {},
    val onConnectAi: () -> Unit = {}
)
