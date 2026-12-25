@file:Suppress("MagicNumber", "LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.Sport
import nz.fuelstride.core.network.ApiResult

val GoalKindLabels: List<String> = listOf("Event", "Weight change", "Performance", "General fitness", "Strength")

val GoalSportLabels: List<String> = listOf("No sport") + Sport.entries.map { sportLabel(it) }

val WeekdayLabels: List<String> = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

private fun sportLabel(sport: Sport): String =
    sport.name.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }

data class GoalUiState(
    val kindIndex: Int = 0,
    val title: String = "",
    val sportIndex: Int = 0,
    val targetDateMillis: Long? = null,
    val selectedDays: Set<Int> = emptySet(),
    val minutesPerDay: String = "45",
    val titleError: String? = null,
    val daysError: String? = null,
    val minutesError: String? = null,
    val targetDateError: String? = null,
    val isLoading: Boolean = false,
    val errorMessage: String? = null
)

/** Create the person's goal: kind, title, sport, target date and weekly availability. */
class GoalViewModel(
    private val gateway: OnboardingGateway,
    private val progressRepository: OnboardingProgressRepository,
    private val onNext: () -> Unit,
    private val today: () -> LocalDate = { LocalDate.now(ZoneId.of("Pacific/Auckland")) }
) : ViewModel() {
    private val mutableState = MutableStateFlow(initialState())

    val state: StateFlow<GoalUiState> = mutableState.asStateFlow()

    fun onKindChange(index: Int) {
        if (index !in GoalKindLabels.indices) return
        mutableState.value = mutableState.value.copy(kindIndex = index)
        progressRepository.update { it.copy(goalKindIndex = index) }
    }

    fun onTitleChange(value: String) {
        mutableState.value = mutableState.value.copy(title = value, titleError = null, errorMessage = null)
        progressRepository.update { it.copy(goalTitle = value) }
    }

    fun onSportChange(index: Int) {
        if (index !in GoalSportLabels.indices) return
        mutableState.value = mutableState.value.copy(sportIndex = index)
        progressRepository.update { it.copy(goalSportIndex = index) }
    }

    fun onTargetDateSelected(millis: Long?) {
        mutableState.value = mutableState.value.copy(targetDateMillis = millis, targetDateError = null)
        progressRepository.update { it.copy(goalTargetDateMillis = millis) }
    }

    fun onDayToggled(day: Int) {
        if (day !in WeekdayLabels.indices) return
        val current = mutableState.value
        val days = if (day in current.selectedDays) current.selectedDays - day else current.selectedDays + day
        mutableState.value = current.copy(selectedDays = days, daysError = null)
        progressRepository.update { it.copy(goalDays = days) }
    }

    fun onMinutesChange(value: String) {
        mutableState.value = mutableState.value.copy(minutesPerDay = value, minutesError = null, errorMessage = null)
        progressRepository.update { it.copy(goalMinutes = value) }
    }

    fun submit() {
        val current = mutableState.value
        if (current.isLoading) return
        val validated = validateGoal(current, today())
        if (validated.hasErrors()) {
            mutableState.value = validated
            return
        }
        val body = goalCreateBody(validated)
        mutableState.value = validated.copy(isLoading = true, errorMessage = null)
        viewModelScope.launch {
            when (val result = gateway.createGoal(body)) {
                is ApiResult.Success -> {
                    progressRepository.update {
                        it.copy(goalId = result.data.id, goalTitle = result.data.title)
                    }
                    mutableState.value = mutableState.value.copy(isLoading = false)
                    onNext()
                }

                else -> mutableState.value = mutableState.value.copy(
                    isLoading = false,
                    errorMessage = onboardingFailureMessage(result)
                )
            }
        }
    }

    private fun initialState(): GoalUiState {
        val progress = progressRepository.progress.value
        return GoalUiState(
            kindIndex = progress.goalKindIndex.coerceIn(GoalKindLabels.indices),
            title = progress.goalTitle,
            sportIndex = progress.goalSportIndex.coerceIn(GoalSportLabels.indices),
            targetDateMillis = progress.goalTargetDateMillis,
            selectedDays = progress.goalDays.filter { it in WeekdayLabels.indices }.toSet(),
            minutesPerDay = progress.goalMinutes
        )
    }
}
