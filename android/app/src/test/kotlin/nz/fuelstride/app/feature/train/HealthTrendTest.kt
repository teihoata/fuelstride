package nz.fuelstride.app.feature.train

import java.time.LocalDate
import nz.fuelstride.core.model.DailySummary
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HealthTrendTest {
    private val today = LocalDate.of(2026, 12, 26)

    private fun day(date: String, sleepS: Double? = null, weightKg: Double? = null) =
        DailySummary(date = date, sleepS = sleepS, weightKg = weightKg, load = 0.0)

    private fun nights(count: Int, last: LocalDate = today) =
        (0 until count).map { day(last.minusDays(it.toLong()).toString(), sleepS = 25_500.0) }

    @Test
    fun missingDaysKeepTheirPlaceAndAreNeverZeros() {
        val days = listOf(day("2026-12-20", weightKg = 72.4), day("2026-12-21"), day("2026-12-24", weightKg = 72.0))

        val trend = healthTrend(HealthMeasure.WEIGHT, TrendRange.FOUR_WEEKS, days, today)

        assertEquals(28, trend.values.size)
        assertEquals(listOf(21, 25), trend.values.indices.filter { trend.values[it] != null })
        assertEquals(LocalDate.of(2026, 11, 29), trend.firstDate)
        assertEquals(
            "Weight, last 4 weeks. Recorded on 2 of 28 days. " +
                "Low 72.0 kilograms, high 72.4 kilograms, latest 72.0 kilograms on 24/12/2026.",
            trend.spokenSummary
        )
    }

    @Test
    fun sleepNeedsAWeek() {
        val six = healthTrend(HealthMeasure.SLEEP, TrendRange.FOUR_WEEKS, nights(6), today)
        assertEquals("Needs a week of sleep data.", six.emptyMessage)

        val seven = healthTrend(HealthMeasure.SLEEP, TrendRange.FOUR_WEEKS, nights(7), today)
        assertNull(seven.emptyMessage)
        assertEquals(7, seven.values.count { it != null })
    }

    @Test
    fun anOlderHistoryShowsOnLongerRangesOnly() {
        val days = nights(8, last = LocalDate.of(2026, 10, 30))

        val short = healthTrend(HealthMeasure.SLEEP, TrendRange.FOUR_WEEKS, days, today)
        val long = healthTrend(HealthMeasure.SLEEP, TrendRange.THREE_MONTHS, days, today)

        assertEquals("No sleep recorded in the last 4 weeks.", short.emptyMessage)
        assertEquals(8, long.values.count { it != null })
    }

    @Test
    fun valuesReadAsAPersonWouldSayThem() {
        assertEquals("7 h 5 min", HealthMeasure.SLEEP.text(25_500.0))
        assertEquals("1 hour 1 minute", HealthMeasure.SLEEP.spoken(3_660.0))
        assertEquals("8 h", HealthMeasure.SLEEP.text(28_800.0))
        assertEquals("72.4 kg", HealthMeasure.WEIGHT.text(72.44))
        assertEquals("62 ms", HealthMeasure.HRV.text(61.6))
    }

    @Test
    fun formIsSigned() {
        assertEquals("Form +4: fitness minus fatigue.", formText(4.4))
        assertEquals("Form \u221219: fitness minus fatigue.", formText(-18.75))
        assertEquals("Form 0: fitness minus fatigue.", formText(0.2))
    }
}
