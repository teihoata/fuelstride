package nz.fuelstride.app.feature.goal

import java.time.LocalDate
import nz.fuelstride.app.feature.onboarding.MainDispatcherRule
import nz.fuelstride.app.feature.train.SampleData
import nz.fuelstride.core.model.GoalClearableField
import nz.fuelstride.core.model.GoalCurrentResponse
import nz.fuelstride.core.model.GoalKind
import nz.fuelstride.core.model.GoalUpdateBody
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class GoalEditorViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val gateway = FakeGoalGateway()

    private fun viewModel(): GoalEditorViewModel =
        GoalEditorViewModel(gateway, today = { LocalDate.parse("2026-12-21") })

    private fun GoalEditorViewModel.form(): GoalEditorUiState.Form = state.value as GoalEditorUiState.Form

    @Test
    fun savingUnchangedSendsNothing() {
        val viewModel = viewModel()
        assertTrue(viewModel.form().note.orEmpty().contains("Wed 60 min"))

        viewModel.save()

        assertEquals(GoalEditorUiState.Saved, viewModel.state.value)
        assertTrue(gateway.changed.isEmpty())
        assertTrue(gateway.created.isEmpty())
    }

    @Test
    fun onlyWhatChangedIsSent() {
        val viewModel = viewModel()
        viewModel.onTitleChange("Rotorua Marathon")

        viewModel.save()

        assertEquals(SampleData.goal.id to GoalUpdateBody(title = "Rotorua Marathon"), gateway.changed.single())
    }

    @Test
    fun aRemovedDateAndSportAreCleared() {
        val viewModel = viewModel()
        viewModel.onTargetDateSelected(null)
        viewModel.onSportChange(0)

        viewModel.save()

        val clear = listOf(GoalClearableField.SPORT, GoalClearableField.TARGET_DATE)
        assertEquals(GoalUpdateBody(clear = clear), gateway.changed.single().second)
    }

    @Test
    fun aTargetWeightIsShownAndRemovable() {
        gateway.saved = SampleData.goal.copy(kind = GoalKind.WEIGHT, targetValue = 68.0)
        val viewModel = viewModel()
        assertEquals(68.0, viewModel.form().targetWeightKg)
        viewModel.onKindChange(GoalKind.EVENT.ordinal)
        assertEquals(null, viewModel.form().targetWeightKg)
        viewModel.onKindChange(GoalKind.WEIGHT.ordinal)
        viewModel.onKeepTargetChange(false)

        viewModel.save()

        val clear = listOf(GoalClearableField.TARGET_VALUE)
        assertEquals(GoalUpdateBody(clear = clear), gateway.changed.single().second)
    }

    @Test
    fun withNoGoalOneIsAdded() {
        gateway.saved = null
        val viewModel = viewModel()
        assertTrue(viewModel.form().isAdding)
        viewModel.onTitleChange("Auckland Half Marathon")
        viewModel.onDayToggled(0)

        viewModel.save()

        assertEquals(1, gateway.created.size)
        assertEquals(GoalEditorUiState.Saved, viewModel.state.value)
    }

    @Test
    fun addingChangesAGoalMadeMeanwhileInsteadOfMakingASecond() {
        gateway.saved = null
        val viewModel = viewModel()
        gateway.fresh = ApiResult.Success(GoalCurrentResponse(SampleData.goal))
        viewModel.onTitleChange("Rotorua Marathon")
        viewModel.onDayToggled(0)

        viewModel.save()

        assertTrue(gateway.created.isEmpty())
        assertEquals(1, gateway.changed.size)
    }

    @Test
    fun offlineShowsTheSavedGoalAndCannotChangeIt() {
        val saved = GoalCurrentResponse(SampleData.goal)
        gateway.updates = listOf(
            Loadable.Content(saved, isStale = true),
            Loadable.Content(saved, isStale = true, refreshFailed = true)
        )
        gateway.fresh = ApiResult.Offline
        val viewModel = viewModel()

        viewModel.save()

        assertEquals(GoalBlocked.OFFLINE, viewModel.form().blocked)
        assertFalse(viewModel.form().canSave)
        assertEquals(SampleData.goal.title, viewModel.form().form.title)
        assertTrue(gateway.changed.isEmpty())
    }
}
