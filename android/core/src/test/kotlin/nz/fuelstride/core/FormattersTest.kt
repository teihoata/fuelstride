package nz.fuelstride.core

import nz.fuelstride.core.model.EnergyUnit
import org.junit.Assert.assertEquals
import org.junit.Test

class FormattersTest {
    @Test
    fun formatsContractDatesAsDayMonthYear() {
        assertEquals("20/12/2026", formatDate("2026-12-20"))
        assertEquals("01/01/2027", formatDate("2027-01-01"))
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsInvalidDate() {
        formatDate("2026-02-30")
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsMalformedDate() {
        formatDate("20/12/2026")
    }

    @Test
    fun formatsDurationsCompactly() {
        assertEquals("0s", formatDuration(0.0))
        assertEquals("45s", formatDuration(45.0))
        assertEquals("12m 30s", formatDuration(750.0))
        assertEquals("1h 5m", formatDuration(3900.0))
        assertEquals("2h 1m 9s", formatDuration(7269.0))
        assertEquals("1m", formatDuration(60.0))
        assertEquals("2s", formatDuration(1.6))
    }

    @Test
    fun formatsSpokenDurationsForScreenReaders() {
        assertEquals("0 seconds", formatDurationSpoken(0.0))
        assertEquals("45 seconds", formatDurationSpoken(45.0))
        assertEquals("40 minutes", formatDurationSpoken(2400.0))
        assertEquals("1 minute", formatDurationSpoken(60.0))
        assertEquals("1 hour 5 minutes", formatDurationSpoken(3900.0))
        assertEquals("12 minutes 30 seconds", formatDurationSpoken(750.0))
        assertEquals("2 hours 1 minute 9 seconds", formatDurationSpoken(7269.0))
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsNegativeDuration() {
        formatDuration(-1.0)
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsNonFiniteDuration() {
        formatDuration(Double.NaN)
    }

    @Test
    fun formatsMetricDistance() {
        assertEquals("0 m", formatDistance(0.0))
        assertEquals("850 m", formatDistance(850.4))
        assertEquals("999 m", formatDistance(999.0))
        assertEquals("1.00 km", formatDistance(1000.0))
        assertEquals("10.00 km", formatDistance(10_000.0))
        assertEquals("21.10 km", formatDistance(21_097.0))
    }

    @Test
    fun formatsMiles() {
        assertEquals("6.21 mi", formatDistance(10_000.0, DistanceUnit.MI))
        assertEquals("1.00 mi", formatDistance(1_609.344, DistanceUnit.MI))
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsNegativeDistance() {
        formatDistance(-5.0)
    }

    @Test
    fun formatsNewZealandDollars() {
        assertEquals("$0.00", formatMoney(0))
        assertEquals("$4.50", formatMoney(450))
        assertEquals("$12.35", formatMoney(1235))
        assertEquals("$180.00", formatMoney(18_000))
        assertEquals("-$12.50", formatMoney(-1250))
    }

    @Test
    fun formatsEnergyAsKilojoulesOrKilocalories() {
        assertEquals("2,600 kJ", formatEnergy(2600.0, EnergyUnit.KJ))
        assertEquals("621 kcal", formatEnergy(2600.0, EnergyUnit.KCAL))
        assertEquals("0 kcal", formatKilocalories(0.0))
        assertEquals("1,234 kJ", formatEnergyKilojoules(1234.0))
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsNonFiniteEnergy() {
        formatEnergy(Double.POSITIVE_INFINITY)
    }

    @Test
    fun formatsFluidInMillilitresBelowALitre() {
        assertEquals("0 ml", formatFluid(0.0))
        assertEquals("750 ml", formatFluid(750.0))
        assertEquals("999 ml", formatFluid(999.4))
    }

    @Test
    fun formatsFluidInLitresWithOneDecimalFromALitre() {
        assertEquals("1.0 L", formatFluid(999.5))
        assertEquals("1.0 L", formatFluid(1000.0))
        assertEquals("2.5 L", formatFluid(2500.0))
    }
}
