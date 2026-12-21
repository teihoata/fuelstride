package nz.fuelstride.app.feature.settings

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.GeneratedTokens
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], application = Application::class)
class SettingsPreferencesTest {
    @Test
    fun storesThemeAndLastHealthSyncAcrossInstances() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        context.getSharedPreferences("settings_preferences", Context.MODE_PRIVATE).edit().clear().commit()

        val store = SharedPreferencesAppearanceStore(context)
        assertEquals(ThemeSettings(), store.themeSettings.value)
        assertNull(store.lastHealthSyncAt())

        store.setSeed(GeneratedTokens.Seed.OCEAN)
        store.setAppearance(Appearance.Dark)
        store.setDynamicColor(false)
        store.setLastHealthSyncAt(1234L)

        val reloaded = SharedPreferencesAppearanceStore(context)
        assertEquals(GeneratedTokens.Seed.OCEAN, reloaded.themeSettings.value.seed)
        assertEquals(Appearance.Dark, reloaded.themeSettings.value.appearance)
        assertEquals(false, reloaded.themeSettings.value.dynamicColor)
        assertEquals(1234L, reloaded.lastHealthSyncAt())
        assertTrue(reloaded.themeSettings.value.seed != GeneratedTokens.Seed.BRAND)
    }

    @Test
    fun fallsBackWhenStoredValuesAreUnknown() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        context.getSharedPreferences("settings_preferences", Context.MODE_PRIVATE).edit()
            .putString("seed", "NOT_A_SEED")
            .putString("appearance", "NOT_AN_APPEARANCE")
            .commit()

        val store = SharedPreferencesAppearanceStore(context)
        assertEquals(ThemeSettings(), store.themeSettings.value)
    }
}
