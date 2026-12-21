package nz.fuelstride.app

import android.app.Activity
import android.app.Application
import android.os.Bundle
import nz.fuelstride.core.sync.HealthSyncEngine
import nz.fuelstride.core.sync.HealthSyncHost

open class FuelstrideApplication :
    Application(),
    HealthSyncHost {
    internal lateinit var container: AppDependencies
        private set

    private var syncContainer: AppContainer? = null

    override val healthSyncEngine: HealthSyncEngine
        get() = requireNotNull(syncContainer) { "Health sync is not configured" }.healthSyncEngine

    private var startedActivities: Int = 0

    protected open fun createContainer(): AppDependencies =
        AppContainer(applicationContext, apiBaseUrl = BuildConfig.API_BASE_URL)

    override fun onCreate() {
        super.onCreate()
        val dependencies = createContainer()
        container = dependencies
        if (dependencies !is AppContainer) return
        syncContainer = dependencies
        dependencies.healthSyncScheduler.schedulePeriodic()
        dependencies.healthSyncScheduler.startForegroundSync()
        registerActivityLifecycleCallbacks(
            object : ActivityLifecycleCallbacks {
                override fun onActivityStarted(activity: Activity) {
                    if (startedActivities == 0) {
                        dependencies.healthSyncScheduler.startForegroundSync()
                    }
                    startedActivities += 1
                }

                override fun onActivityStopped(activity: Activity) {
                    startedActivities = (startedActivities - 1).coerceAtLeast(0)
                }

                override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit

                override fun onActivityResumed(activity: Activity) = Unit

                override fun onActivityPaused(activity: Activity) = Unit

                override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

                override fun onActivityDestroyed(activity: Activity) = Unit
            }
        )
    }
}
