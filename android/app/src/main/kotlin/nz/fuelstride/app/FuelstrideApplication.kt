package nz.fuelstride.app

import android.app.Application

class FuelstrideApplication : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(applicationContext, apiBaseUrl = BuildConfig.API_BASE_URL)
    }
}
