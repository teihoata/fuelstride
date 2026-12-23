@file:Suppress("LongParameterList", "MagicNumber")

package nz.fuelstride.app.feature.onboarding

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import nz.fuelstride.core.model.AiKeySource
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.core.model.AiSettingsResponse
import nz.fuelstride.core.model.ConnectMethod
import nz.fuelstride.core.model.Connection
import nz.fuelstride.core.model.ConnectionStartResponse
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalCreateBody
import nz.fuelstride.core.model.GoalStatus
import nz.fuelstride.core.model.ImportFormat
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.network.ApiResult

val TestError: ApiResult.Error = ApiResult.Error(ErrorCode.INTERNAL_ERROR, "Server problem")

class FakeProgressStore(var stored: OnboardingProgress = OnboardingProgress()) : OnboardingProgressStore {
    var saveCount: Int = 0
        private set

    override fun load(): OnboardingProgress = stored

    override fun save(progress: OnboardingProgress) {
        stored = progress
        saveCount += 1
    }

    override fun clear() {
        stored = OnboardingProgress()
    }
}

fun testRepository(
    stored: OnboardingProgress = OnboardingProgress()
): Pair<OnboardingProgressRepository, FakeProgressStore> {
    val store = FakeProgressStore(stored)
    return OnboardingProgressRepository(store) to store
}

class FakeOnboardingGateway : OnboardingGateway {
    var requestOtpHandler: suspend (String) -> ApiResult<Unit> = { ApiResult.Success(Unit) }
    var verifyOtpHandler: suspend (String, String) -> ApiResult<Unit> = { _, _ -> ApiResult.Success(Unit) }
    var updateProfileHandler: suspend (UpdateMeBody) -> ApiResult<Unit> = { ApiResult.Success(Unit) }
    var createGoalHandler: suspend (GoalCreateBody) -> ApiResult<Goal> = { body -> ApiResult.Success(goalFrom(body)) }
    var connectionsHandler: suspend () -> ApiResult<List<Connection>> = { ApiResult.Success(emptyList()) }
    var startConnectionHandler: suspend (SourceId) -> ApiResult<ConnectionStartResponse> = { provider ->
        ApiResult.Success(ConnectionStartResponse("https://provider.example/authorize/$provider", "state-1"))
    }

    var importFileHandler: suspend (String, ImportFormat, String) -> ApiResult<JobAcceptedResponse> =
        { _, _, _ -> ApiResult.Success(JobAcceptedResponse("job-import-1")) }
    var updateConsentHandler: suspend (UpdateConsentBody) -> ApiResult<Consent> = { body ->
        ApiResult.Success(
            Consent(
                userId = "user-1",
                aiProcessing = body.aiProcessing,
                aiSources = body.aiSources,
                grantedAt = "2026-12-21T08:00:00Z"
            )
        )
    }
    var generatePlanHandler: suspend (String) -> ApiResult<JobAcceptedResponse> = {
        ApiResult.Success(JobAcceptedResponse("job-plan-1"))
    }
    var aiSettingsHandler: suspend () -> ApiResult<AiSettingsResponse> = {
        ApiResult.Success(
            AiSettingsResponse(
                provider = null,
                keySet = false,
                keyHint = null,
                source = AiKeySource.NONE,
                updatedAt = null
            )
        )
    }
    var updateAiKeyHandler: suspend (AiProvider, String) -> ApiResult<AiSettingsResponse> = { provider, apiKey ->
        ApiResult.Success(
            AiSettingsResponse(
                provider = provider,
                keySet = true,
                keyHint = apiKey.takeLast(4),
                source = AiKeySource.PERSONAL,
                updatedAt = "2026-12-21T08:00:00Z"
            )
        )
    }
    var removeAiKeyHandler: suspend () -> ApiResult<Unit> = { ApiResult.Success(Unit) }

    val requestOtpCalls: MutableList<String> = mutableListOf()
    val verifyOtpCalls: MutableList<Pair<String, String>> = mutableListOf()
    val updateProfileCalls: MutableList<UpdateMeBody> = mutableListOf()
    val createGoalCalls: MutableList<GoalCreateBody> = mutableListOf()
    var connectionsCalls: Int = 0
        private set
    val startConnectionCalls: MutableList<SourceId> = mutableListOf()
    val importFileCalls: MutableList<Triple<String, ImportFormat, String>> = mutableListOf()
    val updateConsentCalls: MutableList<UpdateConsentBody> = mutableListOf()
    val generatePlanCalls: MutableList<String> = mutableListOf()
    val updateAiKeyCalls: MutableList<Pair<AiProvider, String>> = mutableListOf()
    var removeAiKeyCalls: Int = 0
        private set

    override suspend fun requestOtp(email: String): ApiResult<Unit> {
        requestOtpCalls += email
        return requestOtpHandler(email)
    }

    override suspend fun verifyOtp(email: String, code: String): ApiResult<Unit> {
        verifyOtpCalls += email to code
        return verifyOtpHandler(email, code)
    }

