package nz.fuelstride.core

import org.junit.Assert.assertEquals
import org.junit.Test

class EnergyTest {
    @Test
    fun formatsZero() {
        assertEquals("0 kJ", formatKilojoules(0))
    }

    @Test
    fun groupsThousands() {
        assertEquals("1,234 kJ", formatKilojoules(1_234))
        assertEquals("1,234,567 kJ", formatKilojoules(1_234_567))
    }

    @Test
    fun keepsNegativeValues() {
        assertEquals("-1,234 kJ", formatKilojoules(-1_234))
    }
}
