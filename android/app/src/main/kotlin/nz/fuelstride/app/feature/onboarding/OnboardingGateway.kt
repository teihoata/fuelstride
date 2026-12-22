@file:Suppress("TooManyFunctions", "LongMethod")

package nz.fuelstride.app.feature.onboarding

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.last
import nz.fuelstride.app.feature.settings.AiKeyGateway
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.OutboxReplayer
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.core.model.AiSettingsResponse
import nz.fuelstride.core.model.AuthTokens
import nz.fuelstride.core.model.CompleteGoogleSignInBody
import nz.fuelstride.core.model.CompleteGoogleSignInRequest
import nz.fuelstride.core.model.Connection
import nz.fuelstride.core.model.ConnectionStartResponse
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.CreateGoalRequest
import nz.fuelstride.core.model.GeneratePlanBody
import nz.fuelstride.core.model.GenerateTrainingPlanRequest
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalCreateBody
import nz.fuelstride.core.model.ImportFileBody
import nz.fuelstride.core.model.ImportFileRequest
import nz.fuelstride.core.model.ImportFormat
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.ListConnectionsRequest
import nz.fuelstride.core.model.PaginationQuery
import nz.fuelstride.core.model.RequestOtpBody
import nz.fuelstride.core.model.RequestOtpRequest
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.StartGoogleSignInBody
import nz.fuelstride.core.model.StartGoogleSignInRequest
import nz.fuelstride.core.model.UpdateAiSettingsBody
import nz.fuelstride.core.model.UpdateAiSettingsRequest
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.model.UpdateConsentRequest
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.model.UpdateMeRequest
import nz.fuelstride.core.model.VerifyOtpBody
import nz.fuelstride.core.model.VerifyOtpRequest
import nz.fuelstride.core.model.VerifyOtpResponse
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.AccountRepository
import nz.fuelstride.core.repository.ConnectionsRepository
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.core.session.SessionManager

/** The account and source operations the onboarding steps need. */
interface OnboardingGateway : AiKeyGateway {
    suspend fun requestOtp(email: String): ApiResult<Unit>

    suspend fun verifyOtp(email: String, code: String): ApiResult<Unit>

    suspend fun signInMethods(): ApiResult<SignInMethods>

    suspend fun startGoogleSignIn(codeChallenge: String): ApiResult<GoogleAuthorization>

    /** Exchanges the one-time code and saves the session. */
    suspend fun completeGoogleSignIn(code: String, codeVerifier: String): ApiResult<Unit>

    suspend fun updateProfile(body: UpdateMeBody): ApiResult<Unit>

    suspend fun createGoal(body: GoalCreateBody): ApiResult<Goal>

    suspend fun connections(): ApiResult<List<Connection>>

    suspend fun startConnection(provider: SourceId): ApiResult<ConnectionStartResponse>

    suspend fun importFile(
        filename: String,
        format: ImportFormat,
        contentBase64: String
    ): ApiResult<JobAcceptedResponse>

    suspend fun updateConsent(body: UpdateConsentBody): ApiResult<Consent>

    suspend fun generatePlan(goalId: String): ApiResult<JobAcceptedResponse>
}

