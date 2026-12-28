package nz.fuelstride.app.feature.today

import androidx.compose.runtime.Composable
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** Says which drivers had nothing to go on, so their points are not read as a measurement. */
@Composable
internal fun NoReadingNote(readiness: ReadinessUi) {
    val note = noReadingNote((readiness as? ReadinessUi.Ready)?.noReading.orEmpty()) ?: return
    Text(text = note, role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
}

internal fun noReadingNote(missing: List<String>): String? {
    if (missing.isEmpty()) return null
    val names = when (missing.size) {
        1 -> missing.single()
        else -> "${missing.dropLast(1).joinToString(", ")} or ${missing.last()}"
    }
    val counted = if (missing.size == 1) "it counts" else "each counts"
    return "No $names reading today, so $counted as average."
}
