@file:Suppress("MagicNumber")

package nz.fuelstride.core.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Configuration
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequest
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * The app application exposes its sync engine to the WorkManager worker through this, and gives
 * WorkManager its default configuration so it can initialise on demand.
 */
public interface HealthSyncHost : Configuration.Provider {
    public val healthSyncEngine: HealthSyncEngine

    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder().build()
}

/** Runs one Health Connect sync in the background, retrying with WorkManager's backoff. */
public class HealthSyncWorker(appContext: Context, params: WorkerParameters) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val host = applicationContext as? HealthSyncHost ?: return Result.failure()
        val result = host.healthSyncEngine.syncNow()
        return when {
            result.shouldRetry -> Result.retry()
            result.status == HealthSyncStatus.FAILED -> Result.failure()
            else -> Result.success()
        }
    }
}

/**
 * Schedules the periodic background Health Connect sync and starts the foreground sync on app
 * start. The periodic work needs a network connection and backs off exponentially on retry.
 */
public class HealthSyncScheduler(
    context: Context,
    private val engine: HealthSyncEngine,
    private val scope: CoroutineScope
) {
    private val appContext: Context = context.applicationContext

    public fun schedulePeriodic() {
        WorkManager.getInstance(appContext).enqueueUniquePeriodicWork(
            PERIODIC_WORK_NAME,
            ExistingPeriodicWorkPolicy.KEEP,
            periodicRequest()
        )
    }

    public fun startForegroundSync(): Job = scope.launch { engine.syncNow() }

    public suspend fun syncNow(): HealthSyncResult = engine.syncNow()

    internal fun periodicRequest(): PeriodicWorkRequest =
        PeriodicWorkRequestBuilder<HealthSyncWorker>(REPEAT_INTERVAL_HOURS, TimeUnit.HOURS)
            .setConstraints(
                Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build()
            )
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, BACKOFF_SECONDS, TimeUnit.SECONDS)
            .addTag(HEALTH_SYNC_TAG)
            .build()

    public companion object {
        public const val PERIODIC_WORK_NAME: String = "health_connect_sync"

        public const val HEALTH_SYNC_TAG: String = "health_connect"

        public const val REPEAT_INTERVAL_HOURS: Long = 1

        public const val BACKOFF_SECONDS: Long = 30
    }
}
