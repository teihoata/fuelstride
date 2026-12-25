package nz.fuelstride.app.feature.today

import android.content.Context
import android.content.SharedPreferences
import java.time.Instant

/**
 * When the person last said they had eaten after a workout. It stays on this phone: the server
 * has no record of meals eaten.
 */
internal class RefuelMarkStore(context: Context) {
    private val preferences: SharedPreferences =
        context.applicationContext.getSharedPreferences(FILE_NAME, Context.MODE_PRIVATE)

    fun eatenAt(): Instant? = preferences.getLong(KEY_EATEN_AT, NO_TIME).takeIf { it != NO_TIME }
        ?.let(Instant::ofEpochMilli)

    fun markEaten(at: Instant) {
        preferences.edit().putLong(KEY_EATEN_AT, at.toEpochMilli()).apply()
    }

    private companion object {
        private const val FILE_NAME = "fuelstride_refuel"
        private const val KEY_EATEN_AT = "eaten_at"
        private const val NO_TIME = -1L
    }
}
