package nz.fuelstride.app.feature.onboarding

import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.network.ApiResult

/** Plain, specific messages for failed onboarding calls. */
internal fun onboardingFailureMessage(result: ApiResult<*>): String = when (result) {
    is ApiResult.Offline -> "You're offline. Check your connection and try again."

    is ApiResult.Error -> when (result.code) {
        ErrorCode.UNAUTHORIZED -> "That code didn't work. Check it and try again."
        ErrorCode.VALIDATION_ERROR -> "Check the details and try again."
        ErrorCode.RATE_LIMITED -> "Too many tries. Wait a minute, then try again."
        ErrorCode.CONSENT_REQUIRED -> "Allow AI features before generating a plan."
        ErrorCode.FEATURE_UNAVAILABLE -> "This feature isn't switched on yet."
        else -> "Something went wrong. Try again."
    }

    is ApiResult.Success -> ""
}

/** The message for an error the server's redirect named. */
internal fun googleCallbackMessage(error: String?): String? = when (error) {
    // Backing out was the person's own choice.
    "cancelled" -> null

    "not_allowed" -> "This Google account is not allowed on this server. Continue with another one."

    "expired" -> "That sign-in took too long. Try again."

    else -> "Google sign-in didn't work. Try again."
}

/** The message for a failed start or complete call. */
internal fun googleFailureMessage(result: ApiResult<*>): String = when {
    result is ApiResult.Error && result.code == ErrorCode.UNAUTHORIZED -> "Google sign-in didn't work. Try again."

    result is ApiResult.Error && result.code == ErrorCode.FEATURE_UNAVAILABLE ->
        "Google sign-in isn't switched on for this server."

    else -> onboardingFailureMessage(result)
}
