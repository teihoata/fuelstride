@file:Suppress("TooManyFunctions", "ReturnCount")

package nz.fuelstride.app.feature.goal

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.app.feature.onboarding.GoalUiState
import nz.fuelstride.app.feature.onboarding.availabilityNote
import nz.fuelstride.app.feature.onboarding.goalChanges
import nz.fuelstride.app.feature.onboarding.goalCreateBody
import nz.fuelstride.app.feature.onboarding.goalFormState
import nz.fuelstride.app.feature.onboarding.hasErrors
import nz.fuelstride.app.feature.onboarding.onboardingFailureMessage
import nz.fuelstride.app.feature.onboarding.validateGoal
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalKind
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

/** Why the goal on screen is the saved copy and cannot be changed now. */
internal enum class GoalBlocked { OFFLINE, NOT_REFRESHED }

internal sealed interface GoalEditorUiState {
    data object Loading : GoalEditorUiState

    data class Failed(val offline: Boolean, val message: String?) : GoalEditorUiState

    data class Form(
        val form: GoalUiState,
        val goal: Goal?,
        val keepsTargetValue: Boolean = true,
        val canSave: Boolean = false,
        val blocked: GoalBlocked? = null
    ) : GoalEditorUiState {
        val isAdding: Boolean get() = goal == null

        /** The saved weight target, while the form is still on the kind it belongs to. */
        val targetWeightKg: Double?
            get() = goal?.targetValue?.takeIf {
                goal.kind == GoalKind.WEIGHT && form.kindIndex == GoalKind.WEIGHT.ordinal
            }

        val note: String? get() = goal?.let(::availabilityNote)
    }

    data object Saved : GoalEditorUiState
}

/** See and change the goal after onboarding, with the same form and rules. */
internal class GoalEditorViewModel(
    private val gateway: GoalGateway,
    private val today: () -> LocalDate = { LocalDate.now(ZoneId.of("Pacific/Auckland")) }
) : ViewModel() {
    private val mutableState = MutableStateFlow<GoalEditorUiState>(GoalEditorUiState.Loading)

    val state: StateFlow<GoalEditorUiState> = mutableState.asStateFlow()

    init {
        load()
    }

    fun load() {
        mutableState.value = GoalEditorUiState.Loading
        viewModelScope.launch {
            gateway.current().collect { update ->
                when (update) {
                    Loadable.Loading -> Unit

                    Loadable.Empty -> show(null, canSave = true)

                    is Loadable.Error -> mutableState.value = GoalEditorUiState.Failed(
                        offline = update.kind == LoadErrorKind.OFFLINE,
                        message = update.message
                    )

                    is Loadable.Content -> {
                        show(update.data.goal, canSave = !update.isStale)
                        if (update.refreshFailed) block()
                    }
                }
            }
        }
    }

    /** Filled once per distinct answer, so a refresh never undoes typing. */
    private fun show(goal: Goal?, canSave: Boolean) {
        val current = mutableState.value as? GoalEditorUiState.Form
        mutableState.value = if (current != null && current.goal == goal) {
            current.copy(canSave = canSave)
        } else {
            val form = goal?.let(::goalFormState) ?: GoalUiState()
            GoalEditorUiState.Form(form = form, goal = goal, canSave = canSave)
        }
    }

    private fun block() {
        viewModelScope.launch {
            val offline = gateway.freshCurrent() is ApiResult.Offline
            edit { it.copy(blocked = if (offline) GoalBlocked.OFFLINE else GoalBlocked.NOT_REFRESHED) }
        }
    }

    fun onKindChange(index: Int) = editForm { it.copy(kindIndex = index) }

    fun onTitleChange(value: String) = editForm { it.copy(title = value, titleError = null) }

    fun onSportChange(index: Int) = editForm { it.copy(sportIndex = index) }

    fun onTargetDateSelected(millis: Long?) = editForm { it.copy(targetDateMillis = millis, targetDateError = null) }

    fun onDayToggled(day: Int) = editForm {
        val days = if (day in it.selectedDays) it.selectedDays - day else it.selectedDays + day
        it.copy(selectedDays = days, daysError = null)
    }

    fun onMinutesChange(value: String) = editForm { it.copy(minutesPerDay = value, minutesError = null) }

    fun onKeepTargetChange(keeps: Boolean) = edit { it.copy(keepsTargetValue = keeps) }

    fun save() {
        val current = mutableState.value as? GoalEditorUiState.Form ?: return
        if (!current.canSave || current.form.isLoading) return
        val goal = current.goal
        val changes = goal?.let { goalChanges(it, current.form, current.keepsTargetValue) }
        if (goal != null && changes == null) {
            mutableState.value = GoalEditorUiState.Saved
            return
        }
        val validated = validateGoal(current.form, today(), saved = goal?.let(::goalFormState))
        if (validated.hasErrors()) {
            mutableState.value = current.copy(form = validated)
            return
        }
        mutableState.value = current.copy(form = validated.copy(isLoading = true, errorMessage = null))
        viewModelScope.launch {
            val result = if (goal != null && changes != null) {
                gateway.update(goal.id, changes)
            } else {
                add(validated)
            }
            if (result is ApiResult.Success) {
                GoalSignals.revision.value += 1
                mutableState.value = GoalEditorUiState.Saved
            } else {
                editForm(force = true) {
                    it.copy(isLoading = false, errorMessage = onboardingFailureMessage(result))
                }
            }
        }
    }

    /** A goal made meanwhile (another phone, or a lost answer) is changed, not doubled. */
    private suspend fun add(form: GoalUiState): ApiResult<Goal> = when (val current = gateway.freshCurrent()) {
        is ApiResult.Success -> current.data.goal?.let { existing ->
            goalChanges(existing, form, keepsTargetValue = true)
                ?.let { gateway.update(existing.id, it) }
                ?: ApiResult.Success(existing)
        } ?: gateway.create(goalCreateBody(form))

        is ApiResult.Error -> current

        is ApiResult.Offline -> current
    }

    private fun edit(change: (GoalEditorUiState.Form) -> GoalEditorUiState.Form) {
        val current = mutableState.value as? GoalEditorUiState.Form ?: return
        mutableState.value = change(current)
    }

    private fun editForm(force: Boolean = false, change: (GoalUiState) -> GoalUiState) = edit {
        if (it.form.isLoading && !force) it else it.copy(form = change(it.form))
    }
}
