package nz.fuelstride.app.feature.today

import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import nz.fuelstride.app.feature.review.ReviewSamples
import nz.fuelstride.app.feature.shop.sampleEstimateResponse
import nz.fuelstride.app.feature.shop.sampleItem
import nz.fuelstride.app.feature.shop.sampleList
import nz.fuelstride.app.feature.train.MainDispatcherRule
import nz.fuelstride.app.feature.train.SampleData
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.DailySummary
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.MealPlanStatus
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.PriceEstimate
import nz.fuelstride.core.model.PriceEstimateBasis
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.Readiness
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.model.RefuelEffort
import nz.fuelstride.core.model.RefuelGuidance
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

private fun <T> content(data: T, isStale: Boolean = false): Loadable.Content<T> = Loadable.Content(data, isStale)

internal class FakeTodayDataSource : TodayDataSource {
    var meFlow: Flow<Loadable<MeResponse>> = flowOf(content(SampleData.me))
    var dailyFlow: Flow<Loadable<DailyResponse>> = flowOf(content(SampleData.daily))
    var planFlow: Flow<Loadable<TrainingPlan>> = flowOf(content(SampleData.plan))
    var workoutsFlow: Flow<Loadable<WorkoutListResponse>> = flowOf(content(SampleData.workouts))
    var targetsFlow: Flow<Loadable<NutritionTargetsResponse>> = flowOf(content(SampleData.targets))
    var mealPlanFlow: Flow<Loadable<MealPlan>> = flowOf(content(SampleData.mealPlan))
    var nextMealPlanFlow: Flow<Loadable<MealPlan>> = flowOf(Loadable.Empty)
    var refuelFlow: Flow<Loadable<RefuelGuidance>> = flowOf(Loadable.Empty)
    var eatenAt: Instant? = null
    var reviewFlow: Flow<Loadable<WeeklyReview>> = flowOf(Loadable.Empty)
    var openedWeek: String? = null
    val uploads = MutableSharedFlow<Unit>()
    var recipesFlow: Flow<Loadable<RecipeListResponse>> = flowOf(content(SampleData.recipes))
    var proposalsFlow: Flow<Loadable<ProposalListResponse>> = flowOf(content(SampleData.proposals))
    var connectionsFlow: Flow<Loadable<ConnectionListResponse>> = flowOf(content(SampleData.connections))

    var shopFlow: Flow<ShopSnapshot?> = flowOf(sampleShopSnapshot())

    var updateResult: ApiResult<PlannedWorkout> =
        ApiResult.Success(SampleData.plannedToday.copy(status = PlannedWorkoutStatus.DONE))
    val updateRequests = mutableListOf<UpdatePlannedWorkoutRequest>()
    var meCalls: Int = 0

    override fun me(): Flow<Loadable<MeResponse>> {
        meCalls += 1
        return meFlow
    }

    override fun daily(date: String): Flow<Loadable<DailyResponse>> = dailyFlow

    override fun activePlan(): Flow<Loadable<TrainingPlan>> = planFlow

    override fun workouts(): Flow<Loadable<WorkoutListResponse>> = workoutsFlow

    override fun targets(date: String): Flow<Loadable<NutritionTargetsResponse>> = targetsFlow

    override fun currentMealPlan(): Flow<Loadable<MealPlan>> = mealPlanFlow

    override fun nextMealPlan(): Flow<Loadable<MealPlan>> = nextMealPlanFlow

    override fun healthUploads(): Flow<Unit> = uploads

    override fun refuel(): Flow<Loadable<RefuelGuidance>> = refuelFlow

    override fun refuelEatenAt(): Instant? = eatenAt

    override fun markRefuelEaten(at: Instant) {
        eatenAt = at
    }

    override fun weeklyReview(): Flow<Loadable<WeeklyReview>> = reviewFlow

    override fun openedReviewWeek(): String? = openedWeek

    override fun recipes(): Flow<Loadable<RecipeListResponse>> = recipesFlow

    override fun proposals(): Flow<Loadable<ProposalListResponse>> = proposalsFlow

    override fun connections(): Flow<Loadable<ConnectionListResponse>> = connectionsFlow

    override fun shop(): Flow<ShopSnapshot?> = shopFlow

    override suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout> {
        updateRequests += request
        return updateResult
    }

