package nz.fuelstride.app.feature.today

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeParseException
import java.util.Locale
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import nz.fuelstride.app.feature.train.errorMessage
import nz.fuelstride.app.feature.train.formatDateTime
import nz.fuelstride.app.feature.train.mealSlotLabel
import nz.fuelstride.app.feature.train.parseLocalDate
import nz.fuelstride.app.feature.train.workoutLocalDate
import nz.fuelstride.core.RefuelStage
import nz.fuelstride.core.isNoPlan
import nz.fuelstride.core.isTodayDone
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.DailySummary
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.NutritionTargets
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutParams
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.PriceEstimateBasis
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.Readiness
import nz.fuelstride.core.model.ReadinessDriver
import nz.fuelstride.core.model.ReadinessDriverKey
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.model.RefuelGuidance
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdatePlannedWorkoutBody
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.core.todayDayType
import nz.fuelstride.core.todayStatement

internal data class DriverUi(val key: ReadinessDriverKey, val label: String, val contribution: Double)

internal sealed interface ReadinessUi {
    /** [noReading] names the measures with nothing for today, which the score counts as average. */
    data class Ready(val score: Int, val drivers: List<DriverUi>, val noReading: List<String> = emptyList()) :
        ReadinessUi

    data class NotEnough(val missing: List<String>, val needsSevenDays: Boolean) : ReadinessUi
}

internal data class MealUi(val slot: MealSlot, val title: String, val servings: Double)

internal data class FuelUi(
    val targets: NutritionTargets?,
    val dayType: DayType?,
    val meals: List<MealUi>,
    val hasMealPlan: Boolean
)

internal data class TodayWorkoutUi(
    val planId: String?,
    val planned: PlannedWorkout?,
    val completed: Workout?,
    val completedToday: List<Workout>,
    val isSubmitting: Boolean,
    /** There is no active training plan: nothing today is a rest day. */
    val noPlan: Boolean = false
)

/** The current grocery list as the Shop tile shows it. */
internal data class TodayShopUi(val itemsLeft: Int, val totalCents: Long?)

/** The count and the total cover what is still to buy: unticked items only. */
private fun shopUi(snapshot: ShopSnapshot): TodayShopUi {
    val left = snapshot.list.items.filterNot { it.checked }.map { it.id }.toSet()
    val estimate = snapshot.estimate
    val hasPrices = estimate != null && estimate.items.any { it.estimate.basis != PriceEstimateBasis.NONE }
    return TodayShopUi(
        itemsLeft = left.size,
        totalCents = if (estimate != null && hasPrices) {
            estimate.items.filter { it.itemId in left }.sumOf { it.estimate.cents }
        } else {
            null
        }
    )
}

/** A figure beside the readiness gauge: [value] as shown and [spoken] as TalkBack says it. */
internal data class HeroStat(val label: String, val value: String, val spoken: String)

internal data class TodayContent(
    val date: LocalDate,
    val initials: String?,
    val statement: String,
    val dayType: DayType?,
    val shop: TodayShopUi?,
    val nextMeal: MealUi?,
    val energyUnit: EnergyUnit,
    val readiness: ReadinessUi,
    val workout: TodayWorkoutUi,
    val fuel: FuelUi,
    val waitingProposals: List<Proposal>,
    val lastSyncLabel: String,
    val notice: String?,
    val heroStats: List<HeroStat> = emptyList(),
    /** Today's training is done, planned or not. */
    val isDone: Boolean = false,
    /** What to eat after it, until the window passes or the person says they have eaten. */
    val refuel: RefuelUi? = null,
    /** Last week in review, until it is opened. */
    val review: TodayReviewUi? = null
)

internal sealed interface TodayUiState {
    data object Loading : TodayUiState

    data class Content(val data: TodayContent, val isStale: Boolean) : TodayUiState

    data object Empty : TodayUiState

    data class Error(val kind: LoadErrorKind, val message: String?) : TodayUiState
}

private data class TodayGroupA(
    val me: Loadable<MeResponse>,
    val daily: Loadable<DailyResponse>,
    val plan: Loadable<TrainingPlan>,
    val workouts: Loadable<WorkoutListResponse>,
    val targets: Loadable<NutritionTargetsResponse>
)

