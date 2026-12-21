package nz.fuelstride.core.health

import java.util.UUID
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class UuidV7Test {
    @Test
    fun generatesContractValidVersionSevenUuids() {
        val timestamp = 1_796_000_000_000L
        val first = UuidV7.generate(timestamp)
        val second = UuidV7.generate(timestamp)
        assertTrue(!first.equals(second))
        listOf(first, second).forEach { value ->
            val uuid = UUID.fromString(value)
            assertEquals("UUID version from $value", 7, uuid.version())
            assertEquals("UUID variant from $value", 2, uuid.variant())
            assertEquals(timestamp, CommonUuid.timestampMillis(value))
        }
    }

    @Test
    fun permissionsCoverEveryRequestedTypeAndBackgroundHistory() {
        val permissions = HealthConnectPermissions.permissions
        assertEquals(13, permissions.size)
        assertTrue(permissions.contains("android.permission.health.READ_EXERCISE"))
        assertTrue(permissions.contains("android.permission.health.READ_HEART_RATE"))
        assertTrue(permissions.contains("android.permission.health.READ_RESTING_HEART_RATE"))
        assertTrue(permissions.contains("android.permission.health.READ_HEART_RATE_VARIABILITY"))
        assertTrue(permissions.contains("android.permission.health.READ_SLEEP"))
        assertTrue(permissions.contains("android.permission.health.READ_STEPS"))
        assertTrue(permissions.contains("android.permission.health.READ_VO2_MAX"))
        assertTrue(permissions.contains("android.permission.health.READ_WEIGHT"))
        assertTrue(permissions.contains("android.permission.health.READ_BODY_FAT"))
        assertTrue(permissions.contains("android.permission.health.READ_ACTIVE_CALORIES_BURNED"))
        assertTrue(permissions.contains("android.permission.health.READ_TOTAL_CALORIES_BURNED"))
        assertTrue(permissions.contains("android.permission.health.READ_HEALTH_DATA_HISTORY"))
        assertTrue(permissions.contains("android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"))
    }
}

private object CommonUuid {
    fun timestampMillis(uuid: String): Long {
        val hex = uuid.replace("-", "").take(12)
        return hex.toLong(16)
    }
}
