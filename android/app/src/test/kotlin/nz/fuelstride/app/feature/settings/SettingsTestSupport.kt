@file:Suppress("LongParameterList", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.settings

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import nz.fuelstride.core.health.HealthConnectAvailability
import nz.fuelstride.core.model.AccessToken
import nz.fuelstride.core.model.AccessTokenCreateResponse
import nz.fuelstride.core.model.AccessTokenListResponse
import nz.fuelstride.core.model.AccessTokenScope
import nz.fuelstride.core.model.AccountExportResponse
import nz.fuelstride.core.model.AiKeySource
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.core.model.AiSettingsResponse
import nz.fuelstride.core.model.Allergen
import nz.fuelstride.core.model.ConnectMethod
import nz.fuelstride.core.model.Connection
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.ConnectionStartResponse
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.CookingSkill
import nz.fuelstride.core.model.DietaryPattern
import nz.fuelstride.core.model.DietaryPrefs
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.ImportFormat
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.Profile
import nz.fuelstride.core.model.Sex
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.model.User
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.core.sync.HealthSyncResult
import nz.fuelstride.core.sync.HealthSyncStatus
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.GeneratedTokens
import nz.fuelstride.design.ThemeSettings
import org.junit.rules.TestWatcher
import org.junit.runner.Description

@OptIn(ExperimentalCoroutinesApi::class)
class SettingsMainDispatcherRule(val dispatcher: TestDispatcher = StandardTestDispatcher()) : TestWatcher() {
    override fun starting(description: Description) {
        Dispatchers.setMain(dispatcher)
    }

    override fun finished(description: Description) {
        Dispatchers.resetMain()
    }
}

internal fun sampleSettingsUser(): User = User(
    id = "user-1",
    email = "alex.tane@example.test",
    createdAt = "2026-12-01T08:00:00Z"
)

internal fun sampleSettingsProfile(energyUnit: EnergyUnit = EnergyUnit.KJ): Profile = Profile(
    userId = "user-1",
    displayName = "Alex Tane",
    birthYear = 1990,
    sex = Sex.UNSPECIFIED,
    heightCm = 175.0,
    weightKg = 72.5,
    timeZone = "Pacific/Auckland",
    locale = "en-NZ",
    energyUnit = energyUnit,
    dietary = DietaryPrefs(
        pattern = DietaryPattern.OMNIVORE,
        allergens = listOf(Allergen.PEANUTS),
        dislikes = listOf("coriander"),
        cookingSkill = CookingSkill.CONFIDENT,
        maxWeeknightMinutes = 30
    ),
    householdSize = 2,
    weeklyGroceryBudgetCents = 18000
)

internal fun sampleAiSettings(
    provider: AiProvider? = null,
    keySet: Boolean = false,
    keyHint: String? = null,
    source: AiKeySource = AiKeySource.NONE,
    updatedAt: String? = null
): AiSettingsResponse = AiSettingsResponse(
    provider = provider,
    keySet = keySet,
    keyHint = keyHint,
    source = source,
    updatedAt = updatedAt
)

internal fun samplePersonalAiSettings(
    provider: AiProvider = AiProvider.GEMINI,
    keyHint: String = "1a2b"
): AiSettingsResponse = sampleAiSettings(
    provider = provider,
    keySet = true,
    keyHint = keyHint,
    source = AiKeySource.PERSONAL,
    updatedAt = "2026-12-21T00:00:00Z"
)

internal fun sampleMe(energyUnit: EnergyUnit = EnergyUnit.KJ): MeResponse = MeResponse(
    user = sampleSettingsUser(),
    profile = sampleSettingsProfile(energyUnit)
)

internal fun sampleConsent(
    aiProcessing: Boolean = true,
    aiSources: List<SourceId> = listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT)
): Consent = Consent(
    userId = "user-1",
    aiProcessing = aiProcessing,
    aiSources = aiSources,
    grantedAt = "2026-12-01T08:05:00Z"
)

internal fun sampleConnection(
    provider: SourceId,
    status: ConnectionStatus = ConnectionStatus.CONNECTED,
    available: Boolean = true,
    attribution: String? = null,
    connectMethod: ConnectMethod = ConnectMethod.OAUTH,
    lastSyncedAt: String? = "2026-12-21T05:00:00Z"
): Connection = Connection(
    provider = provider,
    status = status,
    available = available,
    connectMethod = connectMethod,
    attribution = attribution,
    policyNote = null,
    connectedAt = if (status == ConnectionStatus.CONNECTED) "2026-12-01T09:00:00Z" else null,
    lastSyncedAt = if (status == ConnectionStatus.CONNECTED) lastSyncedAt else null
)