/** The app's implementation of [OnboardingGateway] over the core data layer. */
class AppOnboardingGateway(
    private val api: ApiClient,
    private val account: AccountRepository,
    private val connections: ConnectionsRepository,
    private val session: SessionManager
) : OnboardingGateway {
    override suspend fun requestOtp(email: String): ApiResult<Unit> =
        api.requestOtp(RequestOtpRequest(RequestOtpBody(email))).mapUnit()

    override suspend fun verifyOtp(email: String, code: String): ApiResult<Unit> =
        api.verifyOtp(VerifyOtpRequest(VerifyOtpBody(email, code))).signIn()

    override suspend fun signInMethods(): ApiResult<SignInMethods> = when (val result = api.getSignInMethods()) {
        is ApiResult.Success -> ApiResult.Success(SignInMethods(result.data.google, result.data.emailCode))
        is ApiResult.Error -> result
        is ApiResult.Offline -> ApiResult.Offline
    }

    override suspend fun startGoogleSignIn(codeChallenge: String): ApiResult<GoogleAuthorization> =
        when (val result = api.startGoogleSignIn(StartGoogleSignInRequest(StartGoogleSignInBody(codeChallenge)))) {
            is ApiResult.Success ->
                ApiResult.Success(GoogleAuthorization(result.data.authorizationUrl, result.data.state))

            is ApiResult.Error -> result

            is ApiResult.Offline -> ApiResult.Offline
        }

    override suspend fun completeGoogleSignIn(code: String, codeVerifier: String): ApiResult<Unit> =
        api.completeGoogleSignIn(CompleteGoogleSignInRequest(CompleteGoogleSignInBody(code, codeVerifier))).signIn()

    private suspend fun ApiResult<VerifyOtpResponse>.signIn(): ApiResult<Unit> = when (this) {
        is ApiResult.Success -> {
            session.signIn(AuthTokens(data.accessToken, data.refreshToken))
            ApiResult.Success(Unit)
        }

        is ApiResult.Error -> this

        is ApiResult.Offline -> ApiResult.Offline
    }

    override suspend fun updateProfile(body: UpdateMeBody): ApiResult<Unit> =
        account.updateProfile(UpdateMeRequest(body)).mapUnit()

    override suspend fun createGoal(body: GoalCreateBody): ApiResult<Goal> = api.createGoal(CreateGoalRequest(body))

    override suspend fun connections(): ApiResult<List<Connection>> =
        when (val loadable = connections.connections().last()) {
            is Loadable.Content -> ApiResult.Success(loadable.data.items)

            Loadable.Empty -> ApiResult.Success(emptyList())

            is Loadable.Error -> if (loadable.kind == LoadErrorKind.OFFLINE) {
                ApiResult.Offline
            } else {
                ApiResult.Error(
                    code = loadable.code ?: nz.fuelstride.core.model.ErrorCode.INTERNAL_ERROR,
                    message = loadable.message ?: "Could not load connections."
                )
            }

            Loadable.Loading -> api.listConnections(ListConnectionsRequest(PaginationQuery()))
                .let { result ->
                    when (result) {
                        is ApiResult.Success -> ApiResult.Success(result.data.items)
                        is ApiResult.Error -> result
                        is ApiResult.Offline -> ApiResult.Offline
                    }
                }
        }

    override suspend fun startConnection(provider: SourceId): ApiResult<ConnectionStartResponse> =
        connections.start(provider)

    override suspend fun importFile(
        filename: String,
        format: ImportFormat,
        contentBase64: String
    ): ApiResult<JobAcceptedResponse> = api.importFile(
        ImportFileRequest(ImportFileBody(filename, format, contentBase64))
    )

    override suspend fun updateConsent(body: UpdateConsentBody): ApiResult<Consent> =
        account.updateConsent(UpdateConsentRequest(body))

    override suspend fun generatePlan(goalId: String): ApiResult<JobAcceptedResponse> =
        api.generateTrainingPlan(GenerateTrainingPlanRequest(GeneratePlanBody(goalId)))

    override suspend fun aiSettings(): ApiResult<AiSettingsResponse> = api.getAiSettings()

    override suspend fun updateAiKey(provider: AiProvider, apiKey: String): ApiResult<AiSettingsResponse> =
        api.updateAiSettings(UpdateAiSettingsRequest(UpdateAiSettingsBody(provider = provider, apiKey = apiKey)))

    override suspend fun removeAiKey(): ApiResult<Unit> = api.deleteAiSettings()

    private fun <T> ApiResult<T>.mapUnit(): ApiResult<Unit> = when (this) {
        is ApiResult.Success -> ApiResult.Success(Unit)
        is ApiResult.Error -> this
        is ApiResult.Offline -> ApiResult.Offline
    }
}

/** Whether Health Connect can be used on this device. */
enum class HealthConnectAvailability {
    Available,
    UpdateRequired,
    Unavailable
}

/** The result of asking the person for Health Connect read access. */
enum class HealthPermissionOutcome {
    Granted,
    Denied,
    Unavailable
}

/**
 * The Health Connect reader interface the onboarding permission step calls. A03's Health Connect
 * reader implements this; until it lands the app wires the interim implementation below, and
 * tests use a fake.
 */
interface HealthConnectPermissionReader {
    suspend fun availability(): HealthConnectAvailability

    suspend fun hasGranted(): Boolean

    suspend fun requestPermissions(): HealthPermissionOutcome
}

/**
 * Interim reader used until the Health Connect sync task lands. It reports Health Connect as not
 * available so the permission step shows its unavailable state rather than pretending to read.
 */
class UnavailableHealthConnectPermissionReader : HealthConnectPermissionReader {
    override suspend fun availability(): HealthConnectAvailability = HealthConnectAvailability.Unavailable

    override suspend fun hasGranted(): Boolean = false

    override suspend fun requestPermissions(): HealthPermissionOutcome = HealthPermissionOutcome.Unavailable
}

/** One update from the first sync. */
sealed interface SyncProgress {
    data class Running(val fraction: Float, val message: String) : SyncProgress

    data class Done(val uploaded: Int) : SyncProgress

    data class Failed(val message: String) : SyncProgress
}

/** Runs the first sync after onboarding setup. A03's sync engine will supply the real runner. */
interface OnboardingSyncRunner {
    fun run(): Flow<SyncProgress>
}

/**
 * Interim first-sync runner used until A03's health sync engine lands: it uploads anything
 * waiting in the outbox and reports what is left, so nothing is faked.
 */
private const val INITIAL_UPLOAD_FRACTION: Float = 0.1f

class OutboxFirstSyncRunner(private val outbox: Outbox, private val replayer: OutboxReplayer) : OnboardingSyncRunner {
    override fun run(): Flow<SyncProgress> = flow {
        val pending = outbox.pending()
        if (pending.isEmpty()) {
            emit(SyncProgress.Running(0f, "Checking for queued data"))
            emit(SyncProgress.Done(0))
            return@flow
        }
        emit(
            SyncProgress.Running(
                INITIAL_UPLOAD_FRACTION,
                "Uploading ${pending.size} queued item" + if (pending.size == 1) "" else "s"
            )
        )
        val result = replayer.drain()
        if (result.offline) {
            emit(SyncProgress.Failed("You're offline. We'll sync when you're back online."))
        } else if (result.error != null) {
            emit(SyncProgress.Failed("Sync didn't finish. Try again."))
        } else {
            emit(SyncProgress.Running(1f, "All caught up"))
            emit(SyncProgress.Done(result.applied))
        }
    }
}
