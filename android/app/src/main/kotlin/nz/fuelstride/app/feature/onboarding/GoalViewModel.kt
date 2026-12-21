@file:Suppress("MagicNumber", "LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.GoalAvailability
import nz.fuelstride.core.model.GoalCreateBody
import nz.fuelstride.core.model.GoalKind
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
        val validated = validated(current)
        val errors = listOf(
            validated.titleError,
            validated.daysError,
            validated.minutesError,
            validated.targetDateError
        )
        if (errors.any { it != null }) {
            mutableState.value = validated
            return
        }
        val title = validated.title.trim()
        val minutes = validated.minutesPerDay.trim().toIntOrNull() ?: 0
        val targetDate = validated.targetDateMillis?.let { millis ->
            Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()
        }
        val kind = GoalKind.entries[validated.kindIndex.coerceIn(GoalKind.entries.indices)]
        val sport = if (validated.sportIndex == 0) {
            null
        } else {
            Sport.entries.getOrNull(validated.sportIndex - 1)
        }
        val body = GoalCreateBody(
            kind = kind,
            title = title,
            sport = sport,
            targetDate = targetDate?.toString(),
            availability = GoalAvailability(
                daysPerWeek = validated.selectedDays.size,
                minutesPerDay = WeekdayLabels.indices.map { day ->
                    if (day in validated.selectedDays) minutes else 0
                }
            ),
            constraints = emptyList()
        )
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

    private fun validated(current: GoalUiState): GoalUiState {
        val title = current.title.trim()
        val titleError = when {
            title.length < 2 -> "Give your goal a short title."
            title.length > 80 -> "Keep the title under 80 characters."
            else -> null
        }
        val daysError = if (current.selectedDays.isEmpty()) "Pick at least one day a week." else null
        val minutes = current.minutesPerDay.trim().toIntOrNull()
        val minutesError = if (minutes == null || minutes !in MIN_MINUTES..MAX_MINUTES) {
            "Enter minutes per day between $MIN_MINUTES and $MAX_MINUTES."
        } else {
            null
        }
        val targetDate = current.targetDateMillis?.let { millis ->
            Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()
        }
        val targetDateError = if (targetDate != null && !targetDate.isAfter(today())) {
            "Choose a date in the future."
        } else {
            null
        }
        return current.copy(
            titleError = titleError,
            daysError = daysError,
            minutesError = minutesError,
            targetDateError = targetDateError
        )
    }

    private companion object {
        const val MIN_MINUTES: Int = 10
        const val MAX_MINUTES: Int = 300
    }
}
