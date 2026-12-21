package nz.fuelstride.app

/**
 * The app's manual dependency container, created once by [FuelstrideApplication].
 *
 * Features take what they need from here as they land; there is no DI framework.
 */
class AppContainer(val apiBaseUrl: String)
