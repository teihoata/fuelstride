@file:Suppress("ReturnCount", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.AccessToken
import nz.fuelstride.core.model.AccessTokenScope
import nz.fuelstride.core.network.ApiResult

internal data class TokenItemUi(
    val id: String,
    val name: String,
    val scopeLabels: List<String>,
    val createdLabel: String,
    val lastUsedLabel: String
)

internal data class TokenFormUi(
    val name: String = "",
    val selectedScopes: Set<AccessTokenScope> = emptySet(),
    val nameError: String? = null,
    val scopeError: String? = null
)

internal data class CreatedTokenUi(val name: String, val secret: String)

internal data class AgentsData(
    val mcpEndpoint: String,
    val tokens: List<TokenItemUi>,
    val isStale: Boolean = false,
    val formOpen: Boolean = false,
    val form: TokenFormUi = TokenFormUi(),
    val creating: Boolean = false,
    val created: CreatedTokenUi? = null,
    val revokingId: String? = null,
    val pendingRevoke: TokenItemUi? = null,
    val notice: String? = null,
    val noticeIsError: Boolean = false
)

internal sealed interface AgentsUiState {
    data object Loading : AgentsUiState

    data class Empty(val data: AgentsData) : AgentsUiState

    data class Content(val data: AgentsData) : AgentsUiState

    data object Offline : AgentsUiState

    data class Error(val message: String) : AgentsUiState
}

private data class AgentsExtras(
    val formOpen: Boolean = false,
    val form: TokenFormUi = TokenFormUi(),
    val creating: Boolean = false,
    val created: CreatedTokenUi? = null,
    val revokingId: String? = null,
    val pendingRevoke: TokenItemUi? = null,
    val notice: String? = null,
    val noticeIsError: Boolean = false
)

@Suppress("TooManyFunctions")
internal class AgentsViewModel(private val gateway: SettingsGateway) : ViewModel() {
    private val mutableState = MutableStateFlow<AgentsUiState>(AgentsUiState.Loading)
    private var loading = true
    private var tokens: List<AccessToken> = emptyList()
    private var offline = false
    private var errorMessage: String? = null
    private var extras = AgentsExtras()

    val state: StateFlow<AgentsUiState> = mutableState.asStateFlow()

    init {
        loadTokens()
    }

    fun retry() {
        extras = AgentsExtras()
        loadTokens()
    }

    fun openCreate() {
        if (extras.creating || extras.revokingId != null) return
        extras = extras.copy(formOpen = true, form = TokenFormUi(), notice = null)
        render()
    }

    fun dismissCreate() {
        if (extras.creating) return
        extras = extras.copy(formOpen = false)
        render()
    }

    fun updateFormName(value: String) {
        if (extras.creating) return
        extras = extras.copy(
            form = extras.form.copy(name = value, nameError = null),
            notice = null
        )
        render()
    }

    fun toggleScope(scope: AccessTokenScope, enabled: Boolean) {
        if (extras.creating) return
        val next = if (enabled) extras.form.selectedScopes + scope else extras.form.selectedScopes - scope
        extras = extras.copy(
            form = extras.form.copy(selectedScopes = next, scopeError = null),
            notice = null
        )
        render()
    }

    fun submitCreate() {
        if (extras.creating) return
        val name = extras.form.name.trim()
        val nameError = if (name.isEmpty()) "Enter a name for this token." else null
        val scopeError = if (extras.form.selectedScopes.isEmpty()) "Choose at least one scope." else null
        if (nameError != null || scopeError != null) {
            extras = extras.copy(form = extras.form.copy(nameError = nameError, scopeError = scopeError))
            render()
            return
        }
        extras = extras.copy(creating = true, notice = null)
        render()
        val scopes = accessTokenScopesOrdered(extras.form.selectedScopes)
        viewModelScope.launch {
            when (val result = gateway.createAccessToken(name, scopes)) {
                is ApiResult.Success -> {
                    tokens = tokens + result.data.token
                    extras = extras.copy(
                        creating = false,
                        formOpen = false,
                        form = TokenFormUi(),
                        created = CreatedTokenUi(result.data.token.name, result.data.secret)
                    )
                }

                else -> {
                    extras = extras.copy(
                        creating = false,
                        notice = settingsFailureMessage(result, "Couldn't create the token. Try again."),
                        noticeIsError = true
                    )
                }
            }
            render()
        }
    }

    fun dismissSecret() {
        extras = extras.copy(created = null)
        render()
    }

    fun requestRevoke(token: TokenItemUi) {
        if (extras.revokingId != null) return
        extras = extras.copy(pendingRevoke = token, notice = null)
        render()
    }

    fun dismissRevoke() {
        if (extras.revokingId != null) return
        extras = extras.copy(pendingRevoke = null)
        render()
    }

    fun confirmRevoke() {
        val token = extras.pendingRevoke ?: return
        if (extras.revokingId != null) return
        extras = extras.copy(pendingRevoke = null, revokingId = token.id)
        render()
        viewModelScope.launch {
            when (val result = gateway.revokeAccessToken(token.id)) {
                is ApiResult.Success -> {
                    tokens = tokens.filterNot { it.id == token.id }
                    extras = extras.copy(
                        revokingId = null,
                        notice = "Token revoked.",
                        noticeIsError = false
                    )
                }

                else -> {
                    extras = extras.copy(
                        revokingId = null,
                        notice = settingsFailureMessage(result, "Couldn't revoke that token. Try again."),
                        noticeIsError = true
                    )
                }
            }
            render()
        }
    }

    private fun loadTokens() {
        loading = true
        offline = false
        errorMessage = null
        render()
        viewModelScope.launch {
            when (val result = gateway.accessTokens()) {
                is ApiResult.Success -> {
                    loading = false
                    tokens = result.data.items
                }

                is ApiResult.Offline -> {
                    loading = false
                    offline = true
                }

                is ApiResult.Error -> {
                    loading = false
                    errorMessage = settingsFailureMessage(result, "Couldn't load your tokens. Try again.")
                }
            }
            render()
        }
    }

    private fun render() {
        if (loading) {
            mutableState.value = AgentsUiState.Loading
            return
        }
        if (offline) {
            mutableState.value = AgentsUiState.Offline
            return
        }
        val error = errorMessage
        if (error != null) {
            mutableState.value = AgentsUiState.Error(error)
            return
        }
        val data = AgentsData(
            mcpEndpoint = gateway.mcpEndpoint,
            tokens = tokens.map(::toTokenItem),
            formOpen = extras.formOpen,
            form = extras.form,
            creating = extras.creating,
            created = extras.created,
            revokingId = extras.revokingId,
            pendingRevoke = extras.pendingRevoke,
            notice = extras.notice,
            noticeIsError = extras.noticeIsError
        )
        mutableState.value = if (data.tokens.isEmpty()) AgentsUiState.Empty(data) else AgentsUiState.Content(data)
    }

    private fun toTokenItem(token: AccessToken): TokenItemUi = TokenItemUi(
        id = token.id,
        name = token.name,
        scopeLabels = token.scopes.map(::scopeLabel),
        createdLabel = "Created ${formatTokenDate(token.createdAt)}",
        lastUsedLabel = formatTokenLastUsed(token.lastUsedAt)
    )
}
