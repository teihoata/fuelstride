package nz.fuelstride.core.sync

import nz.fuelstride.core.health.HealthConnectAvailability
import nz.fuelstride.core.network.ApiResult

/** The outcome of one Health Connect sync run. */
public enum class HealthSyncStatus {
    /** Everything read was queued and uploaded. */
    COMPLETED,

    /** Work remains queued after an offline or retryable API failure. */
    RETRY,

    /** Upload failed with an error that retrying will not fix. */
    FAILED,

    /** Health Connect is missing or needs an update on this device. */
    UNAVAILABLE,

    /** One or more required Health Connect permissions have not been granted. */
    PERMISSION_REQUIRED,

    /** Nobody is signed in, so there is no user to attribute records to. */
    NOT_SIGNED_IN
}

/** What one sync did: how many records were read, queued, uploaded and left to retry. */
public data class HealthSyncResult(
    public val status: HealthSyncStatus,
    public val availability: HealthConnectAvailability = HealthConnectAvailability.AVAILABLE,
    public val missingPermissions: Set<String> = emptySet(),
    public val recordsRead: Int = 0,
    public val batchesQueued: Int = 0,
    public val batchesUploaded: Int = 0,
    public val batchesRemaining: Int = 0,
    public val recordsDeleted: Int = 0,
    public val tokenReset: Boolean = false,
    public val error: ApiResult.Error? = null
) {
    public val shouldRetry: Boolean get() = status == HealthSyncStatus.RETRY
}