    var signInMethodsHandler: suspend () -> ApiResult<SignInMethods> = {
        ApiResult.Success(SignInMethods(google = false, emailCode = true))
    }
    var startGoogleHandler: suspend (String) -> ApiResult<GoogleAuthorization> = {
        ApiResult.Success(GoogleAuthorization("https://accounts.example.test/authorize", "state-1"))
    }
    var completeGoogleHandler: suspend (String, String) -> ApiResult<Unit> = { _, _ -> ApiResult.Success(Unit) }
    val startGoogleCalls: MutableList<String> = mutableListOf()
    val completeGoogleCalls: MutableList<Pair<String, String>> = mutableListOf()

    override suspend fun signInMethods(): ApiResult<SignInMethods> = signInMethodsHandler()

    override suspend fun startGoogleSignIn(codeChallenge: String): ApiResult<GoogleAuthorization> {
        startGoogleCalls += codeChallenge
        return startGoogleHandler(codeChallenge)
    }

    override suspend fun completeGoogleSignIn(code: String, codeVerifier: String): ApiResult<Unit> {
        completeGoogleCalls += code to codeVerifier
        return completeGoogleHandler(code, codeVerifier)
    }

    override suspend fun updateProfile(body: UpdateMeBody): ApiResult<Unit> {
        updateProfileCalls += body
        return updateProfileHandler(body)
    }

    override suspend fun createGoal(body: GoalCreateBody): ApiResult<Goal> {
        createGoalCalls += body
        return createGoalHandler(body)
    }

    override suspend fun connections(): ApiResult<List<Connection>> {
        connectionsCalls += 1
        return connectionsHandler()
    }

    override suspend fun startConnection(provider: SourceId): ApiResult<ConnectionStartResponse> {
        startConnectionCalls += provider
        return startConnectionHandler(provider)
    }

    override suspend fun importFile(
        filename: String,
        format: ImportFormat,
        contentBase64: String
    ): ApiResult<JobAcceptedResponse> {
        importFileCalls += Triple(filename, format, contentBase64)
        return importFileHandler(filename, format, contentBase64)
    }

    override suspend fun updateConsent(body: UpdateConsentBody): ApiResult<Consent> {
        updateConsentCalls += body
        return updateConsentHandler(body)
    }

    override suspend fun generatePlan(goalId: String): ApiResult<JobAcceptedResponse> {
        generatePlanCalls += goalId
        return generatePlanHandler(goalId)
    }

    override suspend fun aiSettings(): ApiResult<AiSettingsResponse> = aiSettingsHandler()

    override suspend fun updateAiKey(provider: AiProvider, apiKey: String): ApiResult<AiSettingsResponse> {
        updateAiKeyCalls += provider to apiKey
        return updateAiKeyHandler(provider, apiKey)
    }

    override suspend fun removeAiKey(): ApiResult<Unit> {
        removeAiKeyCalls += 1
        return removeAiKeyHandler()
    }
}

private fun goalFrom(body: GoalCreateBody): Goal = Goal(
    id = "goal-1",
    userId = "user-1",
    kind = body.kind,
    title = body.title,
    sport = body.sport,
    targetDate = body.targetDate,
    availability = body.availability,
    constraints = body.constraints,
    status = GoalStatus.ACTIVE
)

class FakeHealthReader(
    var availabilityValue: HealthConnectAvailability = HealthConnectAvailability.Available,
    var granted: Boolean = false,
    var outcome: HealthPermissionOutcome = HealthPermissionOutcome.Granted,
    var requestGate: CompletableDeferred<HealthPermissionOutcome>? = null
) : HealthConnectPermissionReader {
    var requestCount: Int = 0
        private set

    override suspend fun availability(): HealthConnectAvailability = availabilityValue

    override suspend fun hasGranted(): Boolean = granted

    override suspend fun requestPermissions(): HealthPermissionOutcome {
        requestCount += 1
        val gate = requestGate
        return if (gate != null) gate.await() else outcome
    }
}

class FakeSyncRunner(var flow: () -> Flow<SyncProgress> = { flowOfDone(0) }) : OnboardingSyncRunner {
    override fun run(): Flow<SyncProgress> = flow()
}

fun flowOfDone(uploaded: Int): Flow<SyncProgress> = flow {
    emit(SyncProgress.Running(0f, "Checking for data"))
    emit(SyncProgress.Done(uploaded))
}

fun connection(
    provider: SourceId,
    available: Boolean = true,
    status: ConnectionStatus = ConnectionStatus.CONNECTED,
    attribution: String? = null,
    connectMethod: ConnectMethod = ConnectMethod.OAUTH
): Connection = Connection(
    provider = provider,
    status = status,
    available = available,
    connectMethod = connectMethod,
    attribution = attribution,
    policyNote = null,
    connectedAt = if (status == ConnectionStatus.CONNECTED) "2026-12-01T09:00:00Z" else null,
    lastSyncedAt = null
)