internal fun sampleToken(
    id: String = "01936c8e-1c2a-7000-8000-000000000024",
    name: String = "Training agent",
    scopes: List<AccessTokenScope> = listOf(AccessTokenScope.READ_TRAINING, AccessTokenScope.READ_RECOVERY),
    createdAt: String = "2026-12-10T04:00:00Z",
    lastUsedAt: String? = "2026-12-20T21:00:00Z"
): AccessToken = AccessToken(
    id = id,
    name = name,
    scopes = scopes,
    createdAt = createdAt,
    lastUsedAt = lastUsedAt
)

internal fun sampleExport(): AccountExportResponse = AccountExportResponse(
    exportedAt = "2026-12-21T06:00:00Z",
    user = sampleSettingsUser(),
    profile = sampleSettingsProfile(),
    consent = sampleConsent(),
    goals = emptyList(),
    workouts = emptyList(),
    samples = emptyList(),
    sleepSessions = emptyList(),
    dailySummaries = emptyList(),
    trainingPlans = emptyList(),
    mealPlans = emptyList(),
    recipes = emptyList(),
    groceryLists = emptyList(),
    pantryItems = emptyList(),
    priceObservations = emptyList(),
    proposals = emptyList()
)

internal class FakeAppearanceStore(initial: ThemeSettings = ThemeSettings()) : AppearanceStore {
    private val mutableTheme = MutableStateFlow(initial)
    override val themeSettings: StateFlow<ThemeSettings> = mutableTheme
    private var lastSync: Long? = null

    override fun setSeed(seed: GeneratedTokens.Seed) {
        mutableTheme.value = mutableTheme.value.copy(seed = seed)
    }

    override fun setAppearance(appearance: Appearance) {
        mutableTheme.value = mutableTheme.value.copy(appearance = appearance)
    }

    override fun setDynamicColor(enabled: Boolean) {
        mutableTheme.value = mutableTheme.value.copy(dynamicColor = enabled)
    }

    override fun lastHealthSyncAt(): Long? = lastSync

    override fun setLastHealthSyncAt(millis: Long) {
        lastSync = millis
    }
}

@Suppress("TooManyFunctions")
internal class FakeSettingsGateway : SettingsGateway {
    val meFlow = MutableStateFlow<Loadable<MeResponse>>(Loadable.Content(sampleMe(), isStale = false))
    val consentFlow = MutableStateFlow<Loadable<Consent>>(Loadable.Content(sampleConsent(), isStale = false))
    val connectionsFlow = MutableStateFlow<Loadable<ConnectionListResponse>>(
        Loadable.Content(ConnectionListResponse(emptyList(), null), isStale = false)
    )

    var healthStatusHandler: suspend () -> HealthStoreStatus = {
        HealthStoreStatus(HealthConnectAvailability.AVAILABLE, granted = true)
    }
    var syncHealthHandler: suspend () -> HealthSyncResult = {
        HealthSyncResult(status = HealthSyncStatus.COMPLETED)
    }
    var connectHandler: suspend (SourceId) -> ApiResult<ConnectionStartResponse> = { provider ->
        ApiResult.Success(ConnectionStartResponse("https://provider.example/authorize/$provider", "state-1"))
    }
    var disconnectHandler: suspend (SourceId) -> ApiResult<Unit> = { ApiResult.Success(Unit) }
    var importFileHandler: suspend (String, ImportFormat, String) -> ApiResult<JobAcceptedResponse> =
        { _, _, _ -> ApiResult.Success(JobAcceptedResponse("job-import-1")) }
    var updateProfileHandler: suspend (UpdateMeBody) -> ApiResult<MeResponse> = { body ->
        ApiResult.Success(
            sampleMe(energyUnit = body.energyUnit ?: EnergyUnit.KJ).let { me ->
                me.copy(
                    profile = me.profile.copy(
                        displayName = body.displayName ?: me.profile.displayName,
                        birthYear = body.birthYear ?: me.profile.birthYear,
                        sex = body.sex ?: me.profile.sex,
                        heightCm = body.heightCm ?: me.profile.heightCm,
                        weightKg = body.weightKg ?: me.profile.weightKg
                    )
                )
            }
        )
    }
    var updateConsentHandler: suspend (UpdateConsentBody) -> ApiResult<Consent> = { body ->
        ApiResult.Success(
            Consent(
                userId = "user-1",
                aiProcessing = body.aiProcessing,
                aiSources = body.aiSources,
                grantedAt = "2026-12-01T08:05:00Z"
            )
        )
    }
    var exportHandler: suspend () -> ApiResult<AccountExportResponse> = {
        ApiResult.Success(sampleExport())
    }
    var deleteAccountHandler: suspend () -> ApiResult<Unit> = { ApiResult.Success(Unit) }
    var accessTokensHandler: suspend () -> ApiResult<AccessTokenListResponse> = {
        ApiResult.Success(AccessTokenListResponse(emptyList(), null))
    }
    var createAccessTokenHandler: suspend (String, List<AccessTokenScope>) -> ApiResult<AccessTokenCreateResponse> =
        { name, scopes ->
            ApiResult.Success(
                AccessTokenCreateResponse(
                    token = sampleToken(name = name, scopes = scopes, lastUsedAt = null),
                    secret = "fsk_secret_once"
                )
            )
        }
    var revokeAccessTokenHandler: suspend (String) -> ApiResult<Unit> = { ApiResult.Success(Unit) }
    var aiSettingsHandler: suspend () -> ApiResult<AiSettingsResponse> = {
        ApiResult.Success(sampleAiSettings())
    }
    var updateAiKeyHandler: suspend (AiProvider, String) -> ApiResult<AiSettingsResponse> = { provider, apiKey ->
        ApiResult.Success(samplePersonalAiSettings(provider = provider, keyHint = apiKey.takeLast(4)))
    }
    var removeAiKeyHandler: suspend () -> ApiResult<Unit> = { ApiResult.Success(Unit) }

