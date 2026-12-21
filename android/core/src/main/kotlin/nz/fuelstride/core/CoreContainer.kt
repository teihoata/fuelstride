package nz.fuelstride.core

import android.content.Context
import io.ktor.client.HttpClient
import io.ktor.client.engine.cio.CIO
import io.ktor.client.plugins.HttpTimeout
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import nz.fuelstride.core.health.AndroidHealthConnectReader
import nz.fuelstride.core.health.HealthConnectReader
import nz.fuelstride.core.local.FuelstrideDatabase
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.OutboxReplayer
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.local.SyncCursorStore
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.AccountRepository
import nz.fuelstride.core.repository.CoachRepository
import nz.fuelstride.core.repository.ConnectionsRepository
import nz.fuelstride.core.repository.GroceryRepository
import nz.fuelstride.core.repository.NutritionRepository
import nz.fuelstride.core.repository.TrainingRepository
import nz.fuelstride.core.session.KeystoreTokenCipher
import nz.fuelstride.core.session.SessionManager
import nz.fuelstride.core.session.SessionStore
import nz.fuelstride.core.session.TokenCipher
import nz.fuelstride.core.sync.ApiHealthBatchUploader
import nz.fuelstride.core.sync.HealthSyncEngine
import nz.fuelstride.core.sync.HealthSyncScheduler

/**
 * Builds and owns every data-layer object the app needs: the Room database and its stores,
 * the encrypted session, the Ktor API client, and the repositories per area.
 */
public class CoreContainer internal constructor(
    context: Context,
    apiBaseUrl: String,
    private val scope: CoroutineScope,
    cipher: TokenCipher,
    httpClient: HttpClient
) {
    public constructor(context: Context, apiBaseUrl: String) : this(
        context = context,
        apiBaseUrl = apiBaseUrl,
        scope = CoroutineScope(SupervisorJob() + Dispatchers.IO),
        cipher = KeystoreTokenCipher(),
        httpClient = defaultHttpClient()
    )

    public val database: FuelstrideDatabase = FuelstrideDatabase.create(context)

    public val responseCache: ResponseCache = ResponseCache(database.responseCacheDao())

    public val outbox: Outbox = Outbox(database.outboxDao())

    public val syncCursors: SyncCursorStore = SyncCursorStore(database.syncCursorDao())

    public val sessionStore: SessionStore = SessionStore.create(context, cipher, scope)

    public val session: SessionManager = SessionManager(sessionStore, scope)

    public val apiClient: ApiClient = ApiClient(
        httpClient = httpClient,
        baseUrl = apiBaseUrl,
        session = session
    )

    public val outboxReplayer: OutboxReplayer = OutboxReplayer(outbox, apiClient)

    public val accountRepository: AccountRepository = AccountRepository(apiClient, responseCache, outbox)

    public val trainingRepository: TrainingRepository = TrainingRepository(apiClient, responseCache, outbox)

    public val nutritionRepository: NutritionRepository = NutritionRepository(apiClient, responseCache, outbox)

    public val groceryRepository: GroceryRepository = GroceryRepository(apiClient, responseCache, outbox)

    public val coachRepository: CoachRepository = CoachRepository(apiClient, responseCache, outbox)

    public val connectionsRepository: ConnectionsRepository =
        ConnectionsRepository(apiClient, responseCache, outbox)

    public val healthConnectReader: HealthConnectReader = AndroidHealthConnectReader(context.applicationContext)

    public val healthSyncEngine: HealthSyncEngine = HealthSyncEngine(
        reader = healthConnectReader,
        outbox = outbox,
        cursorStore = syncCursors,
        uploader = ApiHealthBatchUploader(apiClient),
        userIdProvider = { currentUserId() }
    )

    public val healthSyncScheduler: HealthSyncScheduler =
        HealthSyncScheduler(context.applicationContext, healthSyncEngine, scope)

    private suspend fun currentUserId(): String? {
        responseCache.get(ACCOUNT_ME_CACHE_KEY, MeResponse.serializer())?.let { return it.data.user.id }
        return when (val result = apiClient.getMe()) {
            is ApiResult.Success -> {
                responseCache.put(
                    ACCOUNT_ME_CACHE_KEY,
                    "account",
                    result.data,
                    MeResponse.serializer(),
                    System.currentTimeMillis()
                )
                result.data.user.id
            }

            else -> null
        }
    }

    public companion object {
        internal fun defaultHttpClient(): HttpClient = HttpClient(CIO) {
            expectSuccess = false
            install(HttpTimeout) {
                connectTimeoutMillis = CONNECT_TIMEOUT_MS
                requestTimeoutMillis = REQUEST_TIMEOUT_MS
                socketTimeoutMillis = SOCKET_TIMEOUT_MS
            }
        }

        private const val CONNECT_TIMEOUT_MS: Long = 15_000
        private const val REQUEST_TIMEOUT_MS: Long = 30_000
        private const val SOCKET_TIMEOUT_MS: Long = 30_000
        private const val ACCOUNT_ME_CACHE_KEY: String = "account:me"
    }
}
