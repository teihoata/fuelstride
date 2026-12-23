@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions")

package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.util.Base64
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import nz.fuelstride.core.model.ConnectMethod
import nz.fuelstride.core.model.Connection
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.ImportFormat
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.network.ApiResult

/** How far the Health Connect permission check has got. */
enum class HealthPermissionStatus {
    CHECKING,
    NEEDS_PERMISSION,
    REQUESTING,
    GRANTED,
    DENIED
}

/** The state of the optional file import on the connect sources step. */
sealed interface ImportState {
    data object Idle : ImportState

    data class Uploading(val filename: String) : ImportState

    data class Started(val filename: String) : ImportState
}

data class ProviderItem(
    val provider: SourceId,
    val label: String,
    val connected: Boolean,
    val status: ConnectionStatus,
    val attribution: String?
)

data class ConnectSourcesUiState(
    val healthAvailability: HealthConnectAvailability? = null,
    val healthPermission: HealthPermissionStatus = HealthPermissionStatus.CHECKING,
    val providers: List<ProviderItem> = emptyList(),
    val connectionsLoading: Boolean = true,
    val connectionsError: String? = null,
    val startingProvider: SourceId? = null,
    val providerError: String? = null,
    val authorizationUrl: String? = null,
    val importState: ImportState = ImportState.Idle,
    val importError: String? = null
)

private val CloudSources: List<SourceId> = listOf(
    SourceId.OURA,
    SourceId.WHOOP,
    SourceId.POLAR,
    SourceId.WITHINGS,
    SourceId.GOOGLE_HEALTH,
    SourceId.GARMIN,
    SourceId.STRAVA
)

internal const val MAX_IMPORT_BYTES: Int = 25 * 1024 * 1024

internal fun providerLabel(source: SourceId): String = when (source) {
    SourceId.APPLE_HEALTH -> "Apple Health"
    SourceId.HEALTH_CONNECT -> "Health Connect"
    SourceId.STRAVA -> "Strava"
    SourceId.GARMIN -> "Garmin"
    SourceId.OURA -> "Oura"
    SourceId.WHOOP -> "WHOOP"
    SourceId.POLAR -> "Polar"
    SourceId.WITHINGS -> "Withings"
    SourceId.GOOGLE_HEALTH -> "Google Health"
    SourceId.FILE_IMPORT -> "File import"
    SourceId.MANUAL -> "Manual"
}

