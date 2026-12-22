package nz.fuelstride.design

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback

/**
 * Haptic feedback helpers from docs/DESIGN_LANGUAGE.md §6.
 *
 * [selection] on toggles and pickers, [success] on completing a workout or ticking the last
 * grocery item, [warning] on destructive confirms. Never on scroll.
 */
public class FuelstrideHaptics internal constructor(private val feedback: HapticFeedback) {
    /** A light tick for toggles and pickers. */
    public fun selection() {
        feedback.performHapticFeedback(HapticFeedbackType.SegmentTick)
    }

    /** A light tap for ticking off a grocery item. */
    public fun tick() {
        feedback.performHapticFeedback(HapticFeedbackType.TextHandleMove)
    }

    /** A confirm pulse for completing an action. */
    public fun success() {
        feedback.performHapticFeedback(HapticFeedbackType.Confirm)
    }

    /** A warning pulse before a destructive action. */
    public fun warning() {
        feedback.performHapticFeedback(HapticFeedbackType.Reject)
    }
}

/** Returns the haptics helper bound to the current platform haptic feedback. */
@Composable
public fun rememberFuelstrideHaptics(): FuelstrideHaptics {
    val feedback = LocalHapticFeedback.current
    return remember(feedback) { FuelstrideHaptics(feedback) }
}
