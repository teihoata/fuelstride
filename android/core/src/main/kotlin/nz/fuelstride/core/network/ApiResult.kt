package nz.fuelstride.core.network

import kotlinx.serialization.json.JsonElement
import nz.fuelstride.core.model.ErrorCode

/** The typed outcome of one API call. */
public sealed interface ApiResult<out T> {
    /** The server answered with a successful response body. */
    public data class Success<T>(public val data: T) : ApiResult<T>

    /** The server answered with the contract's error body. */
    public data class Error(
        public val code: ErrorCode,
        public val message: String,
        public val details: JsonElement? = null
    ) : ApiResult<Nothing>

    /** The device could not reach the API: there was no HTTP response. */
    public data object Offline : ApiResult<Nothing>
}
