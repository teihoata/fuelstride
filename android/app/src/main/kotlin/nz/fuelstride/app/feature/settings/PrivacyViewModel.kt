@file:Suppress("MagicNumber", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import nz.fuelstride.core.model.AccountExportResponse
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

private val ExportJson: Json = Json(from = FuelstrideJson) {
    prettyPrint = true
}

internal data class ConsentOptionUi(val source: SourceId, val label: String, val description: String)

internal data class ExportFileUi(val filename: String, val content: String)

internal data class PrivacyContent(
    val aiProcessing: Boolean,
    val selected: Set<SourceId>,
    val options: List<ConsentOptionUi>,
    val isStale: Boolean,
    val saving: Boolean = false,
    val optionsError: String? = null,
    val notice: String? = null,
    val noticeIsError: Boolean = false,
    val exporting: Boolean = false,
    val exportReady: ExportFileUi? = null,
    val showDeleteConfirm: Boolean = false,
    val deleting: Boolean = false
)

internal sealed interface PrivacyUiState {
    data object Loading : PrivacyUiState

    data class Content(val content: PrivacyContent) : PrivacyUiState

    data object Offline : PrivacyUiState

    data class Error(val message: String) : PrivacyUiState
}

@OptIn(ExperimentalCoroutinesApi::class)
@Suppress("TooManyFunctions")
internal class PrivacyViewModel(private val gateway: SettingsGateway, private val onAccountDeleted: () -> Unit = {}) :
    ViewModel() {
    private val reload = MutableStateFlow(0)
    private val mutableState = MutableStateFlow<PrivacyUiState>(PrivacyUiState.Loading)
    private var loadable: Loadable<Consent> = Loadable.Loading
    private var cloudOptions: List<ConsentOptionUi> = emptyList()
    private var optionsError: String? = null
    private var serverSelected: Set<SourceId> = emptySet()
    private var aiProcessing = false
    private var selected: Set<SourceId> = emptySet()
    private var hasEdited = false
    private var saving = false
    private var exporting = false
    private var exportReady: ExportFileUi? = null
    private var notice: String? = null
    private var noticeIsError = false
    private var showDeleteConfirm = false
    private var deleting = false

    val state: StateFlow<PrivacyUiState> = mutableState.asStateFlow()

    init {
        viewModelScope.launch {
            reload.flatMapLatest { gateway.consent() }.collect { value ->
                loadable = value
                if (value is Loadable.Content) {
                    serverSelected = value.data.aiSources.toSet()
                    if (!hasEdited) {
                        aiProcessing = value.data.aiProcessing
                        selected = serverSelected
                    }
                }
                render()
            }
        }
        loadOptions()
    }

    fun retry() {
        loadable = Loadable.Loading
        optionsError = null
        cloudOptions = emptyList()
        hasEdited = false
        notice = null
        render()
        reload.value += 1
        loadOptions()
    }

    fun retryOptions() {
        loadOptions()
    }

    fun toggleAiProcessing(enabled: Boolean) {
        if (saving || deleting) return
        aiProcessing = enabled
        hasEdited = true
        notice = null
        render()
    }

    fun toggleSource(source: SourceId, enabled: Boolean) {
        if (saving || deleting) return
        selected = if (enabled) selected + source else selected - source
        hasEdited = true
        notice = null
        render()
    }

    fun saveConsent() {
        if (saving || deleting) return
        val ordered = orderedSelectedSources()
        if (aiProcessing && ordered.isEmpty()) {
            notice = "Choose at least one source, or turn AI features off."
            noticeIsError = true
            render()
            return
        }
        saving = true
        notice = null
        render()
        val body = UpdateConsentBody(
            aiProcessing = aiProcessing,
            aiSources = if (aiProcessing) ordered else emptyList()
        )
        viewModelScope.launch {
            when (val result = gateway.updateConsent(body)) {
                is ApiResult.Success -> {
                    saving = false
                    aiProcessing = result.data.aiProcessing
                    if (result.data.aiSources.isNotEmpty()) selected = result.data.aiSources.toSet()
                    serverSelected = result.data.aiSources.toSet()
                    notice = "AI consent saved."
                    noticeIsError = false
                }

                is ApiResult.Offline -> {
                    saving = false
                    serverSelected = body.aiSources.toSet()
                    notice = "Saved offline. It will sync when you're back online."
                    noticeIsError = false
                }

                is ApiResult.Error -> {
                    saving = false
                    notice = settingsFailureMessage(result, "Couldn't save your AI consent. Try again.")
                    noticeIsError = true
                }
            }
            render()
        }
    }

    fun exportData() {
        if (exporting || deleting) return
        exporting = true
        notice = null
        render()
        viewModelScope.launch {
            when (val result = gateway.exportAccount()) {
                is ApiResult.Success -> {
                    exporting = false
                    exportReady = exportFile(result.data)
                    notice = null
                }

                else -> {
                    exporting = false
                    notice = settingsFailureMessage(result, "Couldn't export your data. Try again.")
                    noticeIsError = true
                }
            }
            render()
        }
    }

    fun onExportPromptOpened() {
        exportReady = null
        render()
    }

    fun onExportSaved(success: Boolean) {
        notice = if (success) {
            "Your data export was saved."
        } else {
            "Couldn't save the export file. Try again."
        }
        noticeIsError = !success
        render()
    }

    fun requestDelete() {
        if (deleting || saving) return
        if (loadable !is Loadable.Content) return
        showDeleteConfirm = true
        notice = null
        render()
    }

    fun dismissDelete() {
        if (deleting) return
        showDeleteConfirm = false
        render()
    }

    fun confirmDelete() {
        if (deleting) return
        showDeleteConfirm = false
        deleting = true
        notice = null
        render()
        viewModelScope.launch {
            when (val result = gateway.deleteAccount()) {
                is ApiResult.Success -> {
                    deleting = false
                    render()
                    onAccountDeleted()
                }

                else -> {
                    deleting = false
                    notice = settingsFailureMessage(result, "Couldn't delete your data. Try again.")
                    noticeIsError = true
                    render()
                }
            }
        }
    }

    private fun loadOptions() {
        viewModelScope.launch {
            val loadableConnections = gateway.connections().first { it !is Loadable.Loading }
            when (loadableConnections) {
                is Loadable.Content -> {
                    cloudOptions = loadableConnections.data.items
                        .filter { connection ->
                            connection.available &&
                                connection.status == ConnectionStatus.CONNECTED &&
                                connection.provider in ConsentCloudSources
                        }
                        .map { connection -> consentOption(connection.provider) }
                    optionsError = null
                }

                is Loadable.Error -> {
                    cloudOptions = emptyList()
                    optionsError = if (loadableConnections.kind == LoadErrorKind.OFFLINE) {
                        "You're offline. Only built-in sources are shown."
                    } else {
                        loadableConnections.message ?: "Couldn't load your connected providers."
                    }
                }

                Loadable.Empty, Loadable.Loading -> Unit
            }
            render()
        }
    }

    private fun orderedSelectedSources(): List<SourceId> =
        buildOptions(serverSelected).map { it.source }.filter { it in selected }

    private fun buildOptions(extraSelected: Set<SourceId>): List<ConsentOptionUi> {
        val sources = linkedSetOf<SourceId>().apply {
            add(SourceId.HEALTH_CONNECT)
            add(SourceId.FILE_IMPORT)
            cloudOptions.forEach { add(it.source) }
            extraSelected.forEach { add(it) }
        }
        val known = (listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT) + cloudOptions.map { it.source })
            .associateWith(::consentOption)
        return sources.map { source -> known[source] ?: consentOption(source) }
    }

    private fun consentOption(source: SourceId): ConsentOptionUi = ConsentOptionUi(
        source = source,
        label = settingsSourceLabel(source),
        description = when (source) {
            SourceId.HEALTH_CONNECT ->
                "Workouts, heart rate, sleep, steps, weight and energy from Health Connect."

            SourceId.FILE_IMPORT -> "Workouts from FIT, GPX and TCX files you import."

            else -> "Data you connect from ${settingsSourceLabel(source)}."
        }
    )

    private fun exportFile(data: AccountExportResponse): ExportFileUi {
        val date = data.exportedAt.take(10).ifBlank { "today" }
        val content = ExportJson.encodeToString(AccountExportResponse.serializer(), data)
        return ExportFileUi(filename = "fuelstride-export-$date.json", content = content)
    }

    private fun render() {
        val current = loadable
        mutableState.value = when (current) {
            Loadable.Loading -> PrivacyUiState.Loading

            Loadable.Empty -> PrivacyUiState.Content(buildContent(isStale = false))

            is Loadable.Error -> if (current.kind == LoadErrorKind.OFFLINE) {
                PrivacyUiState.Offline
            } else {
                PrivacyUiState.Error(current.message ?: "Could not load your privacy settings. Try again.")
            }

            is Loadable.Content -> PrivacyUiState.Content(buildContent(current.isStale))
        }
    }

    private fun buildContent(isStale: Boolean): PrivacyContent = PrivacyContent(
        aiProcessing = aiProcessing,
        selected = selected,
        options = buildOptions(serverSelected),
        isStale = isStale,
        saving = saving,
        optionsError = optionsError,
        notice = notice,
        noticeIsError = noticeIsError,
        exporting = exporting,
        exportReady = exportReady,
        showDeleteConfirm = showDeleteConfirm,
        deleting = deleting
    )
}
