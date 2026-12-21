package nz.fuelstride.app

import android.content.Context
import nz.fuelstride.core.CoreContainer
import nz.fuelstride.core.local.FuelstrideDatabase
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.OutboxReplayer
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.local.SyncCursorStore
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.repository.AccountRepository
import nz.fuelstride.core.repository.CoachRepository
import nz.fuelstride.core.repository.ConnectionsRepository
import nz.fuelstride.core.repository.GroceryRepository
import nz.fuelstride.core.repository.NutritionRepository
import nz.fuelstride.core.repository.TrainingRepository
import nz.fuelstride.core.session.SessionManager
import nz.fuelstride.core.sync.HealthSyncEngine
import nz.fuelstride.core.sync.HealthSyncScheduler

/**
 * The app's manual dependency container, created once by [FuelstrideApplication].
 *
 * Features take what they need from here as they land; there is no DI framework.
 */
class AppContainer(context: Context, val apiBaseUrl: String) {
    private val core: CoreContainer = CoreContainer(context.applicationContext, apiBaseUrl)

    val database: FuelstrideDatabase = core.database

    val responseCache: ResponseCache = core.responseCache

    val outbox: Outbox = core.outbox

    val outboxReplayer: OutboxReplayer = core.outboxReplayer

    val syncCursors: SyncCursorStore = core.syncCursors

    val session: SessionManager = core.session

    val apiClient: ApiClient = core.apiClient

    val accountRepository: AccountRepository = core.accountRepository

    val trainingRepository: TrainingRepository = core.trainingRepository

    val nutritionRepository: NutritionRepository = core.nutritionRepository

    val groceryRepository: GroceryRepository = core.groceryRepository

    val coachRepository: CoachRepository = core.coachRepository

    val connectionsRepository: ConnectionsRepository = core.connectionsRepository

    val healthSyncEngine: HealthSyncEngine = core.healthSyncEngine

    val healthSyncScheduler: HealthSyncScheduler = core.healthSyncScheduler
}
