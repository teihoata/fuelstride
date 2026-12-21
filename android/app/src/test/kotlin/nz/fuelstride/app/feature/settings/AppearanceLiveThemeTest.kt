package nz.fuelstride.app.feature.settings

import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.GeneratedTokens
import nz.fuelstride.design.LocalDarkTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class AppearanceLiveThemeTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun appearanceViewModelChangesApplyLiveToTheTheme() {
        val store = FakeAppearanceStore()
        val viewModel = AppearanceViewModel(FakeSettingsGateway(), store)
        var isDark = false
        var primary = 0L
        composeRule.setContent {
            val theme by store.themeSettings.collectAsState()
            FuelstrideTheme(settings = theme, reduceMotion = true, reduceTransparency = true) {
                isDark = LocalDarkTheme.current
                primary = androidx.compose.material3.MaterialTheme.colorScheme.primary.value.toLong()
            }
        }
        composeRule.waitForIdle()
        assertFalse(isDark)
        val lightPrimary = primary

        composeRule.runOnIdle { viewModel.updateAppearance(Appearance.Dark) }
        composeRule.waitForIdle()
        assertTrue(isDark)

        composeRule.runOnIdle {
            viewModel.updateAppearance(Appearance.Light)
            viewModel.updateDynamicColor(false)
            viewModel.updateSeed(GeneratedTokens.Seed.OCEAN)
        }
        composeRule.waitForIdle()
        assertFalse(isDark)
        assertTrue(primary != lightPrimary)
        assertEquals(GeneratedTokens.Seed.OCEAN, store.themeSettings.value.seed)
    }
}
