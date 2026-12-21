package nz.fuelstride.app

import android.app.Application
import nz.fuelstride.core.sync.HealthSyncEngine
import nz.fuelstride.core.sync.HealthSyncHost

class FuelstrideApplication :
    Application(),
    HealthSyncHost {
    lateinit var container: AppContainer
        private set

    override val healthSyncEngine: HealthSyncEngine
        get() = container.healthSyncEngine

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(applicationContext, apiBaseUrl = BuildConfig.API_BASE_URL)
        container.healthSyncScheduler.schedulePeriodic()
        container.healthSyncScheduler.startForegroundSync()
    }
}
