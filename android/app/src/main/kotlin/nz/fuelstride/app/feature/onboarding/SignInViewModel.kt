package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.network.ApiResult

/** Which part of sign-in the person is on: their email, or the 6-digit code. */
enum class SignInPhase {
    EMAIL,
    CODE
}

data class SignInUiState(
    val phase: SignInPhase = SignInPhase.EMAIL,
    val email: String = "",
    val code: String = "",
    val emailError: String? = null,
    val codeError: String? = null,
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val notice: String? = null
)

private val EMAIL_PATTERN: Regex = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
private val CODE_PATTERN: Regex = Regex("^\\d{6}$")

/** Sign in with an email address, then a 6-digit code. */
class SignInViewModel(
    private val gateway: OnboardingGateway,
    private val progressRepository: OnboardingProgressRepository,
    private val onNext: () -> Unit
) : ViewModel() {
    private val mutableState = MutableStateFlow(SignInUiState(email = progressRepository.progress.value.email))

    val state: StateFlow<SignInUiState> = mutableState.asStateFlow()

    fun onEmailChange(value: String) {
        mutableState.value = mutableState.value.copy(
            email = value,
            emailError = null,
            errorMessage = null
        )
        progressRepository.update { it.copy(email = value) }
    }

    fun onCodeChange(value: String) {
        val digits = value.filter { it.isDigit() }.take(CODE_LENGTH)
        mutableState.value = mutableState.value.copy(
            code = digits,
            codeError = null,
            errorMessage = null
        )
    }

    fun requestCode() {
        sendCode(resending = false)
    }

    fun resendCode() {
        sendCode(resending = true)
    }

    fun backToEmail() {
        if (mutableState.value.isLoading) return
        mutableState.value = mutableState.value.copy(
            phase = SignInPhase.EMAIL,
            code = "",
            codeError = null,
            emailError = null,
            errorMessage = null,
            notice = null
        )
    }

    fun verifyCode() {
        val current = mutableState.value
        if (current.isLoading) return
        val email = current.email.trim()
        if (!CODE_PATTERN.matches(current.code)) {
            mutableState.value = current.copy(codeError = "Enter the 6-digit code.", errorMessage = null)
            return
        }
        mutableState.value = current.copy(isLoading = true, codeError = null, errorMessage = null)
        viewModelScope.launch {
            when (val result = gateway.verifyOtp(email, current.code)) {
                is ApiResult.Success -> {
                    progressRepository.update { it.copy(email = email, signedIn = true) }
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

    private fun sendCode(resending: Boolean) {
        val current = mutableState.value
        if (current.isLoading) return
        val email = current.email.trim()
        if (!EMAIL_PATTERN.matches(email)) {
            mutableState.value = current.copy(
                emailError = "Enter a valid email address.",
                errorMessage = null
            )
            return
        }
        progressRepository.update { it.copy(email = email) }
        mutableState.value = current.copy(
            email = email,
            phase = SignInPhase.EMAIL,
            emailError = null,
            errorMessage = null,
            isLoading = true
        )
        viewModelScope.launch {
            when (val result = gateway.requestOtp(email)) {
                is ApiResult.Success -> mutableState.value = mutableState.value.copy(
                    phase = SignInPhase.CODE,
                    isLoading = false,
                    notice = if (resending) {
                        "We sent a new code to $email."
                    } else {
                        "We sent a 6-digit code to $email."
                    }
                )

                else -> mutableState.value = mutableState.value.copy(
                    isLoading = false,
                    errorMessage = onboardingFailureMessage(result)
                )
            }
        }
    }

    private companion object {
        const val CODE_LENGTH: Int = 6
    }
}
