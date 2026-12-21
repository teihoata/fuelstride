@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import java.time.LocalDate
import java.time.ZoneOffset
import kotlinx.coroutines.CompletableDeferred
import nz.fuelstride.core.model.GoalAvailability
import nz.fuelstride.core.model.GoalCreateBody
import nz.fuelstride.core.model.GoalKind
import nz.fuelstride.core.model.Sport
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class GoalViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val gateway = FakeOnboardingGateway()
    private val testRepo = testRepository()
    private val repository: OnboardingProgressRepository = testRepo.first
    private val store: FakeProgressStore = testRepo.second
    private val today = LocalDate.parse("2026-12-21")

    private fun viewModel(onNext: () -> Unit = {}): GoalViewModel =
        GoalViewModel(gateway, repository, onNext, today = { today })

    private fun millis(date: String): Long =
        LocalDate.parse(date).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()

    @Test
    fun emptyFormShowsTitleAndDaysErrors() {
        val viewModel = viewModel()

        viewModel.submit()

        assertEquals("Give your goal a short title.", viewModel.state.value.titleError)
        assertEquals("Pick at least one day a week.", viewModel.state.value.daysError)
        assertTrue(gateway.createGoalCalls.isEmpty())
    }

    @Test
    fun minutesOutOfRangeShowsAnError() {
        val viewModel = viewModel()
        viewModel.onTitleChange("Auckland Half Marathon")
        viewModel.onDayToggled(0)
        viewModel.onMinutesChange("5")

        viewModel.submit()

        assertEquals("Enter minutes per day between 10 and 300.", viewModel.state.value.minutesError)
        assertTrue(gateway.createGoalCalls.isEmpty())
    }

    @Test
    fun aPastTargetDateShowsAnError() {
        val viewModel = viewModel()
        viewModel.onTitleChange("Auckland Half Marathon")
        viewModel.onDayToggled(0)
        viewModel.onTargetDateSelected(millis("2026-12-20"))

        viewModel.submit()

        assertEquals("Choose a date in the future.", viewModel.state.value.targetDateError)
        assertTrue(gateway.createGoalCalls.isEmpty())
    }

    @Test
    fun aTooLongTitleShowsAnError() {
        val viewModel = viewModel()
        viewModel.onTitleChange("x".repeat(81))
        viewModel.onDayToggled(0)

        viewModel.submit()

        assertEquals("Keep the title under 80 characters.", viewModel.state.value.titleError)
    }

    @Test
    fun validGoalIsSentWithWeeklyAvailability() {
        var next = 0
        val viewModel = viewModel { next += 1 }
        viewModel.onKindChange(2)
        viewModel.onTitleChange("  Auckland Half Marathon  ")
        viewModel.onSportChange(1)
        viewModel.onTargetDateSelected(millis("2027-04-18"))
        viewModel.onDayToggled(0)
        viewModel.onDayToggled(2)
        viewModel.onDayToggled(4)
        viewModel.onMinutesChange("45")

        viewModel.submit()

        val expected = GoalCreateBody(
            kind = GoalKind.PERFORMANCE,
            title = "Auckland Half Marathon",
            sport = Sport.RUN,
            targetDate = "2027-04-18",
            availability = GoalAvailability(
                daysPerWeek = 3,
                minutesPerDay = listOf(45, 0, 45, 0, 45, 0, 0)
            ),
            constraints = emptyList()
        )
        assertEquals(listOf(expected), gateway.createGoalCalls)
        assertEquals("goal-1", store.stored.goalId)
        assertEquals("Auckland Half Marathon", store.stored.goalTitle)
        assertEquals(1, next)
        assertFalse(viewModel.state.value.isLoading)
    }

    @Test
    fun noSportAndNoTargetDateAreLeftOut() {
        val viewModel = viewModel()
        viewModel.onTitleChange("Get stronger")
        viewModel.onDayToggled(1)
        viewModel.onDayToggled(3)

        viewModel.submit()

        val body = gateway.createGoalCalls.single()
        assertNull(body.sport)
        assertNull(body.targetDate)
        assertEquals(listOf(0, 45, 0, 45, 0, 0, 0), body.availability.minutesPerDay)
        assertEquals(2, body.availability.daysPerWeek)
    }

    @Test
    fun togglingADayOffUpdatesAvailability() {
        val viewModel = viewModel()
        viewModel.onDayToggled(0)
        viewModel.onDayToggled(1)
        viewModel.onDayToggled(0)

        assertEquals(setOf(1), viewModel.state.value.selectedDays)
        assertEquals(setOf(1), store.stored.goalDays)
    }

    @Test
    fun submittingShowsLoadingUntilTheGoalIsCreated() {
        val gate = CompletableDeferred<ApiResult<nz.fuelstride.core.model.Goal>>()
        gateway.createGoalHandler = { gate.await() }
        val viewModel = viewModel()
        viewModel.onTitleChange("Auckland Half Marathon")
        viewModel.onDayToggled(0)

        viewModel.submit()

        assertTrue(viewModel.state.value.isLoading)

        gate.complete(ApiResult.Success(fakeGoal()))

        assertFalse(viewModel.state.value.isLoading)
    }

    @Test
    fun offlineSubmitShowsMessageAndStaysOnTheStep() {
        var next = 0
        gateway.createGoalHandler = { ApiResult.Offline }
        val viewModel = viewModel { next += 1 }
        viewModel.onTitleChange("Auckland Half Marathon")
        viewModel.onDayToggled(0)

        viewModel.submit()

        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("offline", ignoreCase = true))
        assertFalse(viewModel.state.value.isLoading)
        assertEquals(0, next)
        assertNull(store.stored.goalId)
    }

    @Test
    fun draftsAreKeptForResuming() {
        val viewModel = viewModel()

        viewModel.onKindChange(1)
        viewModel.onTitleChange("Lose a few kilos")
        viewModel.onSportChange(2)
        viewModel.onTargetDateSelected(millis("2027-03-01"))
        viewModel.onDayToggled(6)
        viewModel.onMinutesChange("30")

        assertEquals(1, store.stored.goalKindIndex)
        assertEquals("Lose a few kilos", store.stored.goalTitle)
        assertEquals(2, store.stored.goalSportIndex)
        assertEquals(millis("2027-03-01"), store.stored.goalTargetDateMillis)
        assertEquals(setOf(6), store.stored.goalDays)
        assertEquals("30", store.stored.goalMinutes)
    }

    @Test
    fun restoresDraftsFromSavedProgress() {
        val (restoredRepository, _) = testRepository(
            OnboardingProgress(
                goalKindIndex = 3,
                goalTitle = "General fitness",
                goalSportIndex = 1,
                goalDays = setOf(0, 1),
                goalMinutes = "30"
            )
        )
        val viewModel = GoalViewModel(gateway, restoredRepository, {}, today = { today })

        assertEquals(3, viewModel.state.value.kindIndex)
        assertEquals("General fitness", viewModel.state.value.title)
        assertEquals(1, viewModel.state.value.sportIndex)
        assertEquals(setOf(0, 1), viewModel.state.value.selectedDays)
        assertEquals("30", viewModel.state.value.minutesPerDay)
        assertNotNull(viewModel.state.value)
    }

    private fun fakeGoal() = nz.fuelstride.core.model.Goal(
        id = "goal-1",
        userId = "user-1",
        kind = GoalKind.EVENT,
        title = "Auckland Half Marathon",
        availability = GoalAvailability(1, listOf(45, 0, 0, 0, 0, 0, 0)),
        constraints = emptyList(),
        status = nz.fuelstride.core.model.GoalStatus.ACTIVE
    )
}
