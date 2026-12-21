package nz.fuelstride.core

import java.text.NumberFormat
import java.util.Locale

private val NewZealand: Locale = Locale.forLanguageTag("en-NZ")

/**
 * Formats a kilojoule amount for display, using `en-NZ` digit grouping and the metric unit.
 *
 * For example, `12345` becomes `12,345 kJ`.
 */
public fun formatKilojoules(kilojoules: Long): String {
    val amount = NumberFormat.getIntegerInstance(NewZealand).format(kilojoules)
    return "$amount kJ"
}
