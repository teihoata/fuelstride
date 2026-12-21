@file:Suppress("MagicNumber")

package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.Sex
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.network.ApiResult

val AboutYouSexOptions: List<String> = listOf("Female", "Male", "Prefer not to say")

data class AboutYouUiState(
    val birthYear: String = "",
    val sexIndex: Int = OnboardingProgress.SEX_UNSPECIFIED_INDEX,
    val heightCm: String = "",
    val weightKg: String = "",
    val birthYearError: String? = null,
    val heightError: String? = null,
    val weightError: String? = null,
    val isLoading: Boolean = false,
    val errorMessage: String? = null
)

/** Optional profile details: birth year, sex, height and weight, each with why it helps. */
class AboutYouViewModel(
    private val gateway: OnboardingGateway,
    private val progressRepository: OnboardingProgressRepository,
    private val onNext: () -> Unit,
    private val currentYear: () -> Int = { LocalDate.now(ZoneId.of("Pacific/Auckland")).year }
) : ViewModel() {
    private val mutableState = MutableStateFlow(
        progressRepository.progress.value.let { progress ->
            AboutYouUiState(
                birthYear = progress.birthYear,
                sexIndex = progress.sexIndex.coerceIn(AboutYouSexOptions.indices),
                heightCm = progress.heightCm,
                weightKg = progress.weightKg
            )
        }
    )

    val state: StateFlow<AboutYouUiState> = mutableState.asStateFlow()

    fun onBirthYearChange(value: String) {
        mutableState.value = mutableState.value.copy(birthYear = value, birthYearError = null, errorMessage = null)
        progressRepository.update { it.copy(birthYear = value) }
    }

    fun onSexChange(index: Int) {
        if (index !in AboutYouSexOptions.indices) return
        mutableState.value = mutableState.value.copy(sexIndex = index)
        progressRepository.update { it.copy(sexIndex = index) }
    }

    fun onHeightChange(value: String) {
        mutableState.value = mutableState.value.copy(heightCm = value, heightError = null, errorMessage = null)
        progressRepository.update { it.copy(heightCm = value) }
    }

    fun onWeightChange(value: String) {
        mutableState.value = mutableState.value.copy(weightKg = value, weightError = null, errorMessage = null)
        progressRepository.update { it.copy(weightKg = value) }
    }

    fun skip() {
        if (mutableState.value.isLoading) return
        onNext()
    }

    fun save() {
        val current = mutableState.value
        if (current.isLoading) return
        val validated = validated(current)
        val errors = listOf(validated.birthYearError, validated.heightError, validated.weightError)
        if (errors.any { it != null }) {
            mutableState.value = validated
            return
        }
        val body = UpdateMeBody(
            birthYear = validated.birthYear.trim().takeIf { it.isNotEmpty() }?.toIntOrNull(),
            sex = when (validated.sexIndex) {
                0 -> Sex.FEMALE
                1 -> Sex.MALE
                else -> null
            },
            heightCm = validated.heightCm.trim().takeIf { it.isNotEmpty() }?.toDoubleOrNull(),
            weightKg = validated.weightKg.trim().takeIf { it.isNotEmpty() }?.toDoubleOrNull()
        )
        if (body == UpdateMeBody()) {
            onNext()
        } else {
            mutableState.value = validated.copy(isLoading = true, errorMessage = null)
            viewModelScope.launch {
                when (val result = gateway.updateProfile(body)) {
                    is ApiResult.Success -> {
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
    }

    private fun validated(current: AboutYouUiState): AboutYouUiState {
        val yearText = current.birthYear.trim()
        val yearError = if (yearText.isEmpty()) {
            null
        } else {
            val year = yearText.toIntOrNull()
            if (year == null || year !in MIN_BIRTH_YEAR..currentYear()) {
                "Enter a birth year between $MIN_BIRTH_YEAR and ${currentYear()}."
            } else {
                null
            }
        }
        val heightText = current.heightCm.trim()
        val heightError = if (heightText.isEmpty()) {
            null
        } else {
            val height = heightText.toDoubleOrNull()
            if (height == null || height !in MIN_HEIGHT_CM..MAX_HEIGHT_CM) {
                "Enter a height in centimetres between 80 and 250."
            } else {
                null
            }
        }
        val weightText = current.weightKg.trim()
        val weightError = if (weightText.isEmpty()) {
            null
        } else {
            val weight = weightText.toDoubleOrNull()
            if (weight == null || weight !in MIN_WEIGHT_KG..MAX_WEIGHT_KG) {
                "Enter a weight in kilograms between 25 and 400."
            } else {
                null
            }
        }
        return current.copy(
            birthYearError = yearError,
            heightError = heightError,
            weightError = weightError
        )
    }

    private companion object {
        const val MIN_BIRTH_YEAR: Int = 1900
        const val MIN_HEIGHT_CM: Double = 80.0
        const val MAX_HEIGHT_CM: Double = 250.0
        const val MIN_WEIGHT_KG: Double = 25.0
        const val MAX_WEIGHT_KG: Double = 400.0
    }
}
