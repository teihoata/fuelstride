package nz.fuelstride.app.feature.review

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private const val TALL: String = "w411dp-h1900dp-xxhdpi"
private const val TALL_LARGE_TEXT: String = "w411dp-h3400dp-xxhdpi"

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class WeeklyReviewScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val great = WeeklyReviewUiState.Content(ReviewSamples.great, isStale = false)
    private val quiet = WeeklyReviewUiState.Content(ReviewSamples.quiet, isStale = false)

    private fun show(
        state: WeeklyReviewUiState,
        dark: Boolean = false,
        fontScale: Float = 1f,
        actions: WeeklyReviewActions = WeeklyReviewActions()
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
                CompositionLocalProvider(LocalDensity provides Density(density.density, fontScale)) {
                    WeeklyReviewScreen(state = state, actions = actions)
                }
            }
        }
        composeRule.waitForIdle()
    }

    private fun capture(name: String, state: WeeklyReviewUiState, dark: Boolean = false, fontScale: Float = 1f) {
        show(state, dark, fontScale)
        composeRule.onRoot().captureRoboImage("src/test/screenshots/review-$name.png")
    }

    @Test
    fun firstScreenLight() = capture("first-screen-light", great)

    @Test
    fun firstScreenDark() = capture("first-screen-dark", great, dark = true)

    @Test
    fun firstScreenFont200() = capture("first-screen-font200", great, fontScale = 2f)

    @Test
    @Config(qualifiers = TALL)
    fun contentLight() = capture("content-light", great)

    @Test
    @Config(qualifiers = TALL)
    fun contentDark() = capture("content-dark", great, dark = true)

    @Test
    @Config(qualifiers = TALL_LARGE_TEXT)
    fun contentFont200() = capture("content-font200", great, fontScale = 2f)

    @Test
    @Config(qualifiers = TALL_LARGE_TEXT)
    fun contentFont200Dark() = capture("content-font200-dark", great, dark = true, fontScale = 2f)

    @Test
    fun quietLight() = capture("quiet-light", quiet)

    @Test
    fun quietDark() = capture("quiet-dark", quiet, dark = true)

    @Test
    fun offlineLight() = capture("offline-light", great.copy(isStale = true, refreshFailed = true))

    @Test
    fun offlineDark() = capture("offline-dark", great.copy(isStale = true, refreshFailed = true), dark = true)

    @Test
    fun loadingLight() = capture("loading-light", WeeklyReviewUiState.Loading)

    @Test
    fun loadingDark() = capture("loading-dark", WeeklyReviewUiState.Loading, dark = true)

    @Test
    fun emptyLight() = capture("empty-light", WeeklyReviewUiState.Empty)

    @Test
    fun emptyDark() = capture("empty-dark", WeeklyReviewUiState.Empty, dark = true)

    @Test
    fun errorLight() = capture("error-light", WeeklyReviewUiState.Error(LoadErrorKind.API, "Server error"))

    @Test
    fun errorOfflineDark() =
        capture("error-offline-dark", WeeklyReviewUiState.Error(LoadErrorKind.OFFLINE, null), dark = true)

    @Test
    @Config(qualifiers = TALL)
    fun theSuggestionHandsTheCoachItsQuestion() {
        val asked = mutableListOf<String?>()
        show(great, actions = WeeklyReviewActions(onAskCoach = { asked += it }))
        composeRule.onNode(hasText("Ask the coach") and hasClickAction())
            .assertHeightIsAtLeast(48.dp)
            .performClick()
        assertEquals(listOf(ReviewSamples.great.suggestion?.message), asked)
    }

    @Test
    fun aWeekWithoutMealsOpensMealPlanning() {
        var opened = 0
        show(quiet, actions = WeeklyReviewActions(onPlanMeals = { opened += 1 }))
        composeRule.onNodeWithText("Plan meals").performClick()
        assertEquals(1, opened)
    }
}
