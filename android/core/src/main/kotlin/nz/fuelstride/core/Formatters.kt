package nz.fuelstride.core

import java.math.BigDecimal
import java.text.NumberFormat
import java.time.DateTimeException
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import nz.fuelstride.core.model.EnergyUnit

private val NewZealand: Locale = Locale.forLanguageTag("en-NZ")
private val DisplayDate: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.ROOT)
private const val KM_PER_MILE: Double = 1.609344
private const val KJ_PER_KCAL: Double = 4.184
private const val METRES_PER_KM: Double = 1000.0
private const val SECONDS_PER_MINUTE: Long = 60
private const val SECONDS_PER_HOUR: Long = 3600

/** Which distance unit [formatDistance] should display. */
public enum class DistanceUnit {
    KM,
    MI
}

/**
 * Formats a contract `LocalDate` (`YYYY-MM-DD`) as `dd/mm/yyyy` for en-NZ display.
 *
 * Throws [IllegalArgumentException] when the input is not a valid calendar date.
 */
public fun formatDate(localDate: String): String = try {
    LocalDate.parse(localDate).format(DisplayDate)
} catch (e: DateTimeException) {
    throw IllegalArgumentException("Invalid local date: $localDate", e)
}

/**
 * Formats a duration in seconds compactly for en-NZ display: `45s`, `12m 30s`, `1h 5m` or
 * `2h 1m 9s`.
 */
public fun formatDuration(totalSeconds: Double): String {
    require(totalSeconds.isFinite() && totalSeconds >= 0) {
        "Duration must be a finite number of seconds, zero or more"
    }
    val total = Math.round(totalSeconds)
    val hours = total / SECONDS_PER_HOUR
    val minutes = (total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE
    val seconds = total % SECONDS_PER_MINUTE
    val parts = mutableListOf<String>()
    if (hours > 0) parts.add("${hours}h")
    if (minutes > 0) parts.add("${minutes}m")
    if (seconds > 0 || parts.isEmpty()) parts.add("${seconds}s")
    return parts.joinToString(" ")
}

/**
 * Spells a duration out for screen readers: `40 minutes`, `1 hour 5 minutes`, `12 minutes 30
 * seconds`.
 */
public fun formatDurationSpoken(totalSeconds: Double): String {
    require(totalSeconds.isFinite() && totalSeconds >= 0) {
        "Duration must be a finite number of seconds, zero or more"
    }
    val total = Math.round(totalSeconds)
    val hours = total / SECONDS_PER_HOUR
    val minutes = (total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE
    val seconds = total % SECONDS_PER_MINUTE
    val parts = mutableListOf<String>()
    if (hours > 0) parts.add(counted(hours, "hour"))
    if (minutes > 0) parts.add(counted(minutes, "minute"))
    if (seconds > 0 || parts.isEmpty()) parts.add(counted(seconds, "second"))
    return parts.joinToString(" ")
}

private fun counted(count: Long, unit: String): String = if (count == 1L) "1 $unit" else "$count ${unit}s"

/**
 * Formats a distance stored in metres for en-NZ display. Metric is the default: under a kilometre
 * is shown in metres, otherwise in km to two decimal places. [DistanceUnit.MI] always shows miles
 * to two decimal places.
 */
public fun formatDistance(metres: Double, unit: DistanceUnit = DistanceUnit.KM): String {
    require(metres.isFinite() && metres >= 0) {
        "Distance must be a finite number of metres, zero or more"
    }
    return when {
        unit == DistanceUnit.MI -> {
            val miles = (metres / METRES_PER_KM) / KM_PER_MILE
            String.format(Locale.ROOT, "%.2f mi", miles)
        }

        metres < METRES_PER_KM -> "${Math.round(metres)} m"

        else -> String.format(Locale.ROOT, "%.2f km", metres / METRES_PER_KM)
    }
}

/** Formats integer New Zealand cents as an en-NZ NZD amount, for example `$12.50`. */
public fun formatMoney(cents: Long): String {
    val amount = BigDecimal.valueOf(cents).movePointLeft(2)
    return NumberFormat.getCurrencyInstance(NewZealand).format(amount)
}

/** Formats an energy amount stored in kilojoules as kilojoules (`2,600 kJ`). */
public fun formatEnergyKilojoules(kilojoules: Double): String {
    require(kilojoules.isFinite()) { "Energy must be a finite number of kilojoules" }
    val formatted = NumberFormat.getIntegerInstance(NewZealand).format(Math.round(kilojoules))
    return "$formatted kJ"
}

/** Formats an energy amount stored in kilojoules as kilocalories (`621 kcal`). */
public fun formatKilocalories(kilojoules: Double): String {
    require(kilojoules.isFinite()) { "Energy must be a finite number of kilojoules" }
    val kilocalories = Math.round(kilojoules / KJ_PER_KCAL)
    val formatted = NumberFormat.getIntegerInstance(NewZealand).format(kilocalories)
    return "$formatted kcal"
}

/**
 * Formats a fluid amount: litres with one decimal from 1 L up (`2.5 L`), whole millilitres below
 * (`750 ml`).
 */
public fun formatFluid(millilitres: Double): String {
    require(millilitres.isFinite() && millilitres >= 0) { "Fluid must be a finite number of millilitres, zero or more" }
    val whole = Math.round(millilitres)
    return if (whole >= ML_PER_LITRE) {
        String.format(Locale.ROOT, "%.1f L", whole / ML_PER_LITRE.toDouble())
    } else {
        "$whole ml"
    }
}

private const val ML_PER_LITRE = 1000L

/** Formats an energy amount stored in kilojoules using the person's preferred unit. */
public fun formatEnergy(kilojoules: Double, unit: EnergyUnit = EnergyUnit.KJ): String = when (unit) {
    EnergyUnit.KJ -> formatEnergyKilojoules(kilojoules)
    EnergyUnit.KCAL -> formatKilocalories(kilojoules)
}