    fun setAllLoading() {
        meFlow = flowOf(Loadable.Loading)
        dailyFlow = flowOf(Loadable.Loading)
        planFlow = flowOf(Loadable.Loading)
        workoutsFlow = flowOf(Loadable.Loading)
        targetsFlow = flowOf(Loadable.Loading)
        mealPlanFlow = flowOf(Loadable.Loading)
        recipesFlow = flowOf(Loadable.Loading)
        proposalsFlow = flowOf(Loadable.Loading)
        connectionsFlow = flowOf(Loadable.Loading)
    }

    fun setAllOffline() {
        meFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        dailyFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        planFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        workoutsFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        targetsFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        mealPlanFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        recipesFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        proposalsFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        connectionsFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
    }

    fun setAllApiError() {
        val error = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Server error")
        meFlow = flowOf(Loadable.Loading, error)
        dailyFlow = flowOf(Loadable.Loading, error)
        planFlow = flowOf(Loadable.Loading, error)
        workoutsFlow = flowOf(Loadable.Loading, error)
        targetsFlow = flowOf(Loadable.Loading, error)
        mealPlanFlow = flowOf(Loadable.Loading, error)
        recipesFlow = flowOf(Loadable.Loading, error)
        proposalsFlow = flowOf(Loadable.Loading, error)
        connectionsFlow = flowOf(Loadable.Loading, error)
    }

    fun setAllEmptyContent() {
        meFlow = flowOf(content(SampleData.me))
        dailyFlow = flowOf(content(DailyResponse(SampleData.TODAY, SampleData.TODAY, emptyList())))
        planFlow = flowOf(content(SampleData.plan.copy(weeks = emptyList())))
        workoutsFlow = flowOf(content(WorkoutListResponse(emptyList(), null)))
        targetsFlow = flowOf(
            content(NutritionTargetsResponse(SampleData.TODAY, SampleData.TODAY, emptyList()))
        )
        mealPlanFlow = flowOf(
            content(
                MealPlan(
                    id = "meal",
                    userId = SampleData.USER_ID,
                    weekStart = SampleData.TODAY,
                    status = MealPlanStatus.ACTIVE,
                    days = emptyList()
                )
            )
        )
        recipesFlow = flowOf(content(RecipeListResponse(emptyList(), null)))
        proposalsFlow = flowOf(content(ProposalListResponse(emptyList(), null)))
        connectionsFlow = flowOf(content(ConnectionListResponse(emptyList(), null)))
    }
}

/** A list with two items still to buy and one in the trolley, each with an estimate. */
internal fun sampleShopSnapshot(): ShopSnapshot {
    val items = listOf(
        sampleItem(id = "item-1"),
        sampleItem(id = "item-2", name = "Bananas"),
        sampleItem(id = "item-3", name = "Milk", checked = true)
    )
    return ShopSnapshot(sampleList(items = items), sampleEstimateResponse(totalCents = 8640, items = items))
}

class TodayViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    /** 9:00 am, 68 minutes after the sample run ended. */
    private var clock: Instant = Instant.parse("2026-12-20T20:00:00Z")

    private val today = LocalDate.of(2026, 12, 21)

    private fun viewModel(data: FakeTodayDataSource, hour: Int = 9): TodayViewModel = TodayViewModel(
        data = data,
        today = { today },
        hour = { hour },
        now = { clock }
    )

    @Test
    fun loadingCoversEveryState() {
        val data = FakeTodayDataSource().apply { setAllLoading() }
        val vm = viewModel(data)
        assertEquals(TodayUiState.Loading, vm.uiState.value)
    }

    @Test
    fun offlineWithoutCacheIsOfflineError() {
        val data = FakeTodayDataSource().apply { setAllOffline() }
        val vm = viewModel(data)
        val state = vm.uiState.value
        assertTrue(state is TodayUiState.Error)
        assertEquals(LoadErrorKind.OFFLINE, (state as TodayUiState.Error).kind)
    }

    @Test
    fun apiErrorCarriesMessage() {
        val data = FakeTodayDataSource().apply { setAllApiError() }
        val vm = viewModel(data)
        val state = vm.uiState.value as TodayUiState.Error
        assertEquals(LoadErrorKind.API, state.kind)
        assertEquals("Server error", state.message)
    }

    /** Offline on Monday, the saved "current" week is last week's: today's meals are in next week's. */
    @Test
    fun mealsComeFromNextWeekOnceTheSavedWeekIsOver() {
        val lastWeek = SampleData.mealPlan.copy(
            id = "last-week",
            days = SampleData.mealPlan.days.map { it.copy(date = "2026-12-14") }
        )
        val data = FakeTodayDataSource().apply {
            mealPlanFlow = flowOf(Loadable.Content(lastWeek, isStale = true))
            nextMealPlanFlow = flowOf(Loadable.Content(SampleData.mealPlan, isStale = true))
        }
        val state = viewModel(data).uiState.value as TodayUiState.Content
        assertTrue(state.data.fuel.meals.isNotEmpty())
    }

    @Test
    fun noDataIsEmpty() {
        val data = FakeTodayDataSource().apply { setAllEmptyContent() }
        val vm = viewModel(data)
        assertEquals(TodayUiState.Empty, vm.uiState.value)
    }

    @Test
    fun heroStatsAreSleepAndHrvAgainstItsRecentMean() {
        val data = FakeTodayDataSource()
        val today = SampleData.daily.days.first()
        data.dailyFlow = flowOf(
            Loadable.Content(
                SampleData.daily.copy(
                    days = listOf(
                        today.copy(date = "2026-12-19", hrvMs = 54.0),
                        today.copy(date = "2026-12-20", hrvMs = 58.0),
                        today.copy(sleepS = 27_720.0, hrvMs = 62.0)
                    )
                ),
                isStale = false
            )
        )
        val stats = contentOf(viewModel(data)).heroStats
        assertEquals(listOf("7 h 42", "+6 ms"), stats.map { it.value })
    }

    @Test
    fun heroStatsWithoutHistoryShowHrvItselfAndNothingWithoutData() {
        val data = FakeTodayDataSource()
        assertEquals(listOf("8 h 00", "62 ms"), contentOf(viewModel(data)).heroStats.map { it.value })

        val bare = SampleData.daily.days.first().copy(sleepS = null, hrvMs = null)
        data.dailyFlow = flowOf(Loadable.Content(SampleData.daily.copy(days = listOf(bare)), isStale = false))
        assertEquals(emptyList<HeroStat>(), contentOf(viewModel(data)).heroStats)
    }

    @Test
    fun aScoreNamesTheMeasuresWithNoReadingToday() {
        val day = SampleData.daily.days.first().copy(sleepS = null, hrvMs = null)
        val data = FakeTodayDataSource().apply {
            dailyFlow = flowOf(Loadable.Content(SampleData.daily.copy(days = listOf(day)), isStale = false))
        }

        val readiness = contentOf(viewModel(data)).readiness as ReadinessUi.Ready

        assertEquals("No sleep or HRV reading today, so each counts as average.", noReadingNote(readiness.noReading))
        assertEquals(null, noReadingNote(emptyList()))
    }

    @Test
    fun contentCombinesReadinessWorkoutFuelProposalsAndSync() {
        val data = FakeTodayDataSource()
        val vm = viewModel(data)
        val state = vm.uiState.value as TodayUiState.Content
        val content = state.data
        assertEquals("AT", content.initials)
        // The planned easy run decides the day, not the fuel targets' hard day.
        assertEquals("Easy day. Keep it easy.", content.statement)
        assertEquals(DayType.EASY, content.dayType)
        // The ticked item's price is left out.
        val perItem = sampleShopSnapshot().estimate!!.items.first().estimate.cents
        assertEquals(TodayShopUi(itemsLeft = 2, totalCents = perItem * 2), content.shop)
        assertEquals(MealSlot.BREAKFAST, content.nextMeal?.slot)
        assertEquals(today, content.date)
        val readiness = content.readiness as ReadinessUi.Ready
        assertEquals(78, readiness.score)
        assertEquals(listOf("HRV", "Resting heart rate", "Sleep", "Recent load"), readiness.drivers.map { it.label })
        assertEquals(-5.0, readiness.drivers.last().contribution, 0.0)
        val workout = content.workout
        assertEquals(SampleData.plan.id, workout.planId)
        assertEquals("Easy run", workout.planned?.title)
        assertNull(workout.completed)
        assertEquals(
            listOf("Breakfast" to "Overnight oats with berries", "Snack" to "Overnight oats with berries"),
            content.fuel.meals.map {
                it.slot.let { slot -> slotLabel(slot) } to
                    it.title
            }
        )
        assertEquals(135.0, content.fuel.targets?.proteinG ?: 0.0, 0.0)
        assertEquals(listOf(SampleData.proposal), content.waitingProposals)
        assertEquals("Last synced 21/12/2026 10:00", content.lastSyncLabel)
        assertEquals(false, state.isStale)
    }

    private fun slotLabel(slot: nz.fuelstride.core.model.MealSlot): String = when (slot) {
        nz.fuelstride.core.model.MealSlot.BREAKFAST -> "Breakfast"
        nz.fuelstride.core.model.MealSlot.SNACK -> "Snack"
        else -> slot.name
    }

    @Test
    fun staleContentIsMarked() {
        val data = FakeTodayDataSource()
        data.dailyFlow = flowOf(content(SampleData.daily, isStale = true))
        val vm = viewModel(data)
        val state = vm.uiState.value as TodayUiState.Content
        assertTrue(state.isStale)
    }

    @Test
    fun readinessMissingFieldsListsWhatIsNeeded() {
        val data = FakeTodayDataSource()
        val day = DailySummary(
            date = SampleData.TODAY,
            load = 20.0,
            readiness = Readiness.InsufficientData
        )
        data.dailyFlow = flowOf(content(DailyResponse(SampleData.TODAY, SampleData.TODAY, listOf(day))))
        val vm = viewModel(data)
        val readiness = (vm.uiState.value as TodayUiState.Content).data.readiness as ReadinessUi.NotEnough
        assertEquals(listOf("sleep", "HRV", "resting heart rate"), readiness.missing)
        assertEquals(false, readiness.needsSevenDays)
    }

    @Test
    fun readinessWithoutSevenDaysHasNoMissingFields() {
        val data = FakeTodayDataSource()
        val day = DailySummary(
            date = SampleData.TODAY,
            sleepS = 28800.0,
            restingHr = 48.0,
            hrvMs = 62.0,
            load = 20.0,
            readiness = Readiness.InsufficientData
        )
        data.dailyFlow = flowOf(content(DailyResponse(SampleData.TODAY, SampleData.TODAY, listOf(day))))
        val vm = viewModel(data)
        val readiness = (vm.uiState.value as TodayUiState.Content).data.readiness as ReadinessUi.NotEnough
        assertTrue(readiness.missing.isEmpty())
        assertTrue(readiness.needsSevenDays)
    }

    @Test
    fun otherDatesAreNotShownAsToday() {
        val data = FakeTodayDataSource()
        data.dailyFlow = flowOf(
            content(
                DailyResponse(
                    from = "2026-12-20",
                    to = "2026-12-20",
                    days = listOf(
                        DailySummary(
                            date = "2026-12-20",
                            sleepS = 28800.0,
                            restingHr = 48.0,
                            hrvMs = 62.0,
                            load = 85.0,
                            readiness = Readiness.Ok(78, emptyList())
                        )
                    )
                )
            )
        )
        data.targetsFlow = flowOf(
            content(
                NutritionTargetsResponse(
                    from = "2026-12-20",
                    to = "2026-12-20",
                    targets = listOf(
                        nz.fuelstride.core.model.NutritionTargets(
                            date = "2026-12-20",
                            dayType = DayType.HARD,
                            energyKJ = 11500.0,
                            proteinG = 135.0,
                            carbsG = 420.0,
                            fatG = 95.0,
                            fibreG = 35.0,
                            fluidMl = 3000.0
                        )
                    )
                )
            )
        )
        val vm = viewModel(data)
        val content = (vm.uiState.value as TodayUiState.Content).data
        val readiness = content.readiness as ReadinessUi.NotEnough
        assertEquals(listOf("sleep", "HRV", "resting heart rate", "recent load"), readiness.missing)
        assertNull(content.fuel.targets)
        assertEquals(null, content.fuel.dayType)
    }

    @Test
    fun completedWorkoutMatchesDonePlannedWorkout() {
        val data = FakeTodayDataSource()
        val done = SampleData.plannedToday.copy(
            status = PlannedWorkoutStatus.DONE,
            completedWorkoutId = SampleData.workout.id
        )
        data.planFlow = flowOf(
            content(
                SampleData.plan.copy(
                    weeks = SampleData.plan.weeks.map { week ->
                        week.copy(days = week.days.map { if (it.id == done.id) done else it })
                    }
                )
            )
        )
        val vm = viewModel(data)
        val workout = (vm.uiState.value as TodayUiState.Content).data.workout
        assertEquals(SampleData.workout.id, workout.completed?.id)
    }

    @Test
    fun noPlannedWorkoutShowsCompletedToday() {
        val data = FakeTodayDataSource()
        data.planFlow = flowOf(content(SampleData.plan.copy(weeks = emptyList())))
        val vm = viewModel(data)
        val workout = (vm.uiState.value as TodayUiState.Content).data.workout
        assertNull(workout.planned)
        assertEquals(listOf(SampleData.workout.id), workout.completedToday.map { it.id })
    }

    @Test
    fun markDoneSendsPatchAndUpdatesPlan() {
        val data = FakeTodayDataSource()
        val vm = viewModel(data)
        vm.markDone(SampleData.plannedToday.id)
        val request = data.updateRequests.single()
        assertEquals(SampleData.plan.id, request.params.id)
        assertEquals(SampleData.plannedToday.id, request.params.workoutId)
        assertEquals(PlannedWorkoutStatus.DONE, request.body.status)
        val content = (vm.uiState.value as TodayUiState.Content).data
        assertEquals(PlannedWorkoutStatus.DONE, content.workout.planned?.status)
        assertEquals("Workout marked done.", content.notice)
    }

    @Test
    fun skipOfflineUpdatesPlanOptimistically() {
        val data = FakeTodayDataSource()
        data.updateResult = ApiResult.Offline
        val vm = viewModel(data)
        vm.skipWorkout(SampleData.plannedToday.id)
        assertEquals(PlannedWorkoutStatus.SKIPPED, data.updateRequests.single().body.status)
        val content = (vm.uiState.value as TodayUiState.Content).data
        assertEquals(PlannedWorkoutStatus.SKIPPED, content.workout.planned?.status)
        assertEquals("Saved offline. It will sync when you're back online.", content.notice)
    }

    @Test
    fun failedUpdateLeavesPlanAndShowsError() {
        val data = FakeTodayDataSource()
        data.updateResult = ApiResult.Error(ErrorCode.UNAUTHORIZED, "Not signed in")
        val vm = viewModel(data)
        vm.markDone(SampleData.plannedToday.id)
        val content = (vm.uiState.value as TodayUiState.Content).data
        assertEquals(PlannedWorkoutStatus.PLANNED, content.workout.planned?.status)
        assertEquals("Sign in to continue.", content.notice)
        vm.dismissNotice()
        assertNull((vm.uiState.value as TodayUiState.Content).data.notice)
    }

    @Test
    fun refreshReloadsSources() {
        val data = FakeTodayDataSource()
        val vm = viewModel(data)
        assertEquals(1, data.meCalls)
        vm.refresh()
        assertEquals(2, data.meCalls)
        assertTrue(vm.uiState.value is TodayUiState.Content)
    }

    private fun contentOf(vm: TodayViewModel): TodayContent = (vm.uiState.value as TodayUiState.Content).data

    @Test
    fun nextMealFollowsTheHour() {
        val data = FakeTodayDataSource()
        assertEquals(MealSlot.SNACK, contentOf(viewModel(data, hour = 12)).nextMeal?.slot)
        assertNull(contentOf(viewModel(data, hour = 18)).nextMeal)
    }

    @Test
    fun markingDoneChangesTheStatement() {
        val vm = viewModel(FakeTodayDataSource())
        vm.markDone(SampleData.plannedToday.id)
        assertEquals("Done. Recover well.", contentOf(vm).statement)
    }

    private fun withWorkoutAndNoPlan() = FakeTodayDataSource().apply { planFlow = flowOf(Loadable.Empty) }

    @Test
    fun aFinishedWorkoutWithoutAPlanIsDone() {
        val content = contentOf(viewModel(withWorkoutAndNoPlan()))
        assertTrue(content.isDone)
        assertEquals("Done. Recover well.", content.statement)
    }

    @Test
    fun lastWeeksReviewShowsUntilItIsOpened() {
        val data = FakeTodayDataSource().apply { reviewFlow = flowOf(content(ReviewSamples.great)) }
        val vm = viewModel(data)
        assertEquals(TodaySamples.review.review, contentOf(vm).review)

        data.openedWeek = ReviewSamples.great.weekStart
        vm.recheckReview()
        assertNull(contentOf(vm).review)
    }

    /** Offline on Monday the saved review is of the week before last: old news. */
    @Test
    fun anOlderReviewStaysOffToday() {
        val older = ReviewSamples.great.copy(weekStart = "2026-12-07", weekEnd = "2026-12-13")
        val data = FakeTodayDataSource().apply { reviewFlow = flowOf(content(older, isStale = true)) }
        assertNull(contentOf(viewModel(data)).review)
    }

    @Test
    fun aReviewThatDoesNotLoadNeverHoldsBackToday() {
        val waiting = FakeTodayDataSource().apply { reviewFlow = flowOf(Loadable.Loading) }
        assertNull(contentOf(viewModel(waiting)).review)
        val failed = FakeTodayDataSource().apply { reviewFlow = flowOf(Loadable.Error(LoadErrorKind.API)) }
        assertNull(contentOf(viewModel(failed)).review)
    }

    @Test
    fun theRefuelCardFollowsAWorkoutAndFormatsTheServersNumbers() {
        val data = withWorkoutAndNoPlan().apply { refuelFlow = flowOf(content(SampleData.refuel)) }
        val content = contentOf(viewModel(data))
        assertEquals("Done. Refuel.", content.statement)
        assertEquals(TodaySamples.refuel.refuel, content.refuel)
    }

    @Test
    fun theRefuelCardSaysWhatIsMissing() {
        val guidance = SampleData.refuel.copy(
            durationMin = 130.0,
            anotherSessionToday = true,
            weightKnown = false,
            nextMeal = SampleData.refuel.nextMeal?.copy(servings = 0.5, carbsG = 39.0, proteinG = 12.0),
            nextMealCovers = false
        )
        val data = withWorkoutAndNoPlan().apply { refuelFlow = flowOf(content(guidance)) }
        val card = contentOf(viewModel(data)).refuel!!
        assertEquals("After your hard 2 h 10 min run. You train again today, so eat soon.", card.reason)
        assertEquals(
            "Breakfast falls short: 0.5 servings of Overnight oats with berries has 39 g carbs and 12 g protein.",
            card.mealLine
        )
        assertEquals("Based on a typical weight. Add yours in Settings.", card.weightLine)
        assertEquals(RefuelStep.ASK_COACH, card.step)

        data.refuelFlow = flowOf(content(guidance.copy(nextMeal = null)))
        assertEquals(
            "No planned meal in time. The coach can suggest something.",
            contentOf(viewModel(data)).refuel?.mealLine
        )
    }

    @Test
    fun aLightSessionLeavesItToTheNextMeal() {
        val light = SampleData.refuel.copy(amounts = null, effort = RefuelEffort.EASY, nextMeal = null)
        val data = withWorkoutAndNoPlan().apply { refuelFlow = flowOf(content(light)) }
        val content = contentOf(viewModel(data))
        assertEquals("Done. Eat as usual.", content.statement)
        assertNull(content.refuel?.amounts)
        assertEquals(RefuelStep.OPEN_FUEL, content.refuel?.step)
    }

    @Test
    fun theRefuelCardStepsDownWhenTheWindowPasses() {
        val data = withWorkoutAndNoPlan().apply { refuelFlow = flowOf(content(SampleData.refuel, isStale = true)) }
        clock = Instant.parse(SampleData.refuel.eatBy)
        val content = contentOf(viewModel(data))
        assertNull(content.refuel)
        assertEquals("Done. Recover well.", content.statement)
    }

    @Test
    fun havingEatenStepsTheCardDownUntilTheNextWorkout() {
        val data = withWorkoutAndNoPlan().apply { refuelFlow = flowOf(content(SampleData.refuel)) }
        val vm = viewModel(data)
        vm.markRefuelEaten()
        assertNull(contentOf(vm).refuel)
        assertEquals("Done. Recover well.", contentOf(vm).statement)

        clock = Instant.parse("2026-12-20T23:10:00Z")
        val later = SampleData.refuel.copy(finishedAt = "2026-12-20T23:00:00Z", eatBy = "2026-12-21T01:00:00Z")
        data.refuelFlow = flowOf(content(later))
        assertEquals("Eat by 2:00 pm", contentOf(viewModel(data)).refuel?.eyebrow)
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    @Test
    fun aHealthSyncBringsTheCardWithoutLoadingAgain() = runTest {
        val data = withWorkoutAndNoPlan().apply {
            workoutsFlow = flowOf(content(WorkoutListResponse(emptyList(), null)))
        }
        val vm = viewModel(data)
        assertNull(contentOf(vm).refuel)

        data.workoutsFlow = flowOf(Loadable.Loading, content(SampleData.workouts))
        data.refuelFlow = flowOf(Loadable.Loading, content(SampleData.refuel))
        val seen = mutableListOf<TodayUiState>()
        backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) { vm.uiState.collect { seen += it } }
        data.uploads.emit(Unit)
        assertEquals("Done. Refuel.", contentOf(vm).statement)
        assertTrue(seen.none { it == TodayUiState.Loading })
    }

    @Test
    fun aSyncDuringTheFirstReadIsReadAfterIt() = runTest {
        val first = MutableSharedFlow<Loadable<RefuelGuidance>>()
        val data = withWorkoutAndNoPlan().apply { refuelFlow = first }
        val vm = viewModel(data)

        data.uploads.emit(Unit)
        data.refuelFlow = flowOf(content(SampleData.refuel))
        first.emit(Loadable.Empty)
        assertEquals("Done. Refuel.", contentOf(vm).statement)
    }

    @Test
    fun aQuietReadKeepsASessionMarkedOffline() {
        val data = FakeTodayDataSource().apply { updateResult = ApiResult.Offline }
        val vm = viewModel(data)
        vm.markDone(SampleData.plannedToday.id)
        vm.refreshTraining()
        assertEquals(PlannedWorkoutStatus.DONE, contentOf(vm).workout.planned?.status)
    }

    @Test
    fun ofTwoSessionsTheOneStillToDoIsShown() {
        val first = SampleData.plannedToday.copy(id = "first", status = PlannedWorkoutStatus.DONE)
        val week = SampleData.plan.weeks.first().copy(days = listOf(first, SampleData.plannedToday))
        val data = FakeTodayDataSource().apply {
            planFlow = flowOf(content(SampleData.plan.copy(weeks = listOf(week))))
        }
        val content = contentOf(viewModel(data))
        assertEquals(SampleData.plannedToday.id, content.workout.planned?.id)
        assertEquals("Easy day. Keep it easy.", content.statement)
    }

    @Test
    fun noPlanSaysSo() {
        val data = FakeTodayDataSource()
        data.planFlow = flowOf(Loadable.Empty)
        data.workoutsFlow = flowOf(content(WorkoutListResponse(emptyList(), null)))
        data.targetsFlow = flowOf(
            content(NutritionTargetsResponse(SampleData.TODAY, SampleData.TODAY, emptyList()))
        )
        assertEquals("No plan yet. Set a goal.", contentOf(viewModel(data)).statement)
    }

    @Test
    fun aMissingShoppingListNeverHoldsBackToday() {
        val data = FakeTodayDataSource()
        data.shopFlow = emptyFlow()
        assertNull(contentOf(viewModel(data)).shop)
    }

    @Test
    fun comingBackReadsTheShoppingListAgain() {
        val data = FakeTodayDataSource()
        data.shopFlow = flowOf(null)
        val vm = viewModel(data)
        data.shopFlow = flowOf(sampleShopSnapshot())
        vm.refreshShop()
        assertEquals(2, contentOf(vm).shop?.itemsLeft)
    }

    @Test
    fun shopTileWithNoPricesSaysNoEstimateInsteadOfZero() {
        val data = FakeTodayDataSource()
        val none = PriceEstimate(cents = 0, basis = PriceEstimateBasis.NONE)
        val items = sampleShopSnapshot().list.items.map { it.copy(estimate = none) }
        data.shopFlow = flowOf(
            ShopSnapshot(
                sampleList(items = items),
                sampleEstimateResponse(totalCents = 0, items = items)
            )
        )
        val shop = contentOf(viewModel(data)).shop
        assertEquals(2, shop?.itemsLeft)
        assertNull(shop?.totalCents)
    }

    @Test
    fun initialsComeFromTheFirstAndLastNames() {
        val data = FakeTodayDataSource()
        data.meFlow = flowOf(
            content(SampleData.me.copy(profile = SampleData.profile.copy(displayName = "  mere te  aroha ")))
        )
        assertEquals("MA", contentOf(viewModel(data)).initials)
        data.meFlow = flowOf(content(SampleData.me.copy(profile = SampleData.profile.copy(displayName = null))))
        assertNull(contentOf(viewModel(data)).initials)
    }
}
