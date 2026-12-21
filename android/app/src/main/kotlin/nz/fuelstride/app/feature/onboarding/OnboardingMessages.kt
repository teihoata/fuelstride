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
