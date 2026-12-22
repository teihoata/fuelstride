package nz.fuelstride.app.feature.settings

import kotlinx.coroutines.flow.Flow
import nz.fuelstride.core.health.HealthConnectAvailability
import nz.fuelstride.core.health.HealthConnectPermissions
import nz.fuelstride.core.health.HealthConnectReader
import nz.fuelstride.core.model.AccessTokenCreateBody
import nz.fuelstride.core.model.AccessTokenCreateResponse
import nz.fuelstride.core.model.AccessTokenListResponse
import nz.fuelstride.core.model.AccessTokenParams
import nz.fuelstride.core.model.AccessTokenScope
import nz.fuelstride.core.model.AccountExportResponse
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.core.model.AiSettingsResponse
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.ConnectionStartResponse
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.CreateAccessTokenRequest
import nz.fuelstride.core.model.DeleteAccessTokenRequest
import nz.fuelstride.core.model.ImportFileBody
import nz.fuelstride.core.model.ImportFileRequest
import nz.fuelstride.core.model.ImportFormat
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.ListAccessTokensRequest
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.PaginationQuery
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.UpdateAiSettingsBody
import nz.fuelstride.core.model.UpdateAiSettingsRequest
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.model.UpdateConsentRequest
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.model.UpdateMeRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.AccountRepository
import nz.fuelstride.core.repository.ConnectionsRepository
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.core.session.SessionManager
import nz.fuelstride.core.sync.HealthSyncEngine
import nz.fuelstride.core.sync.HealthSyncResult

data class HealthStoreStatus(val availability: HealthConnectAvailability, val granted: Boolean)

/** The personal AI key operations shared by the Settings screen and the onboarding step. */
interface AiKeyGateway {
    suspend fun aiSettings(): ApiResult<AiSettingsResponse>

    suspend fun updateAiKey(provider: AiProvider, apiKey: String): ApiResult<AiSettingsResponse>

    suspend fun removeAiKey(): ApiResult<Unit>
}

/** The data and device operations the Settings screens need, behind an interface for tests. */
@Suppress("TooManyFunctions")
interface SettingsGateway : AiKeyGateway {
    fun me(): Flow<Loadable<MeResponse>>

    fun consent(): Flow<Loadable<Consent>>

    fun connections(): Flow<Loadable<ConnectionListResponse>>

    suspend fun healthStatus(): HealthStoreStatus

    suspend fun syncHealth(): HealthSyncResult

    suspend fun connect(provider: SourceId): ApiResult<ConnectionStartResponse>

    suspend fun disconnect(provider: SourceId): ApiResult<Unit>

    suspend fun importFile(
        filename: String,
        format: ImportFormat,
        contentBase64: String
    ): ApiResult<JobAcceptedResponse>

    suspend fun updateProfile(body: UpdateMeBody): ApiResult<MeResponse>

    suspend fun updateConsent(body: UpdateConsentBody): ApiResult<Consent>

    suspend fun exportAccount(): ApiResult<AccountExportResponse>

    suspend fun deleteAccount(): ApiResult<Unit>

    suspend fun signOut()

    suspend fun accessTokens(): ApiResult<AccessTokenListResponse>

    suspend fun createAccessToken(name: String, scopes: List<AccessTokenScope>): ApiResult<AccessTokenCreateResponse>

    suspend fun revokeAccessToken(id: String): ApiResult<Unit>

    val mcpEndpoint: String
}

@Suppress("TooManyFunctions")
internal class CoreSettingsGateway(
    private val api: ApiClient,
    private val account: AccountRepository,
    private val connections: ConnectionsRepository,
    private val healthReader: HealthConnectReader,
    private val healthSync: HealthSyncEngine,
    private val session: SessionManager,
    apiBaseUrl: String
) : SettingsGateway {
    override val mcpEndpoint: String = apiBaseUrl.trimEnd('/') + "/mcp"

    override fun me(): Flow<Loadable<MeResponse>> = account.me()

    override fun consent(): Flow<Loadable<Consent>> = account.consent()

    override fun connections(): Flow<Loadable<ConnectionListResponse>> = connections.connections()

    override suspend fun healthStatus(): HealthStoreStatus {
        val availability = healthReader.availability()
        val granted = availability == HealthConnectAvailability.AVAILABLE &&
            HealthConnectPermissions.permissions.all { permission ->
                permission in healthReader.grantedPermissions()
            }
        return HealthStoreStatus(availability = availability, granted = granted)
    }

    override suspend fun syncHealth(): HealthSyncResult = healthSync.syncNow()

    override suspend fun connect(provider: SourceId): ApiResult<ConnectionStartResponse> = connections.start(provider)

    override suspend fun disconnect(provider: SourceId): ApiResult<Unit> = connections.disconnect(provider)

    override suspend fun importFile(
        filename: String,
        format: ImportFormat,
        contentBase64: String
    ): ApiResult<JobAcceptedResponse> =
        api.importFile(ImportFileRequest(ImportFileBody(filename, format, contentBase64)))

    override suspend fun updateProfile(body: UpdateMeBody): ApiResult<MeResponse> =
        account.updateProfile(UpdateMeRequest(body))

    override suspend fun updateConsent(body: UpdateConsentBody): ApiResult<Consent> =
        account.updateConsent(UpdateConsentRequest(body))

    override suspend fun exportAccount(): ApiResult<AccountExportResponse> = api.exportAccount()

    override suspend fun deleteAccount(): ApiResult<Unit> = when (val result = api.deleteAccount()) {
        is ApiResult.Success -> {
            session.signOut()
            ApiResult.Success(Unit)
        }

        is ApiResult.Error -> result

        is ApiResult.Offline -> ApiResult.Offline
    }

    override suspend fun signOut() {
        session.signOut()
    }

    override suspend fun accessTokens(): ApiResult<AccessTokenListResponse> =
        api.listAccessTokens(ListAccessTokensRequest(PaginationQuery()))

    override suspend fun createAccessToken(
        name: String,
        scopes: List<AccessTokenScope>
    ): ApiResult<AccessTokenCreateResponse> =
        api.createAccessToken(CreateAccessTokenRequest(AccessTokenCreateBody(name = name, scopes = scopes)))

    override suspend fun revokeAccessToken(id: String): ApiResult<Unit> =
        api.deleteAccessToken(DeleteAccessTokenRequest(AccessTokenParams(id)))

    override suspend fun aiSettings(): ApiResult<AiSettingsResponse> = api.getAiSettings()

    override suspend fun updateAiKey(provider: AiProvider, apiKey: String): ApiResult<AiSettingsResponse> =
        api.updateAiSettings(UpdateAiSettingsRequest(UpdateAiSettingsBody(provider = provider, apiKey = apiKey)))

    override suspend fun removeAiKey(): ApiResult<Unit> = api.deleteAiSettings()
}

internal fun accessTokenScopesOrdered(scopes: Set<AccessTokenScope>): List<AccessTokenScope> =
    AccessTokenScope.entries.filter { it in scopes }