/** What never holds back the screen sits here beside the meal plan. */
private data class TodayMeals(
    val current: Loadable<MealPlan>,
    val next: MealPlan?,
    val refuel: RefuelGuidance?,
    val review: WeeklyReview?
)

private data class TodayGroupB(
    val mealPlan: Loadable<MealPlan>,
    val nextMealPlan: MealPlan?,
    val refuel: RefuelGuidance?,
    val review: WeeklyReview?,
    val recipes: Loadable<RecipeListResponse>,
    val proposals: Loadable<ProposalListResponse>,
    val connections: Loadable<ConnectionListResponse>
)

@Suppress("TooManyFunctions")
internal class TodayViewModel(
    private val data: TodayDataSource,
    private val zone: ZoneId = ZoneId.of("Pacific/Auckland"),
    private val today: () -> LocalDate = { LocalDate.now(zone) },
    private val hour: () -> Int = { LocalTime.now(zone).hour },
    private val now: () -> Instant = Instant::now
) : ViewModel() {
    private val reload = MutableStateFlow(0)
    private val me = MutableStateFlow<Loadable<MeResponse>>(Loadable.Loading)
    private val daily = MutableStateFlow<Loadable<DailyResponse>>(Loadable.Loading)
    private val activePlan = MutableStateFlow<Loadable<TrainingPlan>>(Loadable.Loading)
    private val workouts = MutableStateFlow<Loadable<WorkoutListResponse>>(Loadable.Loading)
    private val targets = MutableStateFlow<Loadable<NutritionTargetsResponse>>(Loadable.Loading)
    private val mealPlan = MutableStateFlow<Loadable<MealPlan>>(Loadable.Loading)

    // Next week's plan holds today's meals if this phone last heard from the server before Monday.
    // Like the shop, it never holds back the screen.
    private val nextMealPlan = MutableStateFlow<Loadable<MealPlan>>(Loadable.Loading)

    // Usually there is nothing to refuel after, so this never holds back the screen either.
    private val refuel = MutableStateFlow<Loadable<RefuelGuidance>>(Loadable.Loading)
    private val review = MutableStateFlow<Loadable<WeeklyReview>>(Loadable.Loading)

    // Bumped when only the clock or a mark kept on this phone has changed.
    private val recheck = MutableStateFlow(0)
    private val recipes = MutableStateFlow<Loadable<RecipeListResponse>>(Loadable.Loading)
    private val proposals = MutableStateFlow<Loadable<ProposalListResponse>>(Loadable.Loading)
    private val connections = MutableStateFlow<Loadable<ConnectionListResponse>>(Loadable.Loading)
    private val notice = MutableStateFlow<String?>(null)
    private val submittingWorkoutId = MutableStateFlow<String?>(null)

    // The Shop tile never holds back the screen: it says there is no list until one arrives.
    private val shop = MutableStateFlow<ShopSnapshot?>(null)
    private val shopReload = MutableStateFlow(0)

    // Sessions marked while offline: a quiet read must not undo them before they are sent.
    private val savedOffline = mutableMapOf<String, PlannedWorkoutStatus>()

    private val _uiState = MutableStateFlow<TodayUiState>(TodayUiState.Loading)
    val uiState: StateFlow<TodayUiState> = _uiState.asStateFlow()

    init {
        collectOnReload(me) { data.me() }
        collectOnReload(daily) { data.daily(today().toString()) }
        collectOnReload(activePlan) { data.activePlan() }
        collectOnReload(workouts) { data.workouts() }
        collectOnReload(targets) { data.targets(today().toString()) }
        collectOnReload(mealPlan) { data.currentMealPlan() }
        collectOnReload(nextMealPlan) { data.nextMealPlan() }
        collectOnReload(refuel) { data.refuel() }
        collectOnReload(review) { data.weeklyReview() }
        collectOnReload(recipes) { data.recipes() }
        collectOnReload(proposals) { data.proposals() }
        collectOnReload(connections) { data.connections() }
        viewModelScope.launch { data.planChanges().collect { refresh() } }
        viewModelScope.launch { data.healthUploads().collect { refreshTraining(afterFirstRead = true) } }
        viewModelScope.launch {
            // The card steps down by itself when its window passes while the screen is open.
            refuel.collectLatest { value ->
                val eatBy = value.contentOrNull()?.eatByInstant() ?: return@collectLatest
                delay(Duration.between(now(), eatBy).toMillis().coerceAtLeast(0))
                recheck.value += 1
            }
        }
        viewModelScope.launch {
            combine(reload, shopReload) { all, own -> all to own }
                .collectLatest { data.shop().collect { value -> shop.value = value } }
        }
        viewModelScope.launch {
            val groupA =
                combine(me, daily, activePlan, workouts, targets) {
                        meState,
                        dailyState,
                        plan,
                        workoutList,
                        targetState
                    ->
                    TodayGroupA(meState, dailyState, plan, workoutList, targetState)
                }
            val meals = combine(mealPlan, nextMealPlan, refuel, review, recheck) { current, next, guidance, week, _ ->
                TodayMeals(current, next.contentOrNull(), guidance.contentOrNull(), week.contentOrNull())
            }
            val groupB =
                combine(meals, recipes, proposals, connections) { plans, recipeList, proposalsState, connectionList ->
                    TodayGroupB(
                        plans.current,
                        plans.next,
                        plans.refuel,
                        plans.review,
                        recipeList,
                        proposalsState,
                        connectionList
                    )
                }
            combine(groupA, groupB, notice, submittingWorkoutId, shop) { a, b, noticeValue, submitting, list ->
                buildState(a, b, noticeValue, submitting, list)
            }.collect { _uiState.value = it }
        }
    }

    fun refresh() {
        reload.value += 1
    }

    /** Reads the grocery list again, so ticks made in Shop show when the person comes back. */
    fun refreshShop() {
        shopReload.value += 1
    }

    /**
     * Reads what a new workout changes again, without the loading state: after a health sync, and
     * when the person comes back to the app, as Garmin and Strava workouts reach the server first.
     */
    fun refreshTraining() = refreshTraining(afterFirstRead = false)

    private fun refreshTraining(afterFirstRead: Boolean) {
        readAgain(workouts, afterFirstRead) { data.workouts() }
        readAgain(refuel, afterFirstRead) { data.refuel() }
        readAgain(review, afterFirstRead) { data.weeklyReview() }
        readAgain(activePlan, afterFirstRead) { data.activePlan().map(::keepSavedOffline) }
        readAgain(daily, afterFirstRead) { data.daily(today().toString()) }
    }

    /** The person has eaten: the refuel card steps down and stays down for this workout. */
    fun markRefuelEaten() {
        data.markRefuelEaten(now())
        recheck.value += 1
    }

    /** The review may have been opened since, which takes its card away. */
    fun recheckReview() {
        recheck.value += 1
    }

    fun dismissNotice() {
        notice.value = null
    }

    fun markDone(workoutId: String) = updateWorkout(workoutId, PlannedWorkoutStatus.DONE)

    fun skipWorkout(workoutId: String) = updateWorkout(workoutId, PlannedWorkoutStatus.SKIPPED)

    private fun updateWorkout(workoutId: String, status: PlannedWorkoutStatus) {
        val content = (_uiState.value as? TodayUiState.Content)?.data ?: return
        val planId = content.workout.planId ?: return
        viewModelScope.launch {
            submittingWorkoutId.value = workoutId
            val request = UpdatePlannedWorkoutRequest(
                params = PlannedWorkoutParams(id = planId, workoutId = workoutId),
                body = UpdatePlannedWorkoutBody(status = status)
            )
            when (val result = data.updatePlannedWorkout(request)) {
                is ApiResult.Success -> {
                    applyPlanUpdate(workoutId) { result.data }
                    notice.value = if (status == PlannedWorkoutStatus.DONE) {
                        "Workout marked done."
                    } else {
                        "Workout skipped."
                    }
                }

                is ApiResult.Offline -> {
                    savedOffline[workoutId] = status
                    applyPlanUpdate(workoutId) { existing -> existing.copy(status = status) }
                    notice.value = "Saved offline. It will sync when you're back online."
                }

                is ApiResult.Error -> {
                    notice.value = errorMessage(result.code, result.message)
                }
            }
            submittingWorkoutId.value = null
        }
    }

    private fun applyPlanUpdate(workoutId: String, transform: (PlannedWorkout) -> PlannedWorkout) {
        val current = activePlan.value
        if (current !is Loadable.Content) return
        val plan = current.data
        val updated = plan.copy(
            weeks = plan.weeks.map { week ->
                week.copy(
                    days = week.days.map { day ->
                        if (day.id == workoutId) transform(day) else day
                    }
                )
            }
        )
        activePlan.value = Loadable.Content(updated, isStale = current.isStale)
    }

    private fun keepSavedOffline(value: Loadable<TrainingPlan>): Loadable<TrainingPlan> {
        val content = value as? Loadable.Content ?: return value
        val weeks = content.data.weeks.map { week ->
            week.copy(days = week.days.map { it.copy(status = savedOffline[it.id] ?: it.status) })
        }
        return content.copy(data = content.data.copy(weeks = weeks))
    }

    /**
     * Reads [source] again behind what is on screen, which stays until there is an answer. During
     * the first read this does nothing, or with [afterFirstRead] waits for it: that read may have
     * asked before a sync's workouts arrived.
     */
    private fun <T> readAgain(
        target: MutableStateFlow<Loadable<T>>,
        afterFirstRead: Boolean,
        source: () -> Flow<Loadable<T>>
    ) {
        if (target.value is Loadable.Loading && !afterFirstRead) return
        viewModelScope.launch {
            target.first { it !is Loadable.Loading }
            source().collect { value ->
                val isAnswer = value is Loadable.Empty || (value is Loadable.Content && !value.isStale)
                if (isAnswer) target.value = value
            }
        }
    }

    private fun <T> collectOnReload(target: MutableStateFlow<Loadable<T>>, source: () -> Flow<Loadable<T>>) {
        viewModelScope.launch {
            reload.collectLatest {
                target.value = Loadable.Loading
                source().collect { value -> target.value = value }
            }
        }
    }

    @Suppress("LongMethod", "CyclomaticComplexMethod", "ReturnCount")
    private fun buildState(
        a: TodayGroupA,
        b: TodayGroupB,
        noticeValue: String?,
        submitting: String?,
        shopSnapshot: ShopSnapshot?
    ): TodayUiState {
        val all: List<Loadable<*>> = listOf(
            a.me, a.daily, a.plan, a.workouts, a.targets,
            b.mealPlan, b.recipes, b.proposals, b.connections
        )
        if (all.any { it is Loadable.Loading }) return TodayUiState.Loading
        if (all.none { it is Loadable.Content }) {
            val errors = all.filterIsInstance<Loadable.Error>()
            val error = errors.firstOrNull { it.kind == LoadErrorKind.API } ?: errors.firstOrNull()
            return TodayUiState.Error(
                kind = error?.kind ?: LoadErrorKind.API,
                message = error?.message
            )
        }
        val isStale = all.any { it is Loadable.Content<*> && it.isStale }
        val date = today()
        val dateKey = date.toString()
        val meResponse = a.me.contentOrNull()
        val dailyResponse = a.daily.contentOrNull()
        val plan = a.plan.contentOrNull()
        val workoutList = a.workouts.contentOrNull()
        val targetsResponse = a.targets.contentOrNull()
        val mealPlanValue = b.mealPlan.contentOrNull()
        val recipeList = b.recipes.contentOrNull()
        val proposalList = b.proposals.contentOrNull()
        val connectionList = b.connections.contentOrNull()

        val daySummary = dailyResponse?.days?.firstOrNull { it.date == dateKey }
        val plannedToday = plan?.weeks?.flatMap { it.days }?.filter { it.date == dateKey }.orEmpty()
        // Of two sessions in a day, the one still to do, as on iOS.
        val plannedWorkout = plannedToday.firstOrNull { it.status == PlannedWorkoutStatus.PLANNED }
            ?: plannedToday.firstOrNull()
        val completedToday = workoutList?.items?.filter { workoutLocalDate(it, zone) == date }.orEmpty()
        val matchedWorkout = plannedWorkout?.completedWorkoutId?.let { id ->
            workoutList?.items?.firstOrNull { it.id == id }
        } ?: if (plannedWorkout?.status == PlannedWorkoutStatus.DONE) {
            completedToday.firstOrNull { it.sport == plannedWorkout.sport }
        } else {
            null
        }
        val todayTargets = targetsResponse?.targets?.firstOrNull { it.date == dateKey }
        val mealDay = listOfNotNull(mealPlanValue, b.nextMealPlan)
            .flatMap { it.days }
            // Where two weeks share a day, the later one has taken over.
            .lastOrNull { it.date == dateKey }
        val recipeTitles = recipeList?.items?.associate { it.id to it.title }.orEmpty()
        val meals = mealDay?.meals?.map { meal ->
            MealUi(
                slot = meal.slot,
                title = recipeTitles[meal.recipeId] ?: "Recipe",
                servings = meal.servings
            )
        }.orEmpty()
        val waiting = proposalList?.items?.filter { it.status == ProposalStatus.PENDING }.orEmpty()
        val refuelCard = refuelUi(b.refuel, now(), data.refuelEatenAt(), zone)
        val reviewCard = todayReviewUi(b.review, data.openedReviewWeek(), date)
        val hasAnyData =
            refuelCard != null || reviewCard != null || daySummary != null || plannedWorkout != null ||
                completedToday.isNotEmpty() ||
                todayTargets != null || mealDay != null || waiting.isNotEmpty()
        if (!hasAnyData) return TodayUiState.Empty
        val dayType = todayDayType(todayTargets?.dayType, plannedWorkout, plan != null)
        val readinessUi = readiness(daySummary)
        val isDone = isTodayDone(plannedToday, completedToday.isNotEmpty())
        val content = TodayContent(
            date = date,
            initials = initials(meResponse?.profile?.displayName),
            statement = todayStatement(
                doneToday = isDone,
                dayType = dayType,
                hasPlan = plan != null,
                readiness = (readinessUi as? ReadinessUi.Ready)?.score,
                refuel = when {
                    refuelCard == null -> RefuelStage.NONE
                    refuelCard.amounts == null -> RefuelStage.NEXT_MEAL
                    else -> RefuelStage.AMOUNTS
                }
            ),
            dayType = dayType,
            shop = shopSnapshot?.let(::shopUi),
            nextMeal = nextMeal(meals, hour()),
            energyUnit = meResponse?.profile?.energyUnit ?: EnergyUnit.KJ,
            readiness = readinessUi,
            workout = TodayWorkoutUi(
                planId = plan?.id,
                planned = plannedWorkout,
                completed = matchedWorkout,
                completedToday = completedToday,
                isSubmitting = plannedWorkout != null && submitting == plannedWorkout.id,
                noPlan = a.plan.isNoPlan()
            ),
            fuel = FuelUi(
                targets = todayTargets,
                dayType = todayTargets?.dayType,
                meals = meals,
                hasMealPlan = mealPlanValue != null
            ),
            waitingProposals = waiting,
            lastSyncLabel = lastSyncLabel(connectionList),
            notice = noticeValue,
            heroStats = heroStats(daySummary, dailyResponse?.days.orEmpty()),
            isDone = isDone,
            refuel = refuelCard,
            review = reviewCard
        )
        return TodayUiState.Content(content, isStale)
    }

    /** Last night's sleep and today's HRV against its recent mean; each left out without data. */
    private fun heroStats(day: DailySummary?, history: List<DailySummary>): List<HeroStat> = listOfNotNull(
        day?.sleepS?.let(::sleepStat),
        day?.hrvMs?.let { hrv ->
            hrvStat(hrv, history.filter { it.date < day.date }.mapNotNull { it.hrvMs })
        }
    )

    private fun sleepStat(seconds: Double): HeroStat {
        val minutes = (seconds / SECONDS_PER_MINUTE).roundToInt()
        val hours = minutes / MINUTES_PER_HOUR
        val rest = minutes % MINUTES_PER_HOUR
        return HeroStat(
            label = "Sleep",
            value = "$hours h ${rest.toString().padStart(2, '0')}",
            spoken = "Sleep $hours hours $rest minutes."
        )
    }

    private fun hrvStat(today: Double, earlier: List<Double>): HeroStat {
        if (earlier.isEmpty()) {
            val value = today.roundToInt()
            return HeroStat("HRV", "$value ms", "HRV $value milliseconds.")
        }
        val change = (today - earlier.average()).roundToInt()
        val spoken = when {
            change > 0 -> "HRV $change milliseconds above your recent average."
            change < 0 -> "HRV ${-change} milliseconds below your recent average."
            else -> "HRV the same as your recent average."
        }
        return HeroStat("HRV", if (change > 0) "+$change ms" else "$change ms", spoken)
    }

    private fun readiness(day: DailySummary?): ReadinessUi = when (val value = day?.readiness) {
        is Readiness.Ok -> ReadinessUi.Ready(
            score = value.score,
            noReading = missingReadings(day),
            drivers = value.drivers.map { driver ->
                DriverUi(driver.key, label = driverLabel(driver), contribution = driver.contribution)
            }
        )

        is Readiness.InsufficientData, null -> {
            val missing = if (day == null) {
                listOf("sleep", "HRV", "resting heart rate", "recent load")
            } else {
                missingReadings(day)
            }
            ReadinessUi.NotEnough(missing = missing, needsSevenDays = missing.isEmpty())
        }
    }

    private fun missingReadings(day: DailySummary): List<String> = buildList {
        if (day.sleepS == null) add("sleep")
        if (day.hrvMs == null) add("HRV")
        if (day.restingHr == null) add("resting heart rate")
    }

    private fun driverLabel(driver: ReadinessDriver): String = when (driver.key) {
        ReadinessDriverKey.HRV -> "HRV"
        ReadinessDriverKey.RESTING_HR -> "Resting heart rate"
        ReadinessDriverKey.SLEEP -> "Sleep"
        ReadinessDriverKey.LOAD -> "Recent load"
    }

    private fun initials(displayName: String?): String? {
        val words = displayName.orEmpty().split(' ').filter { it.isNotBlank() }
        if (words.isEmpty()) return null
        val ends = if (words.size == 1) words else listOf(words.first(), words.last())
        return ends.joinToString("") { it.take(1) }.uppercase(Locale.ROOT)
    }

    /** The first meal of the day whose usual time has not passed at [hour]. */
    private fun nextMeal(meals: List<MealUi>, hour: Int): MealUi? =
        meals.filter { hour < mealEndHour(it.slot) }.minByOrNull { mealEndHour(it.slot) }

    private fun mealEndHour(slot: MealSlot): Int = when (slot) {
        MealSlot.BREAKFAST -> BREAKFAST_END_HOUR
        MealSlot.LUNCH -> LUNCH_END_HOUR
        MealSlot.SNACK -> SNACK_END_HOUR
        MealSlot.DINNER -> DINNER_END_HOUR
    }

    private fun lastSyncLabel(connectionList: ConnectionListResponse?): String {
        val timestamps = connectionList?.items?.mapNotNull { it.lastSyncedAt }.orEmpty()
        val latest = timestamps.maxByOrNull { instantSortKey(it) }
        return if (latest == null) "Not synced yet" else "Last synced ${formatDateTime(latest, zone)}"
    }

    private fun instantSortKey(value: String): Long = try {
        Instant.parse(value).toEpochMilli()
    } catch (e: DateTimeParseException) {
        parseLocalDate(value.take(ISO_DATE_LENGTH))?.atStartOfDay(zone)?.toInstant()?.toEpochMilli() ?: 0L
    }

    private fun <T> Loadable<T>.contentOrNull(): T? = (this as? Loadable.Content)?.data

    private companion object {
        private const val BREAKFAST_END_HOUR: Int = 10
        private const val LUNCH_END_HOUR: Int = 14
        private const val SNACK_END_HOUR: Int = 17
        private const val DINNER_END_HOUR: Int = 21
        private const val ISO_DATE_LENGTH: Int = 10
        private const val SECONDS_PER_MINUTE: Int = 60
        private const val MINUTES_PER_HOUR: Int = 60
    }
}