/** Connect sources: Health Connect permission, available cloud providers, and file import. */
class ConnectSourcesViewModel(
    private val gateway: OnboardingGateway,
    private val healthReader: HealthConnectPermissionReader,
    private val onNext: () -> Unit,
    private val encodingDispatcher: CoroutineDispatcher = Dispatchers.Default
) : ViewModel() {
    private val mutableState = MutableStateFlow(ConnectSourcesUiState())

    val state: StateFlow<ConnectSourcesUiState> = mutableState.asStateFlow()

    init {
        loadHealth()
        loadConnections()
    }

    fun retryHealth() {
        loadHealth()
    }

    fun requestHealthPermission() {
        val current = mutableState.value
        if (current.healthAvailability != HealthConnectAvailability.Available) return
        if (current.healthPermission == HealthPermissionStatus.REQUESTING) return
        mutableState.value = current.copy(healthPermission = HealthPermissionStatus.REQUESTING)
        viewModelScope.launch {
            val outcome = healthReader.requestPermissions()
            mutableState.value = mutableState.value.copy(
                healthPermission = when (outcome) {
                    HealthPermissionOutcome.Granted -> HealthPermissionStatus.GRANTED
                    HealthPermissionOutcome.Denied -> HealthPermissionStatus.DENIED
                    HealthPermissionOutcome.Unavailable -> HealthPermissionStatus.DENIED
                },
                healthAvailability = if (outcome == HealthPermissionOutcome.Unavailable) {
                    HealthConnectAvailability.Unavailable
                } else {
                    mutableState.value.healthAvailability
                }
            )
        }
    }

    fun retryConnections() {
        loadConnections()
    }

    fun connectProvider(provider: SourceId) {
        val current = mutableState.value
        if (current.startingProvider != null) return
        mutableState.value = current.copy(startingProvider = provider, providerError = null)
        viewModelScope.launch {
            when (val result = gateway.startConnection(provider)) {
                is ApiResult.Success -> mutableState.value = mutableState.value.copy(
                    startingProvider = null,
                    authorizationUrl = result.data.authorizationUrl
                )

                else -> mutableState.value = mutableState.value.copy(
                    startingProvider = null,
                    providerError = onboardingFailureMessage(result)
                )
            }
        }
    }

    fun onAuthorizationOpened() {
        mutableState.value = mutableState.value.copy(authorizationUrl = null)
    }

    fun onAuthorizationOpenFailed() {
        mutableState.value = mutableState.value.copy(
            authorizationUrl = null,
            providerError = "Couldn't open the browser. Try again."
        )
    }

    fun importFile(filename: String, content: ByteArray) {
        if (mutableState.value.importState is ImportState.Uploading) return
        val format = formatFor(filename)
        val validation = when {
            format == null -> "Choose a FIT, GPX or TCX file."
            content.isEmpty() -> "That file is empty."
            content.size > MAX_IMPORT_BYTES -> "Files must be 25 MB or smaller."
            else -> null
        }
        if (validation != null || format == null) {
            mutableState.value = mutableState.value.copy(
                importError = validation ?: "Choose a FIT, GPX or TCX file."
            )
            return
        }
        mutableState.value = mutableState.value.copy(
            importState = ImportState.Uploading(filename),
            importError = null
        )
        viewModelScope.launch {
            val encoded = withContext(encodingDispatcher) {
                Base64.getEncoder().encodeToString(content)
            }
            when (val result = gateway.importFile(filename, format, encoded)) {
                is ApiResult.Success -> mutableState.value = mutableState.value.copy(
                    importState = ImportState.Started(filename)
                )

                else -> mutableState.value = mutableState.value.copy(
                    importState = ImportState.Idle,
                    importError = onboardingFailureMessage(result)
                )
            }
        }
    }

    fun clearImportError() {
        mutableState.value = mutableState.value.copy(importError = null)
    }

    fun continueToNext() {
        onNext()
    }

    private fun loadHealth() {
        mutableState.value = mutableState.value.copy(
            healthAvailability = null,
            healthPermission = HealthPermissionStatus.CHECKING
        )
        viewModelScope.launch {
            val availability = healthReader.availability()
            val permission = if (availability == HealthConnectAvailability.Available) {
                if (healthReader.hasGranted()) {
                    HealthPermissionStatus.GRANTED
                } else {
                    HealthPermissionStatus.NEEDS_PERMISSION
                }
            } else {
                HealthPermissionStatus.NEEDS_PERMISSION
            }
            mutableState.value = mutableState.value.copy(
                healthAvailability = availability,
                healthPermission = permission
            )
        }
    }

    private fun loadConnections() {
        mutableState.value = mutableState.value.copy(
            connectionsLoading = true,
            connectionsError = null
        )
        viewModelScope.launch {
            when (val result = gateway.connections()) {
                is ApiResult.Success -> mutableState.value = mutableState.value.copy(
                    connectionsLoading = false,
                    providers = result.data
                        .filter { it.available && it.provider in CloudSources }
                        // Onboarding only offers what its Connect button can finish.
                        .filter { it.connectMethod == ConnectMethod.OAUTH || it.status == ConnectionStatus.CONNECTED }
                        .map { it.toItem() }
                )

                else -> mutableState.value = mutableState.value.copy(
                    connectionsLoading = false,
                    connectionsError = onboardingFailureMessage(result)
                )
            }
        }
    }

    private fun Connection.toItem(): ProviderItem = ProviderItem(
        provider = provider,
        label = providerLabel(provider),
        connected = status == ConnectionStatus.CONNECTED,
        status = status,
        attribution = attribution
    )

    private fun formatFor(filename: String): ImportFormat? {
        val lower = filename.lowercase()
        return when {
            lower.endsWith(".fit") -> ImportFormat.FIT
            lower.endsWith(".gpx") -> ImportFormat.GPX
            lower.endsWith(".tcx") -> ImportFormat.TCX
            else -> null
        }
    }
}
