package nz.fuelstride.app.feature.train

import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.roundToInt
import nz.fuelstride.core.model.DailySummary

private const val FOUR_WEEKS_DAYS = 28
private const val THREE_MONTHS_DAYS = 91
private const val YEAR_DAYS = 365

/** How far back a weight, sleep or HRV trend looks. */
internal enum class TrendRange(val days: Int, val label: String, val phrase: String) {
    FOUR_WEEKS(FOUR_WEEKS_DAYS, "4 weeks", "last 4 weeks"),
    THREE_MONTHS(THREE_MONTHS_DAYS, "3 months", "last 3 months"),
    YEAR(YEAR_DAYS, "1 year", "last year")
}

/** A measure from the daily summaries that Train charts. */
internal enum class HealthMeasure(val title: String, val minimumDays: Int, private val needsMore: String) {
    WEIGHT("Weight", 2, "Needs two weigh-ins."),
    SLEEP("Sleep", DAYS_IN_A_WEEK, "Needs a week of sleep data."),
    HRV("Heart rate variability", DAYS_IN_A_WEEK, "Needs a week of HRV data.");

    fun needsMoreMessage(): String = needsMore

    fun noneMessage(range: TrendRange): String {
        val what = when (this) {
            WEIGHT -> "No weigh-ins"
            SLEEP -> "No sleep recorded"
            HRV -> "No HRV recorded"
        }
        return "$what in the ${range.phrase}."
    }

    fun value(day: DailySummary): Double? = when (this) {
        WEIGHT -> day.weightKg
        SLEEP -> day.sleepS?.takeIf { it > 0 }
        HRV -> day.hrvMs
    }

    /** A value as written on the chart: "72.4 kg", "7 h 5 min", "62 ms". */
    fun text(value: Double): String = when (this) {
        WEIGHT -> "${oneDecimal(value)} kg"

        SLEEP -> hoursAndMinutes(value).let { (hours, minutes) ->
            if (minutes == 0) "$hours h" else "$hours h $minutes min"
        }

        HRV -> "${value.roundToInt()} ms"
    }

    /** The same value as TalkBack should say it. */
    fun spoken(value: Double): String = when (this) {
        WEIGHT -> "${oneDecimal(value)} kilograms"
        SLEEP -> spokenDuration(value)
        HRV -> "${value.roundToInt()} milliseconds"
    }
}

/**
 * One measure over one range: one entry per day of the range, null where nothing was recorded, so
 * missing days are gaps. [emptyMessage] says why there is no chart.
 */
internal data class HealthTrend(
    val values: List<Float?>,
    val firstDate: LocalDate,
    val lastDate: LocalDate,
    val emptyMessage: String?,
    val spokenSummary: String
)

internal fun healthTrend(
    measure: HealthMeasure,
    range: TrendRange,
    days: List<DailySummary>,
    today: LocalDate
): HealthTrend {
    val first = today.minusDays(range.days - 1L)
    val oldest = today.minusDays(TrendRange.YEAR.days - 1L)
    val recorded = days.mapNotNull { day ->
        val date = parseLocalDate(day.date) ?: return@mapNotNull null
        val value = measure.value(day) ?: return@mapNotNull null
        if (date.isBefore(oldest) || date.isAfter(today)) null else date to value
    }.sortedBy { it.first }
    val inRange = recorded.filter { !it.first.isBefore(first) }
    val empty = when {
        recorded.size < measure.minimumDays -> measure.needsMoreMessage()
        inRange.isEmpty() -> measure.noneMessage(range)
        else -> null
    }
    val values = MutableList<Float?>(range.days) { null }
    if (empty == null) {
        inRange.forEach { (date, value) -> values[ChronoUnit.DAYS.between(first, date).toInt()] = value.toFloat() }
    }
    return HealthTrend(
        values = values,
        firstDate = first,
        lastDate = today,
        emptyMessage = empty,
        spokenSummary = empty ?: summary(measure, range, inRange)
    )
}

private fun summary(measure: HealthMeasure, range: TrendRange, points: List<Pair<LocalDate, Double>>): String {
    val low = points.minOf { it.second }
    val high = points.maxOf { it.second }
    val (date, latest) = points.last()
    return "${measure.title}, ${range.phrase}. Recorded on ${points.size} of ${range.days} days. " +
        "Low ${measure.spoken(low)}, high ${measure.spoken(high)}, " +
        "latest ${measure.spoken(latest)} on ${formatDateLabel(date)}."
}

/** How the server's form figure reads. */
internal fun formText(form: Double): String {
    val rounded = form.roundToInt()
    val signed = when {
        rounded > 0 -> "+$rounded"
        rounded < 0 -> "\u2212${-rounded}"
        else -> "0"
    }
    return "Form $signed: fitness minus fatigue."
}

private const val DAYS_IN_A_WEEK = 7
private const val SECONDS_PER_MINUTE = 60.0
private const val MINUTES_PER_HOUR = 60

private fun oneDecimal(value: Double): String = String.format(Locale.forLanguageTag("en-NZ"), "%.1f", value)

private fun spokenDuration(seconds: Double): String {
    val (hours, minutes) = hoursAndMinutes(seconds)
    val hourText = "$hours ${if (hours == 1) "hour" else "hours"}"
    return if (minutes == 0) hourText else "$hourText $minutes ${if (minutes == 1) "minute" else "minutes"}"
}

private fun hoursAndMinutes(seconds: Double): Pair<Int, Int> {
    val minutes = (seconds / SECONDS_PER_MINUTE).roundToInt()
    return minutes / MINUTES_PER_HOUR to minutes % MINUTES_PER_HOUR
}
