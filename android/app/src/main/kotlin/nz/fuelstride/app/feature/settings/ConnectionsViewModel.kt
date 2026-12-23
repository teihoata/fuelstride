@file:Suppress("MagicNumber", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.util.Base64
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import nz.fuelstride.core.health.HealthConnectAvailability
import nz.fuelstride.core.model.ConnectMethod
import nz.fuelstride.core.model.Connection
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.core.sync.HealthSyncResult
import nz.fuelstride.core.sync.HealthSyncStatus

internal enum class HealthStoreState {
    CHECKING,
    GRANTED,
    NEEDS_PERMISSION,
    UPDATE_REQUIRED,
    UNAVAILABLE
}

internal data class ProviderItemUi(
    val provider: SourceId,
    val label: String,
    val available: Boolean,
    val status: ConnectionStatus,
    val connected: Boolean,
    val statusLabel: String,
    val lastSyncedLabel: String?,
    val attribution: String?,
    val policyNote: String,
    val takesKey: Boolean = false
)

internal sealed interface FileImportState {
    data object Idle : FileImportState

    data class Uploading(val filename: String) : FileImportState

    data class Started(val filename: String) : FileImportState

    data class Error(val message: String) : FileImportState
}

internal data class ConnectionsContent(
    val healthState: HealthStoreState,
    val lastHealthSyncLabel: String,
    val syncingHealth: Boolean,
    val providers: List<ProviderItemUi>,
    val startingProvider: SourceId?,
    val authorizationUrl: String?,
    val disconnectingProvider: SourceId?,
    val pendingDisconnect: SourceId?,
    val importState: FileImportState,
    val notice: String?,
    val noticeIsError: Boolean,
    val isStale: Boolean
)

internal sealed interface ConnectionsUiState {
    data object Loading : ConnectionsUiState

    data class Content(val content: ConnectionsContent) : ConnectionsUiState

    data object Offline : ConnectionsUiState

    data class Error(val message: String) : ConnectionsUiState
}

private data class ConnectionExtras(
    val healthState: HealthStoreState = HealthStoreState.CHECKING,
    val syncingHealth: Boolean = false,
    val startingProvider: SourceId? = null,
    val authorizationUrl: String? = null,
    val disconnectingProvider: SourceId? = null,
    val pendingDisconnect: SourceId? = null,
    val importState: FileImportState = FileImportState.Idle,
    val notice: String? = null,
    val noticeIsError: Boolean = false
)

@OptIn(ExperimentalCoroutinesApi::class)
@Suppress("TooManyFunctions")
internal class ConnectionsViewModel(
    private val gateway: SettingsGateway,
    private val appearanceStore: AppearanceStore,
    private val encodingDispatcher: CoroutineDispatcher = Dispatchers.Default,
    private val clock: () -> Long = System::currentTimeMillis
) : ViewModel() {
    private val reload = MutableStateFlow(0)
    private val mutableState = MutableStateFlow<ConnectionsUiState>(ConnectionsUiState.Loading)
    private var loadable: Loadable<ConnectionListResponse> = Loadable.Loading
    private var extras = ConnectionExtras()

    val state: StateFlow<ConnectionsUiState> = mutableState.asStateFlow()

    init {
        viewModelScope.launch {
            reload.flatMapLatest { gateway.connections() }.collect { value ->
                loadable = value
                render()
            }
        }
        loadHealth()
    }

    fun retry() {
        extras = ConnectionExtras()
        mutableState.value = ConnectionsUiState.Loading
        reload.value += 1
        loadHealth()
    }

    fun syncNow() {
        if (extras.syncingHealth) return
        extras = extras.copy(syncingHealth = true, notice = null)
        render()
        viewModelScope.launch {
            val result = gateway.syncHealth()
            applySyncResult(result)
            render()
        }
    }

    fun connect(provider: SourceId) {
        if (extras.startingProvider != null || extras.disconnectingProvider != null) return
        extras = extras.copy(startingProvider = provider, notice = null)
        render()
        viewModelScope.launch {
            when (val result = gateway.connect(provider)) {
                is ApiResult.Success -> {
                    extras = extras.copy(
                        startingProvider = null,
                        authorizationUrl = result.data.authorizationUrl
                    )
                }

                else -> {
                    extras = extras.copy(
                        startingProvider = null,
                        notice = settingsFailureMessage(
                            result,
                            "Couldn't connect ${settingsSourceLabel(provider)}. Try again."
                        ),
                        noticeIsError = true
                    )
                }
            }
            render()
        }
    }

    fun onAuthorizationOpened() {
        extras = extras.copy(authorizationUrl = null)
        render()
    }

    fun onAuthorizationOpenFailed() {
        extras = extras.copy(
            authorizationUrl = null,
            notice = "Couldn't open the browser. Try again.",
            noticeIsError = true
        )
        render()
    }

    fun requestDisconnect(provider: SourceId) {
        if (extras.disconnectingProvider != null || extras.startingProvider != null) return
        extras = extras.copy(pendingDisconnect = provider, notice = null)
        render()
    }

    fun dismissDisconnect() {
        if (extras.disconnectingProvider != null) return
        extras = extras.copy(pendingDisconnect = null)
        render()
    }

    fun confirmDisconnect() {
        val provider = extras.pendingDisconnect ?: return
        if (extras.disconnectingProvider != null) return
        extras = extras.copy(
            pendingDisconnect = null,
            disconnectingProvider = provider,
            notice = null
        )
        render()
        val label = settingsSourceLabel(provider)
        viewModelScope.launch {
            when (val result = gateway.disconnect(provider)) {
                is ApiResult.Success -> {
                    extras = extras.copy(
                        disconnectingProvider = null,
                        notice = "$label disconnected.",
                        noticeIsError = false
                    )
                    reload.value += 1
                }

                is ApiResult.Offline -> {
                    extras = extras.copy(
                        disconnectingProvider = null,
                        notice = "$label disconnected. This will finish syncing when you're back online.",
                        noticeIsError = false
                    )
                    reload.value += 1
                }

                is ApiResult.Error -> {
                    extras = extras.copy(
                        disconnectingProvider = null,
                        notice = settingsFailureMessage(result, "Couldn't disconnect $label. Try again."),
                        noticeIsError = true
                    )
                }
            }
            render()
        }
    }

    fun importFile(filename: String, content: ByteArray) {
        if (extras.importState is FileImportState.Uploading) return
        val validation = validateImport(filename, content)
        val format = validation.format
        if (validation.error != null || format == null) {
            extras =
                extras.copy(importState = FileImportState.Error(validation.error ?: "Choose a FIT, GPX or TCX file."))
            render()
            return
        }
        extras = extras.copy(importState = FileImportState.Uploading(filename))
        render()
        viewModelScope.launch {
            val encoded = withContext(encodingDispatcher) {
                Base64.getEncoder().encodeToString(content)
            }
            when (val result = gateway.importFile(filename, format, encoded)) {
                is ApiResult.Success -> {
                    extras = extras.copy(importState = FileImportState.Started(filename))
                }

                else -> {
                    extras = extras.copy(
                        importState = FileImportState.Error(
                            settingsFailureMessage(result, "Couldn't import that file. Try again.")
                        )
                    )
                }
            }
            render()
        }
    }

    fun onFileReadFailed() {
        if (extras.importState is FileImportState.Uploading) return
        extras = extras.copy(
            importState = FileImportState.Error("Couldn't read that file. Choose it again.")
        )
        render()
    }

    fun handleCallbackUri(uri: String) {
        val callback = parseConnectionCallback(uri) ?: return
        val provider = callback.provider
        if (provider == null) {
            extras = extras.copy(
                notice = "Couldn't recognise that connection provider. Try again.",
                noticeIsError = true,
                startingProvider = null,
                authorizationUrl = null
            )
            render()
            return
        }
        val label = settingsSourceLabel(provider)
        extras = if (callback.success) {
            extras.copy(
                notice = "$label connected.",
                noticeIsError = false,
                startingProvider = null,
                authorizationUrl = null
            )
        } else {
            extras.copy(
                notice = "Couldn't connect $label. Try again.",
                noticeIsError = true,
                startingProvider = null,
                authorizationUrl = null
            )
        }
        render()
        if (callback.success) {
            reload.value += 1
        }
    }

    private fun applySyncResult(result: HealthSyncResult) {
        extras = when (result.status) {
            HealthSyncStatus.COMPLETED -> {
                appearanceStore.setLastHealthSyncAt(clock())
                extras.copy(syncingHealth = false, notice = "Health Connect synced.", noticeIsError = false)
            }

            HealthSyncStatus.RETRY -> {
                appearanceStore.setLastHealthSyncAt(clock())
                extras.copy(
                    syncingHealth = false,
                    notice = "Some data is still waiting to sync. We'll try again when you're online.",
                    noticeIsError = false
                )
            }

            HealthSyncStatus.FAILED -> extras.copy(
                syncingHealth = false,
                notice = result.error?.message?.ifBlank { null } ?: "Couldn't sync Health Connect. Try again.",
                noticeIsError = true
            )

            HealthSyncStatus.UNAVAILABLE -> extras.copy(
                syncingHealth = false,
                healthState = healthStateFor(result.availability),
                notice = "Health Connect isn't available on this device.",
                noticeIsError = true
            )

            HealthSyncStatus.PERMISSION_REQUIRED -> extras.copy(
                syncingHealth = false,
                healthState = HealthStoreState.NEEDS_PERMISSION,
                notice = "Allow Health Connect first.",
                noticeIsError = true
            )

            HealthSyncStatus.NOT_SIGNED_IN -> extras.copy(
                syncingHealth = false,
                notice = "Sign in to sync Health Connect.",
                noticeIsError = true
            )
        }
    }

    private fun loadHealth() {
        extras = extras.copy(healthState = HealthStoreState.CHECKING)
        render()
        viewModelScope.launch {
            val status = gateway.healthStatus()
            extras = extras.copy(
                healthState = when (status.availability) {
                    HealthConnectAvailability.AVAILABLE -> if (status.granted) {
                        HealthStoreState.GRANTED
                    } else {
                        HealthStoreState.NEEDS_PERMISSION
                    }

                    HealthConnectAvailability.UPDATE_REQUIRED -> HealthStoreState.UPDATE_REQUIRED

                    HealthConnectAvailability.UNAVAILABLE -> HealthStoreState.UNAVAILABLE
                }
            )
            render()
        }
    }

    private fun healthStateFor(availability: HealthConnectAvailability): HealthStoreState = when (availability) {
        HealthConnectAvailability.AVAILABLE -> HealthStoreState.NEEDS_PERMISSION
        HealthConnectAvailability.UPDATE_REQUIRED -> HealthStoreState.UPDATE_REQUIRED
        HealthConnectAvailability.UNAVAILABLE -> HealthStoreState.UNAVAILABLE
    }

    private fun render() {
        val current = loadable
        mutableState.value = when (current) {
            Loadable.Loading -> ConnectionsUiState.Loading

            Loadable.Empty -> ConnectionsUiState.Content(buildContent(emptyList(), isStale = false))

            is Loadable.Error -> if (current.kind == LoadErrorKind.OFFLINE) {
                ConnectionsUiState.Offline
            } else {
                ConnectionsUiState.Error(current.message ?: "Could not load connections. Try again.")
            }

            is Loadable.Content -> ConnectionsUiState.Content(buildContent(current.data.items, current.isStale))
        }
    }

    private fun buildContent(items: List<Connection>, isStale: Boolean): ConnectionsContent = ConnectionsContent(
        healthState = extras.healthState,
        lastHealthSyncLabel = formatLastSync(appearanceStore.lastHealthSyncAt()),
        syncingHealth = extras.syncingHealth,
        providers = CloudProviderOrder.mapNotNull { source -> items.firstOrNull { it.provider == source } }
            .map(::toProviderItem),
        startingProvider = extras.startingProvider,
        authorizationUrl = extras.authorizationUrl,
        disconnectingProvider = extras.disconnectingProvider,
        pendingDisconnect = extras.pendingDisconnect,
        importState = extras.importState,
        notice = extras.notice,
        noticeIsError = extras.noticeIsError,
        isStale = isStale
    )

    private fun toProviderItem(connection: Connection): ProviderItemUi = ProviderItemUi(
        provider = connection.provider,
        label = settingsSourceLabel(connection.provider),
        available = connection.available,
        status = connection.status,
        connected = connection.status == ConnectionStatus.CONNECTED,
        statusLabel = when {
            !connection.available -> "Not available on this server"
            connection.status == ConnectionStatus.CONNECTED -> "Connected"
            connection.status == ConnectionStatus.NEEDS_REAUTH -> "Needs reconnecting"
            connection.status == ConnectionStatus.DISCONNECTED -> "Not connected"
            else -> "Needs attention"
        },
        lastSyncedLabel = if (connection.status == ConnectionStatus.CONNECTED) {
            formatLastSync(connection.lastSyncedAt)
        } else {
            null
        },
        attribution = connection.attribution,
        policyNote = settingsSourcePolicyNote(connection.provider),
        takesKey = connection.connectMethod == ConnectMethod.API_KEY
    )
}
