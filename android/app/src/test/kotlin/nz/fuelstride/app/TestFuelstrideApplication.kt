package nz.fuelstride.app

import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import nz.fuelstride.app.feature.coach.CoachServicing
import nz.fuelstride.app.feature.coach.FakeCoachService
import nz.fuelstride.app.feature.fuel.FakeFuelRepository
import nz.fuelstride.app.feature.fuel.FuelRepository
import nz.fuelstride.app.feature.goal.FakeGoalGateway
import nz.fuelstride.app.feature.goal.GoalGateway
import nz.fuelstride.app.feature.onboarding.FakeHealthReader
import nz.fuelstride.app.feature.onboarding.FakeOnboardingGateway
import nz.fuelstride.app.feature.onboarding.FakeSyncRunner
import nz.fuelstride.app.feature.onboarding.OnboardingDependencies
import nz.fuelstride.app.feature.onboarding.OnboardingProgress
import nz.fuelstride.app.feature.onboarding.testRepository
import nz.fuelstride.app.feature.review.FakeReviewGateway
import nz.fuelstride.app.feature.review.ReviewGateway
import nz.fuelstride.app.feature.settings.FakeSettingsGateway
import nz.fuelstride.app.feature.settings.SettingsGateway
import nz.fuelstride.app.feature.shop.FakeShopGateway
import nz.fuelstride.app.feature.shop.ShopGateway
import nz.fuelstride.app.feature.today.FakeTodayDataSource
import nz.fuelstride.app.feature.today.TodayDataSource
import nz.fuelstride.app.feature.train.FakeTrainDataSource
import nz.fuelstride.app.feature.train.TrainDataSource

/** 21/12/2026 09:00 in Pacific/Auckland, the day the sample fixtures describe. */
internal val FixedClock: Clock =
    Clock.fixed(Instant.parse("2026-12-20T20:00:00Z"), ZoneId.of("Pacific/Auckland"))

/** In-memory dependencies for tests that render the whole app or its navigation graph. */
@Suppress("LongParameterList")
internal class FakeAppDependencies(
    override val clock: Clock = FixedClock,
    override val todayDataSource: TodayDataSource = FakeTodayDataSource(),
    override val trainDataSource: TrainDataSource = FakeTrainDataSource(),
    override val fuelRepository: FuelRepository = FakeFuelRepository(),
    override val shopGateway: ShopGateway = FakeShopGateway(),
    override val coachService: CoachServicing = FakeCoachService(),
    override val onboardingDependencies: OnboardingDependencies = fakeOnboardingDependencies(),
    override val settingsGateway: SettingsGateway = FakeSettingsGateway(),
    override val goalGateway: GoalGateway = FakeGoalGateway(),
    override val reviewGateway: ReviewGateway = FakeReviewGateway(),
    override val sessionEnded: Flow<Boolean> = flowOf(false)
) : AppDependencies

internal fun fakeOnboardingDependencies(completed: Boolean = true): OnboardingDependencies {
    val (progressRepository, _) = testRepository(OnboardingProgress(completed = completed))
    return OnboardingDependencies(
        progressRepository = progressRepository,
        gateway = FakeOnboardingGateway(),
        healthReader = FakeHealthReader(),
        syncRunner = FakeSyncRunner()
    )
}

/** The application used by tests that render the shell, with no real database or network. */
class TestFuelstrideApplication : FuelstrideApplication() {
    override fun createContainer(): AppDependencies = FakeAppDependencies()
}
