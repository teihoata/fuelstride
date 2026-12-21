package nz.fuelstride.app

import android.app.Activity
import android.app.Application
import android.os.Bundle
import nz.fuelstride.core.sync.HealthSyncEngine
import nz.fuelstride.core.sync.HealthSyncHost

class FuelstrideApplication :
    Application(),
    HealthSyncHost {
    lateinit var container: AppContainer
        private set

    override val healthSyncEngine: HealthSyncEngine
        get() = container.healthSyncEngine

    private var startedActivities: Int = 0

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(applicationContext, apiBaseUrl = BuildConfig.API_BASE_URL)
        container.healthSyncScheduler.schedulePeriodic()
        container.healthSyncScheduler.startForegroundSync()
        registerActivityLifecycleCallbacks(
            object : ActivityLifecycleCallbacks {
                override fun onActivityStarted(activity: Activity) {
                    if (startedActivities == 0) {
                        container.healthSyncScheduler.startForegroundSync()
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
