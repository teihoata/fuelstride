package nz.fuelstride.app.feature.settings

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.GeneratedTokens
import nz.fuelstride.design.ThemeSettings

/** Locally stored appearance and sync settings for the Settings screens. */
internal interface AppearanceStore {
    val themeSettings: StateFlow<ThemeSettings>

    fun setSeed(seed: GeneratedTokens.Seed)

    fun setAppearance(appearance: Appearance)

    fun setDynamicColor(enabled: Boolean)

    fun lastHealthSyncAt(): Long?

    fun setLastHealthSyncAt(millis: Long)
}

/** Stores appearance choices and the last Health Connect sync time in private SharedPreferences. */
internal class SharedPreferencesAppearanceStore(context: Context) : AppearanceStore {
    private val preferences: SharedPreferences =
        context.applicationContext.getSharedPreferences(FILE_NAME, Context.MODE_PRIVATE)
    private val mutableTheme = MutableStateFlow(readTheme())

    override val themeSettings: StateFlow<ThemeSettings> = mutableTheme.asStateFlow()

    override fun setSeed(seed: GeneratedTokens.Seed) {
        preferences.edit().putString(KEY_SEED, seed.name).apply()
        mutableTheme.value = mutableTheme.value.copy(seed = seed)
    }

    override fun setAppearance(appearance: Appearance) {
        preferences.edit().putString(KEY_APPEARANCE, appearance.name).apply()
        mutableTheme.value = mutableTheme.value.copy(appearance = appearance)
    }

    override fun setDynamicColor(enabled: Boolean) {
        preferences.edit().putBoolean(KEY_DYNAMIC_COLOR, enabled).apply()
        mutableTheme.value = mutableTheme.value.copy(dynamicColor = enabled)
    }

    override fun lastHealthSyncAt(): Long? =
        preferences.getLong(KEY_LAST_HEALTH_SYNC_AT, NO_TIME).takeIf { it != NO_TIME }

    override fun setLastHealthSyncAt(millis: Long) {
        preferences.edit().putLong(KEY_LAST_HEALTH_SYNC_AT, millis).apply()
    }

    private fun readTheme(): ThemeSettings = ThemeSettings(
        seed = readSeed(),
        appearance = readAppearance(),
        dynamicColor = preferences.getBoolean(KEY_DYNAMIC_COLOR, false)
    )

    private fun readSeed(): GeneratedTokens.Seed {
        val name = preferences.getString(KEY_SEED, null) ?: return GeneratedTokens.Seed.BRAND
        return GeneratedTokens.Seed.entries.firstOrNull { it.name == name } ?: GeneratedTokens.Seed.BRAND
    }

    private fun readAppearance(): Appearance {
        val name = preferences.getString(KEY_APPEARANCE, null) ?: return Appearance.System
        return Appearance.entries.firstOrNull { it.name == name } ?: Appearance.System
    }

    private companion object {
        const val FILE_NAME: String = "settings_preferences"
        const val KEY_SEED: String = "seed"
        const val KEY_APPEARANCE: String = "appearance"
        const val KEY_DYNAMIC_COLOR: String = "dynamic_color"
        const val KEY_LAST_HEALTH_SYNC_AT: String = "last_health_sync_at"
        const val NO_TIME: Long = -1L
    }
}

/** One shared store per process so the theme and the Settings screens observe the same choice. */
internal object SettingsStoreProvider {
    @Volatile
    private var instance: AppearanceStore? = null

    fun get(context: Context): AppearanceStore {
        val current = instance
        if (current != null) return current
        return synchronized(this) {
            val existing = instance ?: SharedPreferencesAppearanceStore(context).also { instance = it }
            existing
        }
    }
}
