@file:Suppress("MagicNumber", "ReturnCount", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.roundToLong
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.Profile
import nz.fuelstride.core.model.Sex
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

internal sealed interface AccountUiState {
    data object Loading : AccountUiState

    data class Content(
        val email: String,
        val displayName: String?,
        val isStale: Boolean,
        val signingOut: Boolean = false,
        val deleting: Boolean = false,
        val showDeleteConfirm: Boolean = false,
        val notice: String? = null,
        val noticeIsError: Boolean = false
    ) : AccountUiState

    data object Offline : AccountUiState

    data class Error(val message: String) : AccountUiState
}

private data class AccountAction(
    val signingOut: Boolean = false,
    val deleting: Boolean = false,
    val showDeleteConfirm: Boolean = false,
    val notice: String? = null,
    val noticeIsError: Boolean = false
)

@OptIn(ExperimentalCoroutinesApi::class)
@Suppress("TooManyFunctions")
internal class AccountViewModel(
    private val gateway: SettingsGateway,
    private val onSignedOut: () -> Unit = {},
    private val onAccountDeleted: () -> Unit = {}
) : ViewModel() {
    private val reload = MutableStateFlow(0)
    private val mutableState = MutableStateFlow<AccountUiState>(AccountUiState.Loading)
    private var loadable: Loadable<MeResponse> = Loadable.Loading
    private var action = AccountAction()

    val state: StateFlow<AccountUiState> = mutableState.asStateFlow()

    init {
        viewModelScope.launch {
            reload.flatMapLatest { gateway.me() }.collect { value ->
                loadable = value
                render()
            }
        }
    }

    fun retry() {
        action = AccountAction()
        mutableState.value = AccountUiState.Loading
        reload.value += 1
    }

    fun signOut() {
        if (action.signingOut || action.deleting) return
        action = action.copy(signingOut = true, notice = null)
        render()
        viewModelScope.launch {
            gateway.signOut()
            action = action.copy(signingOut = false)
            render()
            onSignedOut()
        }
    }

    fun requestDelete() {
        if (action.signingOut || action.deleting) return
        if (loadable !is Loadable.Content) return
        action = action.copy(showDeleteConfirm = true, notice = null)
        render()
    }

    fun dismissDelete() {
        if (action.deleting) return
        action = action.copy(showDeleteConfirm = false)
        render()
    }

    fun confirmDelete() {
        if (action.deleting) return
        action = action.copy(showDeleteConfirm = false, deleting = true, notice = null)
        render()
        viewModelScope.launch {
            when (val result = gateway.deleteAccount()) {
                is ApiResult.Success -> {
                    action = action.copy(deleting = false)
                    render()
                    onAccountDeleted()
                }

                else -> {
                    action = action.copy(
                        deleting = false,
                        notice = settingsFailureMessage(result, "Couldn't delete your account. Try again."),
                        noticeIsError = true
                    )
                    render()
                }
            }
        }
    }

    private fun render() {
        val current = loadable
        val ui = when (current) {
            Loadable.Loading -> AccountUiState.Loading

            Loadable.Empty -> AccountUiState.Content(
                email = "",
                displayName = null,
                isStale = false
            )

            is Loadable.Error -> if (current.kind == LoadErrorKind.OFFLINE) {
                AccountUiState.Offline
            } else {
                AccountUiState.Error(current.message ?: "Could not load your account. Try again.")
            }

            is Loadable.Content -> AccountUiState.Content(
                email = current.data.user.email,
                displayName = current.data.profile.displayName,
                isStale = current.isStale,
                signingOut = action.signingOut,
                deleting = action.deleting,
                showDeleteConfirm = action.showDeleteConfirm,
                notice = action.notice,
                noticeIsError = action.noticeIsError
            )
        }
        mutableState.value = ui
    }
}

internal data class EditProfileErrors(
    val birthYear: String? = null,
    val height: String? = null,
    val weight: String? = null
)

internal sealed interface EditProfileUiState {
    data object Loading : EditProfileUiState

    data class Content(
        val displayName: String = "",
        val birthYear: String = "",
        val sexIndex: Int = SEX_UNSPECIFIED_INDEX,
        val heightCm: String = "",
        val weightKg: String = "",
        val errors: EditProfileErrors = EditProfileErrors(),
        val isSaving: Boolean = false,
        val errorMessage: String? = null,
        val isStale: Boolean = false
    ) : EditProfileUiState

    data object Offline : EditProfileUiState

    data class Error(val message: String) : EditProfileUiState
}

internal const val SEX_UNSPECIFIED_INDEX: Int = 2

@Suppress("TooManyFunctions")
internal class EditProfileViewModel(
    private val gateway: SettingsGateway,
    private val onSaved: () -> Unit = {},
    private val currentYear: () -> Int = { LocalDate.now(ZoneId.of("Pacific/Auckland")).year }
) : ViewModel() {
    private val mutableState = MutableStateFlow<EditProfileUiState>(EditProfileUiState.Loading)

    val state: StateFlow<EditProfileUiState> = mutableState.asStateFlow()

    init {
        load()
    }

    fun retry() {
        load()
    }

    fun updateDisplayName(value: String) = updateContent { it.copy(displayName = value, errorMessage = null) }

    fun updateBirthYear(value: String) = updateContent {
        it.copy(birthYear = value, errors = it.errors.copy(birthYear = null), errorMessage = null)
    }

    fun updateSex(index: Int) {
        if (index !in 0..2) return
        updateContent { it.copy(sexIndex = index) }
    }

    fun updateHeightCm(value: String) = updateContent {
        it.copy(heightCm = value, errors = it.errors.copy(height = null), errorMessage = null)
    }

    fun updateWeightKg(value: String) = updateContent {
        it.copy(weightKg = value, errors = it.errors.copy(weight = null), errorMessage = null)
    }

    fun save() {
        val current = mutableState.value as? EditProfileUiState.Content ?: return
        if (current.isSaving) return
        val validated = validate(current)
        if (validated.errors != EditProfileErrors()) {
            mutableState.value = validated
            return
        }
        val body = UpdateMeBody(
            displayName = validated.displayName.trim().ifEmpty { null },
            birthYear = validated.birthYear.trim().ifEmpty { null }?.toIntOrNull(),
            sex = when (validated.sexIndex) {
                0 -> Sex.FEMALE
                1 -> Sex.MALE
                else -> Sex.UNSPECIFIED
            },
            heightCm = validated.heightCm.trim().ifEmpty { null }?.toDoubleOrNull(),
            weightKg = validated.weightKg.trim().ifEmpty { null }?.toDoubleOrNull()
        )
        mutableState.value = validated.copy(isSaving = true, errorMessage = null)
        viewModelScope.launch {
            when (val result = gateway.updateProfile(body)) {
                is ApiResult.Success -> {
                    val latest = mutableState.value as? EditProfileUiState.Content ?: return@launch
                    mutableState.value = latest.copy(isSaving = false)
                    onSaved()
                }

                else -> {
                    val latest = mutableState.value as? EditProfileUiState.Content ?: return@launch
                    mutableState.value = latest.copy(
                        isSaving = false,
                        errorMessage = settingsFailureMessage(result, "Couldn't save your profile. Try again.")
                    )
                }
            }
        }
    }

    private fun load() {
        mutableState.value = EditProfileUiState.Loading
        viewModelScope.launch {
            when (val loadable = gateway.me().first { it !is Loadable.Loading }) {
                Loadable.Empty -> mutableState.value = EditProfileUiState.Error("Couldn't load your profile.")

                is Loadable.Error -> mutableState.value = if (loadable.kind == LoadErrorKind.OFFLINE) {
                    EditProfileUiState.Offline
                } else {
                    EditProfileUiState.Error(loadable.message ?: "Couldn't load your profile. Try again.")
                }

                is Loadable.Content -> mutableState.value = contentFrom(loadable.data.profile, loadable.isStale)

                Loadable.Loading -> Unit
            }
        }
    }

    private fun contentFrom(profile: Profile, isStale: Boolean): EditProfileUiState.Content =
        EditProfileUiState.Content(
            displayName = profile.displayName.orEmpty(),
            birthYear = profile.birthYear?.toString().orEmpty(),
            sexIndex = when (profile.sex) {
                Sex.FEMALE -> 0
                Sex.MALE -> 1
                Sex.UNSPECIFIED, null -> SEX_UNSPECIFIED_INDEX
            },
            heightCm = formatNumberInput(profile.heightCm),
            weightKg = formatNumberInput(profile.weightKg),
            isStale = isStale
        )

    private fun validate(content: EditProfileUiState.Content): EditProfileUiState.Content {
        val yearText = content.birthYear.trim()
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
        val heightText = content.heightCm.trim()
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
        val weightText = content.weightKg.trim()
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
        return content.copy(
            errors = EditProfileErrors(
                birthYear = yearError,
                height = heightError,
                weight = weightError
            )
        )
    }

    private fun updateContent(transform: (EditProfileUiState.Content) -> EditProfileUiState.Content) {
        val current = mutableState.value as? EditProfileUiState.Content ?: return
        if (current.isSaving) return
        mutableState.value = transform(current)
    }

    private fun formatNumberInput(value: Double?): String {
        if (value == null) return ""
        val rounded = value.roundToLong()
        return if (value == rounded.toDouble()) rounded.toString() else value.toString()
    }

    private companion object {
        const val MIN_BIRTH_YEAR: Int = 1900
        const val MIN_HEIGHT_CM: Double = 80.0
        const val MAX_HEIGHT_CM: Double = 250.0
        const val MIN_WEIGHT_KG: Double = 25.0
        const val MAX_WEIGHT_KG: Double = 400.0
    }
}
