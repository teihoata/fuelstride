package nz.fuelstride.app.feature.today

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** A phone screen, and one tall enough to show all of Today at once. */
private const val PHONE: String = "w411dp-h891dp-xxhdpi"
private const val TALL: String = "w411dp-h1250dp-xxhdpi"
private const val REVIEW: String = "w411dp-h1500dp-xxhdpi"

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = PHONE)
class TodayScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    private fun show(state: TodayUiState, dark: Boolean, fontScale: Float = 1f) {
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(
                    appearance = if (dark) Appearance.Dark else Appearance.Light,
                    dynamicColor = false
                ),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                val density = LocalDensity.current
                CompositionLocalProvider(
                    LocalDensity provides Density(density = density.density, fontScale = fontScale)
                ) {
                    TodayScreen(state = state, actions = TodayActions())
                }
            }
        }
        composeRule.waitForIdle()
    }

    private fun save(name: String) {
        composeRule.onRoot().captureRoboImage("src/test/screenshots/today-$name.png")
    }

    private fun capture(name: String, state: TodayUiState, dark: Boolean = false, fontScale: Float = 1f) {
        show(state, dark, fontScale)
        save(name)
    }

    private fun content(value: TodayContent = TodaySamples.hardDay, isStale: Boolean = false) =
        TodayUiState.Content(value, isStale)

    @Test
    fun loadingLight() = capture("loading-light", TodayUiState.Loading)

    @Test
    fun loadingDark() = capture("loading-dark", TodayUiState.Loading, dark = true)

    @Test
    fun emptyLight() = capture("empty-light", TodayUiState.Empty)

    @Test
    fun emptyDark() = capture("empty-dark", TodayUiState.Empty, dark = true)

    @Test
    fun errorOfflineLight() = capture("error-offline-light", TodayUiState.Error(LoadErrorKind.OFFLINE, null))

    @Test
    fun errorOfflineDark() = capture("error-offline-dark", TodayUiState.Error(LoadErrorKind.OFFLINE, null), dark = true)

    @Test
    fun errorApiLight() = capture("error-api-light", TodayUiState.Error(LoadErrorKind.API, "Server error"))

    @Test
    fun errorApiDark() = capture("error-api-dark", TodayUiState.Error(LoadErrorKind.API, "Server error"), dark = true)

    @Test
    fun firstScreenLight() = capture("first-screen-light", content())

    @Test
    fun firstScreenDark() = capture("first-screen-dark", content(), dark = true)

    @Test
    @Config(qualifiers = TALL)
    fun contentLight() = capture("content-light", content())

    @Test
    @Config(qualifiers = TALL)
    fun contentDark() = capture("content-dark", content(), dark = true)

    @Test
    fun contentOfflineLight() = capture("content-offline-light", content(isStale = true))

    @Test
    fun contentOfflineDark() = capture("content-offline-dark", content(isStale = true), dark = true)

    @Test
    fun easyDayDark() = capture("easy-day-dark", content(TodaySamples.easyDay), dark = true)

    @Test
    fun noPlanLight() = capture("no-plan-light", content(TodaySamples.noPlan))

    @Test
    fun noPlanDark() = capture("no-plan-dark", content(TodaySamples.noPlan), dark = true)

    @Test
    fun restDayLight() = capture("rest-day-light", content(TodaySamples.restDay))

    @Test
    fun restDayDark() = capture("rest-day-dark", content(TodaySamples.restDay), dark = true)

    @Test
    fun doneLight() = capture("done-light", content(TodaySamples.done))

    @Test
    fun doneDark() = capture("done-dark", content(TodaySamples.done), dark = true)

    @Test
    fun refuelLight() = capture("refuel-light", content(TodaySamples.refuel))

    @Test
    fun refuelDark() = capture("refuel-dark", content(TodaySamples.refuel), dark = true)

    @Test
    fun refuelShortLight() = capture("refuel-short-light", content(TodaySamples.refuelShort))

    @Test
    fun refuelShortDark() = capture("refuel-short-dark", content(TodaySamples.refuelShort), dark = true)

    @Test
    fun refuelEasySessionLight() = capture("refuel-easy-session-light", content(TodaySamples.refuelLight))

    @Test
    fun refuelEasySessionDark() = capture("refuel-easy-session-dark", content(TodaySamples.refuelLight), dark = true)

    @Test
    @Config(qualifiers = "w411dp-h2000dp-xxhdpi")
    fun refuelFont200() = capture("refuel-font200", content(TodaySamples.refuelShort), fontScale = 2f)

    @Test
    @Config(qualifiers = "w411dp-h2000dp-xxhdpi")
    fun refuelFont200Dark() = capture("refuel-font200-dark", content(TodaySamples.refuelShort), true, 2f)

    @Test
    @Config(qualifiers = REVIEW)
    fun reviewLight() = capture("review-light", content(TodaySamples.review))

    @Test
    @Config(qualifiers = REVIEW)
    fun reviewDark() = capture("review-dark", content(TodaySamples.review), dark = true)

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xxhdpi")
    fun reviewFont200() = capture("review-font200", content(TodaySamples.review), fontScale = 2f)

    @Test
    @Config(qualifiers = TALL)
    fun nothingYetLight() = capture("nothing-yet-light", content(TodaySamples.nothingYet))

    @Test
    fun scrolledLight() = scrolled("scrolled-light", dark = false)

    @Test
    fun scrolledDark() = scrolled("scrolled-dark", dark = true)

    private fun scrolled(name: String, dark: Boolean) {
        show(content(), dark)
        composeRule.onNodeWithTag(TODAY_SCROLL_TAG).performTouchInput { swipeUp() }
        composeRule.waitForIdle()
        save(name)
    }

    @Test
    @Config(qualifiers = "w411dp-h2000dp-xxhdpi")
    fun contentFont200() = capture("content-font200", content(), fontScale = 2f)

    @Test
    @Config(qualifiers = "w411dp-h2000dp-xxhdpi")
    fun contentFont200Dark() = capture("content-font200-dark", content(), dark = true, fontScale = 2f)

    @Test
    fun firstScreenFont200() = capture("first-screen-font200", content(), fontScale = 2f)

    private val noPriceShop = TodaySamples.hardDay.copy(
        shop = TodayShopUi(itemsLeft = 68, totalCents = null)
    )

    @Test
    fun shopNoPricesLight() = capture("shop-no-prices-light", content(noPriceShop))

    @Test
    fun shopNoPricesDark() = capture("shop-no-prices-dark", content(noPriceShop), dark = true)

    @Test
    @Config(qualifiers = TALL)
    fun shopNoPricesFont200() = capture(
        "shop-no-prices-font200",
        content(noPriceShop),
        fontScale = 2f
    )

    private val noReadings = TodaySamples.hardDay.copy(
        readiness = (TodaySamples.hardDay.readiness as ReadinessUi.Ready).copy(noReading = listOf("sleep", "HRV"))
    )

    @Test
    @Config(qualifiers = "w411dp-h1300dp-xxhdpi")
    fun noReadingLight() = capture("no-reading-light", content(noReadings))

    @Test
    @Config(qualifiers = "w411dp-h1300dp-xxhdpi")
    fun noReadingDark() = capture("no-reading-dark", content(noReadings), dark = true)

    @Test
    @Config(qualifiers = "w411dp-h2000dp-xxhdpi")
    fun noReadingFont200() = capture("no-reading-font200", content(noReadings), fontScale = 2f)

    @Test
    @Config(qualifiers = "w1280dp-h1000dp-mdpi")
    fun noReadingWide() = capture("no-reading-wide", content(noReadings))
}
