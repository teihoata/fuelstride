package nz.fuelstride.core.health

import androidx.health.connect.client.records.Record
import java.time.Instant

/** Whether Health Connect is usable on this device, or needs an app update first. */
public enum class HealthConnectAvailability {
    AVAILABLE,
    UPDATE_REQUIRED,
    UNAVAILABLE
}

/** One entry from a Health Connect changes feed. */
public sealed interface HealthChange {
    /** A record was added or changed; the record carries its latest contents. */
    public data class Upserted(public val record: Record) : HealthChange

    /** A record was removed from Health Connect. */
    public data class Deleted(public val recordId: String) : HealthChange
}

/** One page (or full run) of changes and the token to read from next. */
public data class HealthChangesPage(
    public val changes: List<HealthChange>,
    public val nextToken: String,
    public val tokenExpired: Boolean = false
)

/**
 * The Health Connect operations the sync engine needs.
 *
 * The production implementation talks to `HealthConnectClient`; tests inject a fake so the sync
 * engine can be exercised without a device.
 */
public interface HealthConnectReader {
    public suspend fun availability(): HealthConnectAvailability

    public suspend fun grantedPermissions(): Set<String>

    public suspend fun createChangesToken(): String

    public suspend fun readChanges(token: String): HealthChangesPage

    public suspend fun readRecords(from: Instant, to: Instant): List<Record>
}
