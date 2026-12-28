package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.network.ApiResult

/** Which part of sign-in the person is on: their email, or the 6-digit code. */
enum class SignInPhase {
    EMAIL,
    CODE
}

/** What the sign-in step knows about the ways to sign in. */
sealed interface SignInMethodsState {
    data object Loading : SignInMethodsState

    data class Ready(val methods: SignInMethods) : SignInMethodsState

    data class Failed(val offline: Boolean) : SignInMethodsState
}

data class SignInUiState(
    val methods: SignInMethodsState = SignInMethodsState.Loading,
    /** Set while the browser should be opened. */
    val authorizationUrl: String? = null,
    val isStartingGoogle: Boolean = false,
    val isCompletingGoogle: Boolean = false,
    /** Why Google sign-in didn't work, shown above its button until the next tap. */
    val googleError: String? = null,
    val phase: SignInPhase = SignInPhase.EMAIL,
    val email: String = "",
    val code: String = "",
    val emailError: String? = null,
    val codeError: String? = null,
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val notice: String? = null
)

private val SignInUiState.isBusy: Boolean
    get() = isLoading || isStartingGoogle || isCompletingGoogle

internal const val SESSION_ENDED_NOTICE: String = "You've been signed out. Sign in again to carry on."

private val EMAIL_PATTERN: Regex = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
private val CODE_PATTERN: Regex = Regex("^\\d{6}$")

/** Sign in with Google, or with an email address then a 6-digit code. */
@Suppress("TooManyFunctions")
class SignInViewModel(
    private val gateway: OnboardingGateway,
    private val progressRepository: OnboardingProgressRepository,
    private val googleSignIn: GoogleSignInSession,
    private val onNext: () -> Unit
) : ViewModel() {
    private val mutableState = MutableStateFlow(
        SignInUiState(
            email = progressRepository.progress.value.email,
            notice = SESSION_ENDED_NOTICE.takeIf { progressRepository.progress.value.sessionExpired }
        )
    )

    val state: StateFlow<SignInUiState> = mutableState.asStateFlow()

    init {
        loadMethods()
        viewModelScope.launch {
            googleSignIn.callback.collect { if (it != null) onGoogleCallback() }
        }
    }

    fun loadMethods() {
        mutableState.value = mutableState.value.copy(methods = SignInMethodsState.Loading)
        viewModelScope.launch {
            val methods = when (val result = gateway.signInMethods()) {
                is ApiResult.Success -> SignInMethodsState.Ready(result.data)
                is ApiResult.Offline -> SignInMethodsState.Failed(offline = true)
                is ApiResult.Error -> SignInMethodsState.Failed(offline = false)
            }
            mutableState.value = mutableState.value.copy(methods = methods)
        }
    }

    /** Starts a new attempt. Any earlier one is forgotten, so only the latest answer counts. */
    fun continueWithGoogle() {
        if (mutableState.value.isBusy) return
        googleSignIn.pending = null
        mutableState.value = mutableState.value.copy(
            isStartingGoogle = true,
            googleError = null,
            errorMessage = null,
            notice = null
        )
        val verifier = newCodeVerifier()
        viewModelScope.launch {
            when (val result = gateway.startGoogleSignIn(codeChallenge(verifier))) {
                is ApiResult.Success -> {
                    googleSignIn.pending = PendingGoogleSignIn(result.data.state, verifier)
                    mutableState.value = mutableState.value.copy(
                        isStartingGoogle = false,
                        authorizationUrl = result.data.authorizationUrl
                    )
                }

                else -> {
                    mutableState.value = mutableState.value.copy(isStartingGoogle = false)
                    showGoogleFailure(result)
                    // The server switched Google off since the page loaded.
                    if (result is ApiResult.Error && result.code == ErrorCode.FEATURE_UNAVAILABLE) loadMethods()
                }
            }
        }
    }

    fun onAuthorizationOpened() {
        mutableState.value = mutableState.value.copy(authorizationUrl = null)
    }

    fun onAuthorizationOpenFailed() {
        googleSignIn.pending = null
        mutableState.value = mutableState.value.copy(
            authorizationUrl = null,
            googleError = "Couldn't open a browser. Install or switch on a browser, then try again."
        )
    }

    private fun onGoogleCallback() {
        val (callback, attempt) = googleSignIn.claim() ?: return
        val code = callback.code
        if (callback.error != null || code == null) {
            mutableState.value = mutableState.value.copy(
                googleError = googleCallbackMessage(callback.error),
                errorMessage = null,
                notice = null
            )
            return
        }
        mutableState.value = mutableState.value.copy(
            isCompletingGoogle = true,
            googleError = null,
            errorMessage = null,
            notice = null
        )
        viewModelScope.launch {
            when (val result = gateway.completeGoogleSignIn(code, attempt.codeVerifier)) {
                is ApiResult.Success -> {
                    progressRepository.update { it.copy(signedIn = true, sessionExpired = false) }
                    mutableState.value = mutableState.value.copy(isCompletingGoogle = false)
                    onNext()
                }

                else -> {
                    mutableState.value = mutableState.value.copy(isCompletingGoogle = false)
                    showGoogleFailure(result)
                }
            }
        }
    }

    /** Being offline passes by itself, so it is a toast; the rest stays beside the button. */
    private fun showGoogleFailure(result: ApiResult<*>) {
        val message = googleFailureMessage(result)
        mutableState.value = if (result is ApiResult.Offline) {
            mutableState.value.copy(errorMessage = message)
        } else {
            mutableState.value.copy(googleError = message)
        }
    }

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
        if (mutableState.value.isBusy) return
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
        if (current.isBusy) return
        val email = current.email.trim()
        if (!CODE_PATTERN.matches(current.code)) {
            mutableState.value = current.copy(codeError = "Enter the 6-digit code.", errorMessage = null)
            return
        }
        mutableState.value = current.copy(isLoading = true, codeError = null, errorMessage = null)
        viewModelScope.launch {
            when (val result = gateway.verifyOtp(email, current.code)) {
                is ApiResult.Success -> {
                    progressRepository.update { it.copy(email = email, signedIn = true, sessionExpired = false) }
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
        if (current.isBusy) return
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
            phase = current.phase,
            emailError = null,
            errorMessage = null,
            googleError = null,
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
