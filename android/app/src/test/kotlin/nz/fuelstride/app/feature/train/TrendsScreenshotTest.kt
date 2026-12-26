package nz.fuelstride.app.feature.train

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.LocalDate
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.FitnessTrendResponse
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.Surface
import nz.fuelstride.design.ThemeSettings
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The fitness, fatigue, weight, sleep and HRV cards, with data and without. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h2000dp-xxhdpi")
class TrendsScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val today: LocalDate = LocalDate.of(2026, 12, 21)

    private fun capture(
        name: String,
        fitness: Loadable<FitnessTrendResponse>,
        daily: Loadable<DailyResponse>,
        dark: Boolean = false,
        fontScale: Float = 1f
    ) {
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
                    Surface {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            FitnessTrends(fitness)
                            HealthMeasure.entries.forEach { HealthTrendCard(it, daily, today) }
                        }
                    }
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onRoot().captureRoboImage("src/test/screenshots/trends-$name.png")
    }

    private val fitness = Loadable.Content(SampleData.fitness, isStale = false)
    private val daily = Loadable.Content(SampleData.trendDays, isStale = false)

    @Test
    fun light() = capture("content-light", fitness, daily)

    @Test
    fun dark() = capture("content-dark", fitness, daily, dark = true)

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xxhdpi")
    fun font200() = capture("content-font200", fitness, daily, fontScale = 2f)

    @Test
    fun emptyLight() = capture("empty-light", Loadable.Empty, Loadable.Empty)

    @Test
    fun emptyDark() = capture("empty-dark", Loadable.Empty, Loadable.Empty, dark = true)

    @Test
    fun loading() = capture("loading-light", Loadable.Loading, Loadable.Loading)

    @Test
    fun error() = capture(
        "error-dark",
        Loadable.Error(LoadErrorKind.OFFLINE, message = null),
        Loadable.Error(LoadErrorKind.OFFLINE, message = null),
        dark = true
    )
}
