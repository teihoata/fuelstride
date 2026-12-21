package nz.fuelstride.app.feature.today

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.app.feature.train.SampleData
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class TodayScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    private fun richContent(
        notice: String? = null,
        waitingProposals: List<nz.fuelstride.core.model.Proposal> = listOf(SampleData.proposal)
    ): TodayContent = TodayContent(
        date = java.time.LocalDate.of(2026, 12, 21),
        greeting = "Good morning, Alex Tane",
        energyUnit = nz.fuelstride.core.model.EnergyUnit.KJ,
        readiness = ReadinessUi.Ready(
            score = 78,
            drivers = listOf(
                DriverUi("HRV", 15.0),
                DriverUi("Resting heart rate", 10.0),
                DriverUi("Sleep", 8.0),
                DriverUi("Recent load", -5.0)
            )
        ),
        workout = TodayWorkoutUi(
            planId = SampleData.plan.id,
            planned = SampleData.plannedToday,
            completed = null,
            completedToday = listOf(SampleData.workout),
            isSubmitting = false
        ),
        fuel = FuelUi(
            targets = SampleData.targets.targets.first(),
            dayType = DayType.HARD,
            meals = listOf(
                MealUi(MealSlot.BREAKFAST, "Overnight oats with berries", 1.0),
                MealUi(MealSlot.SNACK, "Overnight oats with berries", 1.0)
            ),
            hasMealPlan = true
        ),
        waitingProposals = waitingProposals,
        lastSyncLabel = "Last synced 21/12/2026 10:00",
        notice = notice
    )

    private fun capture(name: String, state: TodayUiState, dark: Boolean = false, fontScale: Float = 1f) {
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
        composeRule.onRoot().captureRoboImage("src/test/screenshots/today-$name.png")
    }

    @Test
    fun loading() = capture("loading-light", TodayUiState.Loading)

    @Test
    fun empty() = capture("empty-light", TodayUiState.Empty)

    @Test
    fun errorOffline() = capture(
        "error-offline-light",
        TodayUiState.Error(LoadErrorKind.OFFLINE, message = null)
    )

    @Test
    fun errorApi() = capture(
        "error-api-light",
        TodayUiState.Error(LoadErrorKind.API, "Server error")
    )

    @Test
    @Config(qualifiers = "w411dp-h1200dp-xxhdpi")
    fun contentLight() = capture(
        "content-light",
        TodayUiState.Content(richContent(), isStale = false)
    )

    @Test
    @Config(qualifiers = "w411dp-h1200dp-xxhdpi")
    fun contentDark() = capture(
        "content-dark",
        TodayUiState.Content(richContent(), isStale = false),
        dark = true
    )

    @Test
    @Config(qualifiers = "w411dp-h1200dp-xxhdpi")
    fun contentOffline() = capture(
        "content-offline-light",
        TodayUiState.Content(richContent(), isStale = true)
    )

    @Test
    @Config(qualifiers = "w411dp-h1200dp-xxhdpi")
    fun contentCompleted() = capture(
        "content-completed-light",
        TodayUiState.Content(
            richContent(waitingProposals = emptyList()).copy(
                workout = TodayWorkoutUi(
                    planId = SampleData.plan.id,
                    planned = SampleData.plannedToday.copy(
                        status = PlannedWorkoutStatus.DONE,
                        completedWorkoutId = SampleData.workout.id
                    ),
                    completed = SampleData.workout,
                    completedToday = listOf(SampleData.workout),
                    isSubmitting = false
                ),
                notice = "Workout marked done."
            ),
            isStale = false
        )
    )

    @Test
    @Config(qualifiers = "w411dp-h1200dp-xxhdpi")
    fun contentNotEnoughData() = capture(
        "content-rest-light",
        TodayUiState.Content(
            TodayContent(
                date = java.time.LocalDate.of(2026, 12, 21),
                greeting = "Good morning, Alex Tane",
                energyUnit = nz.fuelstride.core.model.EnergyUnit.KJ,
                readiness = ReadinessUi.NotEnough(
                    missing = listOf("sleep", "HRV", "resting heart rate"),
                    needsSevenDays = false
                ),
                workout = TodayWorkoutUi(
                    planId = null,
                    planned = null,
                    completed = null,
                    completedToday = emptyList(),
                    isSubmitting = false
                ),
                fuel = FuelUi(targets = null, dayType = null, meals = emptyList(), hasMealPlan = false),
                waitingProposals = emptyList(),
                lastSyncLabel = "Not synced yet",
                notice = null
            ),
            isStale = false
        )
    )

    @Test
    @Config(qualifiers = "w411dp-h1200dp-xxhdpi")
    fun contentFont200() = capture(
        "content-font200",
        TodayUiState.Content(richContent(), isStale = false),
        fontScale = 2f
    )
}
