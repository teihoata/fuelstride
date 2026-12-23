package nz.fuelstride.core.repository

import nz.fuelstride.core.model.ErrorCode

/** What kind of failure produced a [Loadable.Error]. */
public enum class LoadErrorKind {
    OFFLINE,
    API
}

/** The state a repository read exposes to a screen, mirroring the app's one state shape. */
public sealed interface Loadable<out T> {
    public data object Loading : Loadable<Nothing>

    public data object Empty : Loadable<Nothing>

    /** [refreshFailed] marks saved data that a finished fetch could not replace. */
    public data class Content<T>(
        public val data: T,
        public val isStale: Boolean,
        public val refreshFailed: Boolean = false
    ) : Loadable<T>

    public data class Error(
        public val kind: LoadErrorKind,
        public val code: ErrorCode? = null,
        public val message: String? = null
    ) : Loadable<Nothing>
}