    override val mcpEndpoint: String = "https://api.fuelstride.test/mcp"

    var meCalls: Int = 0
        private set
    var consentCalls: Int = 0
        private set
    var connectionsCalls: Int = 0
        private set

    val connectCalls: MutableList<SourceId> = mutableListOf()
    val disconnectCalls: MutableList<SourceId> = mutableListOf()
    val importFileCalls: MutableList<Triple<String, ImportFormat, String>> = mutableListOf()
    val updateProfileCalls: MutableList<UpdateMeBody> = mutableListOf()
    val updateConsentCalls: MutableList<UpdateConsentBody> = mutableListOf()
    val createTokenCalls: MutableList<Pair<String, List<AccessTokenScope>>> = mutableListOf()
    val revokeCalls: MutableList<String> = mutableListOf()
    val updateAiKeyCalls: MutableList<Pair<AiProvider, String>> = mutableListOf()
    var aiSettingsCalls: Int = 0
        private set
    var removeAiKeyCalls: Int = 0
        private set
    var deleteAccountCalls: Int = 0
        private set
    var exportCalls: Int = 0
        private set
    var signOutCalls: Int = 0
        private set

    override fun me(): Flow<Loadable<MeResponse>> {
        meCalls += 1
        return meFlow
    }

    override fun consent(): Flow<Loadable<Consent>> {
        consentCalls += 1
        return consentFlow
    }

    override fun connections(): Flow<Loadable<ConnectionListResponse>> {
        connectionsCalls += 1
        return connectionsFlow
    }

    override suspend fun healthStatus(): HealthStoreStatus = healthStatusHandler()

    override suspend fun syncHealth(): HealthSyncResult = syncHealthHandler()

    override suspend fun connect(provider: SourceId): ApiResult<ConnectionStartResponse> {
        connectCalls += provider
        return connectHandler(provider)
    }

    override suspend fun disconnect(provider: SourceId): ApiResult<Unit> {
        disconnectCalls += provider
        return disconnectHandler(provider)
    }

    override suspend fun importFile(
        filename: String,
        format: ImportFormat,
        contentBase64: String
    ): ApiResult<JobAcceptedResponse> {
        importFileCalls += Triple(filename, format, contentBase64)
        return importFileHandler(filename, format, contentBase64)
    }

    override suspend fun updateProfile(body: UpdateMeBody): ApiResult<MeResponse> {
        updateProfileCalls += body
        val result = updateProfileHandler(body)
        if (result is ApiResult.Success) meFlow.value = Loadable.Content(result.data, isStale = false)
        return result
    }

    override suspend fun updateConsent(body: UpdateConsentBody): ApiResult<Consent> {
        updateConsentCalls += body
        return updateConsentHandler(body)
    }

    override suspend fun exportAccount(): ApiResult<AccountExportResponse> {
        exportCalls += 1
        return exportHandler()
    }

    override suspend fun deleteAccount(): ApiResult<Unit> {
        deleteAccountCalls += 1
        return deleteAccountHandler()
    }

    override suspend fun signOut() {
        signOutCalls += 1
    }

    override suspend fun accessTokens(): ApiResult<AccessTokenListResponse> = accessTokensHandler()

    override suspend fun createAccessToken(
        name: String,
        scopes: List<AccessTokenScope>
    ): ApiResult<AccessTokenCreateResponse> {
        createTokenCalls += name to scopes
        return createAccessTokenHandler(name, scopes)
    }

    override suspend fun revokeAccessToken(id: String): ApiResult<Unit> {
        revokeCalls += id
        return revokeAccessTokenHandler(id)
    }

    override suspend fun aiSettings(): ApiResult<AiSettingsResponse> {
        aiSettingsCalls += 1
        return aiSettingsHandler()
    }

    override suspend fun updateAiKey(provider: AiProvider, apiKey: String): ApiResult<AiSettingsResponse> {
        updateAiKeyCalls += provider to apiKey
        return updateAiKeyHandler(provider, apiKey)
    }

    override suspend fun removeAiKey(): ApiResult<Unit> {
        removeAiKeyCalls += 1
        return removeAiKeyHandler()
    }
}
