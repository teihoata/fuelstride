package nz.fuelstride.app

import android.content.Context
import java.time.Clock
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import nz.fuelstride.app.feature.coach.CoachLiveService
import nz.fuelstride.app.feature.coach.CoachServicing
import nz.fuelstride.app.feature.fuel.CoreFuelRepository
import nz.fuelstride.app.feature.fuel.FuelRepository
import nz.fuelstride.app.feature.goal.CoreGoalGateway
import nz.fuelstride.app.feature.goal.GoalGateway
import nz.fuelstride.app.feature.onboarding.AppOnboardingGateway
import nz.fuelstride.app.feature.onboarding.OnboardingDependencies
import nz.fuelstride.app.feature.onboarding.OnboardingProgressRepository
import nz.fuelstride.app.feature.onboarding.OutboxFirstSyncRunner
import nz.fuelstride.app.feature.onboarding.SharedPreferencesOnboardingProgressStore
import nz.fuelstride.app.feature.onboarding.UnavailableHealthConnectPermissionReader
import nz.fuelstride.app.feature.review.CoreReviewGateway
import nz.fuelstride.app.feature.review.ReviewGateway
import nz.fuelstride.app.feature.review.ReviewMarkStore
import nz.fuelstride.app.feature.settings.CoreSettingsGateway
import nz.fuelstride.app.feature.settings.SettingsGateway
import nz.fuelstride.app.feature.shop.CoreShopGateway
import nz.fuelstride.app.feature.shop.ShopGateway
import nz.fuelstride.app.feature.today.CoreTodayDataSource
import nz.fuelstride.app.feature.today.RefuelMarkStore
import nz.fuelstride.app.feature.today.TodayDataSource
import nz.fuelstride.app.feature.train.CoreTrainDataSource
import nz.fuelstride.app.feature.train.TrainDataSource
import nz.fuelstride.core.CoreContainer
import nz.fuelstride.core.health.HealthConnectReader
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

/** The feature data boundaries and shared clock that the app's screens read from. */
interface AppDependencies {
    val clock: Clock
    val todayDataSource: TodayDataSource
    val trainDataSource: TrainDataSource
    val fuelRepository: FuelRepository
    val shopGateway: ShopGateway
    val coachService: CoachServicing
    val onboardingDependencies: OnboardingDependencies
    val settingsGateway: SettingsGateway
    val goalGateway: GoalGateway
    val reviewGateway: ReviewGateway

    /** True when the sign-in has ended without the person signing out. */
    val sessionEnded: Flow<Boolean>
}

/**
 * The app's manual dependency container, created once by [FuelstrideApplication].
 *
 * Features take what they need from here as they land; there is no DI framework.
 */
internal class AppContainer(context: Context, val apiBaseUrl: String) : AppDependencies {
    private val appContext: Context = context.applicationContext
    private val core: CoreContainer = CoreContainer(appContext, apiBaseUrl)

    val database: FuelstrideDatabase = core.database

    val responseCache: ResponseCache = core.responseCache

    val outbox: Outbox = core.outbox

    val outboxReplayer: OutboxReplayer = core.outboxReplayer

    val syncCursors: SyncCursorStore = core.syncCursors

    val session: SessionManager = core.session

    override val sessionEnded: Flow<Boolean> = core.session.ended

    val apiClient: ApiClient = core.apiClient

    val accountRepository: AccountRepository = core.accountRepository

    val trainingRepository: TrainingRepository = core.trainingRepository

    val nutritionRepository: NutritionRepository = core.nutritionRepository

    val groceryRepository: GroceryRepository = core.groceryRepository

    val coachRepository: CoachRepository = core.coachRepository

    val connectionsRepository: ConnectionsRepository = core.connectionsRepository

    val healthConnectReader: HealthConnectReader = core.healthConnectReader

    val healthSyncEngine: HealthSyncEngine = core.healthSyncEngine

    val healthSyncScheduler: HealthSyncScheduler = core.healthSyncScheduler

    override val clock: Clock = Clock.system(ZoneId.of("Pacific/Auckland"))

    val refuelMarks: RefuelMarkStore = RefuelMarkStore(appContext)

    override val todayDataSource: TodayDataSource by lazy { CoreTodayDataSource(this) }

    override val reviewGateway: ReviewGateway by lazy {
        CoreReviewGateway(trainingRepository, ReviewMarkStore(appContext))
    }

    override val goalGateway: GoalGateway by lazy { CoreGoalGateway(accountRepository, apiClient) }

    override val trainDataSource: TrainDataSource by lazy {
        CoreTrainDataSource(this, clock = clock::millis)
    }

    override val fuelRepository: FuelRepository by lazy {
        CoreFuelRepository(
            nutrition = nutritionRepository,
            grocery = groceryRepository,
            coach = coachRepository,
            account = accountRepository,
            training = trainingRepository,
            api = apiClient
        )
    }

    override val shopGateway: ShopGateway by lazy {
        CoreShopGateway(
            grocery = groceryRepository,
            api = apiClient,
            outboxStore = outbox,
            replayer = outboxReplayer
        )
    }

    override val coachService: CoachServicing by lazy {
        CoachLiveService(coach = coachRepository, account = accountRepository, training = trainingRepository)
    }

    override val onboardingDependencies: OnboardingDependencies by lazy {
        OnboardingDependencies(
            progressRepository = OnboardingProgressRepository(
                SharedPreferencesOnboardingProgressStore(appContext)
            ),
            gateway = AppOnboardingGateway(
                api = apiClient,
                account = accountRepository,
                connections = connectionsRepository,
                session = session
            ),
            healthReader = UnavailableHealthConnectPermissionReader(),
            syncRunner = OutboxFirstSyncRunner(outbox, outboxReplayer)
        )
    }

    override val settingsGateway: SettingsGateway by lazy {
        CoreSettingsGateway(
            api = apiClient,
            account = accountRepository,
            connections = connectionsRepository,
            healthReader = healthConnectReader,
            healthSync = healthSyncEngine,
            session = session,
            apiBaseUrl = apiBaseUrl
        )
    }
}
