package nz.fuelstride.app.feature.coach

import kotlinx.coroutines.flow.MutableStateFlow

/** Lets another screen put a question in the coach's message box. The person still sends it. */
object CoachSignals {
    val draft: MutableStateFlow<String?> = MutableStateFlow(null)
}
