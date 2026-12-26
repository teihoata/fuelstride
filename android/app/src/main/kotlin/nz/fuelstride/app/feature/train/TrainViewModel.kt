package nz.fuelstride.app.feature.train

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.time.temporal.TemporalAdjusters
import java.util.Locale
import kotlin.math.roundToInt
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.decodeFromJsonElement
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FitnessTrendResponse
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalCurrentResponse
import nz.fuelstride.core.model.JobStatus
import nz.fuelstride.core.model.PlanWeek
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutParams
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.TrainingInsightsResponse
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdatePlannedWorkoutBody
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

internal data class WeekDayUi(
    val date: LocalDate,
    val dayLabel: String,
    val dateLabel: String,
    val hasWorkout: Boolean,
    val isComplete: Boolean,
    val isSelected: Boolean
)

internal data class WeeklyVolumePoint(val weekStart: LocalDate, val minutes: Int)

internal data class TrainContent(
    val today: LocalDate,
    val weekStart: LocalDate,
    val selectedDate: LocalDate,
    val weekDays: List<WeekDayUi>,
    val selectedDayWorkouts: List<PlannedWorkout>,
    val weekWorkouts: List<PlannedWorkout>,
    val plan: TrainingPlan?,
    val planWeek: PlanWeek?,
    val goal: Goal?,
    val workouts: List<Workout>,
    val insights: TrainingInsightsResponse?,
    val weeklyVolume: List<WeeklyVolumePoint>,
    val pendingProposal: Proposal?,
    val notice: String?,
    val submittingWorkoutId: String? = null,
    /** The move just made, offered for undo on the session's card. */
    val moved: MovedUi? = null,
    /** The last six weeks of fitness, fatigue and form. */
    val fitness: Loadable<FitnessTrendResponse> = Loadable.Loading,
    /** The last year of daily summaries, for weight, sleep and HRV. */
    val daily: Loadable<DailyResponse> = Loadable.Loading
)

/** A session just moved from [from]; [to] is where it is now. */
internal data class MovedUi(
    val workoutId: String,
    val from: LocalDate,
    val to: LocalDate,
    val isUndoing: Boolean = false
)

/** The day picker for moving one session, which is on [date]. */
internal sealed interface MoveUi {
    data object Closed : MoveUi

    data class Loading(val workout: PlannedWorkout) : MoveUi

    data class Choose(
        val workout: PlannedWorkout,
        val dates: List<LocalDate>,
        /** Why there is no day to pick. */
        val unavailable: String? = null,
        val movingTo: LocalDate? = null,
        val error: String? = null
    ) : MoveUi

    data class Failed(val workout: PlannedWorkout, val message: String) : MoveUi
}

internal sealed interface TrainUiState {
    data object Loading : TrainUiState

    data class Content(
        val data: TrainContent,
        val isStale: Boolean,
        val refreshFailed: Boolean = false,
        val hasNoTraining: Boolean = false
    ) : TrainUiState

    data object Empty : TrainUiState

    data class Error(val kind: LoadErrorKind, val message: String?) : TrainUiState
}

internal sealed interface PlanFlowUi {
    data object Idle : PlanFlowUi
    data object NoGoal : PlanFlowUi
    data class GoalSummary(val goal: Goal, val hasActivePlan: Boolean) : PlanFlowUi
    data class Progress(val jobId: String?, val status: JobStatus?, val message: String) : PlanFlowUi
    data class Review(
        val proposal: Proposal,
        val plan: TrainingPlan?,
        val isSubmitting: Boolean = false,
        val errorMessage: String? = null
    ) : PlanFlowUi

    data class Failed(
        val message: String,
        val goal: Goal?,
        val offline: Boolean = false,
        val aiUnavailable: Boolean = false
    ) : PlanFlowUi
}

@Suppress("TooManyFunctions", "LargeClass")
internal class TrainViewModel(
    private val data: TrainDataSource,
    private val zone: ZoneId = ZoneId.of("Pacific/Auckland"),
    private val today: () -> LocalDate = { LocalDate.now(zone) },
    private val pollIntervalMillis: Long = DEFAULT_POLL_INTERVAL_MS
) : ViewModel() {
    private val reload = MutableStateFlow(0)
    private val goals = MutableStateFlow<Loadable<GoalCurrentResponse>>(Loadable.Loading)
    private val activePlan = MutableStateFlow<Loadable<TrainingPlan>>(Loadable.Loading)
    private val workouts = MutableStateFlow<Loadable<WorkoutListResponse>>(Loadable.Loading)
    private val insights = MutableStateFlow<Loadable<TrainingInsightsResponse>>(Loadable.Loading)
    private val proposals = MutableStateFlow<Loadable<ProposalListResponse>>(Loadable.Loading)
    private val fitness = MutableStateFlow<Loadable<FitnessTrendResponse>>(Loadable.Loading)
    private val daily = MutableStateFlow<Loadable<DailyResponse>>(Loadable.Loading)
    private val selectedWeekStart = MutableStateFlow(mondayOf(today()))
    private val selectedDate = MutableStateFlow(today())
    private val notice = MutableStateFlow<String?>(null)
    private val submittingWorkoutId = MutableStateFlow<String?>(null)

    private val _uiState = MutableStateFlow<TrainUiState>(TrainUiState.Loading)
    val uiState: StateFlow<TrainUiState> = _uiState.asStateFlow()

    private val _planFlow = MutableStateFlow<PlanFlowUi>(PlanFlowUi.Idle)
    val planFlow: StateFlow<PlanFlowUi> = _planFlow.asStateFlow()

    private val moved = MutableStateFlow<MovedUi?>(null)

    private val _moveFlow = MutableStateFlow<MoveUi>(MoveUi.Closed)
    val moveFlow: StateFlow<MoveUi> = _moveFlow.asStateFlow()

    private var optionsJob: Job? = null
    private var generationJob: Job? = null
    private var isStoppingPlan = false

    init {
        collectOnReload(goals) { data.currentGoal() }
        collectOnReload(activePlan) { data.activePlan() }
        collectOnReload(workouts) { data.workouts() }
        collectOnReload(insights) { data.insights() }
        collectOnReload(proposals) { data.pendingProposals() }
        collectOnReload(fitness) { data.fitnessTrend(daysAgo(FITNESS_DAYS), today().toString()) }
        collectOnReload(daily) { data.daily(daysAgo(TrendRange.YEAR.days), today().toString()) }
        viewModelScope.launch {
            val loaded = combine(goals, activePlan, workouts, insights, proposals) { g, p, w, i, pr ->
                TrainSources(g, p, w, i, pr)
            }
            combine(
                loaded,
                selectedWeekStart,
                selectedDate,
                notice,
                submittingWorkoutId
            ) { sources, weekStart, date, noticeValue, submitting ->
                buildState(sources, weekStart, date, noticeValue).withSubmitting(submitting)
            }.combine(combine(fitness, daily, ::Pair)) { state, (fitnessValue, dailyValue) ->
                state.withTrends(fitnessValue, dailyValue)
            }.combine(moved) { state, movedValue -> state.withMoved(movedValue) }
                .collect { _uiState.value = it }
        }
    }

    /** The first date of the [days] ending today. */
    private fun daysAgo(days: Int): String = today().minusDays(days - 1L).toString()

    fun refresh() {
        reload.value += 1
    }

    /** Opens the day picker for a session and asks the server which days it may move to. */
    fun openMove(workoutId: String) {
        val plan = (activePlan.value as? Loadable.Content)?.data ?: return
        val workout = plan.weeks.flatMap { it.days }.firstOrNull { it.id == workoutId } ?: return
        notice.value = null
        moved.value = null
        _moveFlow.value = MoveUi.Loading(workout)
        optionsJob?.cancel()
        optionsJob = viewModelScope.launch {
            _moveFlow.value = when (val result = data.moveOptions(plan.id, workoutId)) {
                is ApiResult.Success -> MoveUi.Choose(
                    workout = workout,
                    dates = result.data.dates.mapNotNull(::parseLocalDate),
                    unavailable = result.data.message
                )

                is ApiResult.Offline -> MoveUi.Failed(workout, stillThere(workout, "no connection to Fuelstride"))

                is ApiResult.Error -> MoveUi.Failed(
                    workout,
                    stillThere(workout, errorMessage(result.code, result.message))
                )
            }
        }
    }

    fun closeMove() {
        if ((_moveFlow.value as? MoveUi.Choose)?.movingTo != null) return
        optionsJob?.cancel()
        _moveFlow.value = MoveUi.Closed
    }

    /** Moves the session in the picker. Unlike Done and Skip it is never saved for later. */
    @Suppress("ReturnCount")
    fun moveTo(date: LocalDate) {
        val state = _moveFlow.value as? MoveUi.Choose ?: return
        val plan = (activePlan.value as? Loadable.Content)?.data ?: return
        val from = parseLocalDate(state.workout.date) ?: return
        if (state.movingTo != null) return
        _moveFlow.value = state.copy(movingTo = date, error = null)
        viewModelScope.launch {
            when (val result = data.movePlannedWorkout(plan.id, state.workout.id, date.toString())) {
                is ApiResult.Success -> {
                    applyMove(result.data, date)
                    _moveFlow.value = MoveUi.Closed
                    if (result.data.status == PlannedWorkoutStatus.PLANNED) {
                        moved.value = MovedUi(state.workout.id, from, date)
                    } else {
                        notice.value = "Moved to today and marked done: today's training matches it."
                    }
                }

                is ApiResult.Offline ->
                    _moveFlow.value = state.copy(error = stillThere(state.workout, "no connection to Fuelstride"))

                is ApiResult.Error ->
                    _moveFlow.value =
                        state.copy(error = stillThere(state.workout, errorMessage(result.code, result.message)))
            }
        }
    }

    @Suppress("ReturnCount")
    fun undoMove() {
        val move = moved.value ?: return
        val plan = (activePlan.value as? Loadable.Content)?.data ?: return
        if (move.isUndoing) return
        notice.value = null
        moved.value = move.copy(isUndoing = true)
        viewModelScope.launch {
            val failure = when (val result = data.movePlannedWorkout(plan.id, move.workoutId, move.from.toString())) {
                is ApiResult.Success -> {
                    applyMove(result.data, move.from)
                    moved.value = null
                    null
                }

                is ApiResult.Offline -> "no connection to Fuelstride"

                is ApiResult.Error -> errorMessage(result.code, result.message)
            }
            if (failure != null) {
                moved.value = move
                notice.value = "Couldn't undo: ${failure.trimEnd('.')}. It's still on ${formatDay(move.to)}."
            }
        }
    }

    private fun stillThere(workout: PlannedWorkout, reason: String): String {
        val day = parseLocalDate(workout.date)?.let(::formatDay) ?: workout.date
        return "Couldn't move it: ${reason.trimEnd('.')}. It's still on $day."
    }

    /** Shows the moved session on its new day. */
    private fun applyMove(workout: PlannedWorkout, date: LocalDate) {
        replaceWorkout(workout.id) { workout }
        selectedWeekStart.value = mondayOf(date)
        selectedDate.value = date
    }

    private fun TrainUiState.withMoved(move: MovedUi?): TrainUiState =
        if (this is TrainUiState.Content) copy(data = data.copy(moved = move)) else this

    fun dismissNotice() {
        notice.value = null
    }

    fun markDone(workoutId: String) = updateWorkout(workoutId, PlannedWorkoutStatus.DONE)

    fun skipWorkout(workoutId: String) = updateWorkout(workoutId, PlannedWorkoutStatus.SKIPPED)

    /** Stops the active plan. Unlike Done and Skip it is never saved for later. */
    fun stopPlan() {
        val plan = (activePlan.value as? Loadable.Content)?.data ?: return
        if (isStoppingPlan) return
        isStoppingPlan = true
        notice.value = null
        viewModelScope.launch {
            when (val result = data.stopPlan(plan.id)) {
                is ApiResult.Success -> refresh()

                is ApiResult.Offline ->
                    notice.value = "Couldn't stop the plan: no connection to Fuelstride. Your plan is unchanged."

                is ApiResult.Error -> {
                    val reason = errorMessage(result.code, result.message).trimEnd('.')
                    notice.value = "Couldn't stop the plan: $reason. Your plan is unchanged."
                }
            }
            isStoppingPlan = false
        }
    }

    private fun updateWorkout(workoutId: String, status: PlannedWorkoutStatus) {
        val plan = (activePlan.value as? Loadable.Content)?.data ?: return
        if (submittingWorkoutId.value != null) return
        submittingWorkoutId.value = workoutId
        moved.value = null
        viewModelScope.launch {
            val request = UpdatePlannedWorkoutRequest(
                params = PlannedWorkoutParams(id = plan.id, workoutId = workoutId),
                body = UpdatePlannedWorkoutBody(status = status)
            )
            when (val result = data.updatePlannedWorkout(request)) {
                is ApiResult.Success -> {
                    replaceWorkout(workoutId) { result.data }
                    notice.value = if (status == PlannedWorkoutStatus.DONE) {
                        "Workout marked done."
                    } else {
                        "Workout skipped."
                    }
                }

                is ApiResult.Offline -> {
                    replaceWorkout(workoutId) { it.copy(status = status) }
                    notice.value = "Saved offline. It will sync when you're back online."
                }

                is ApiResult.Error -> notice.value = errorMessage(result.code, result.message)
            }
            submittingWorkoutId.value = null
        }
    }

    private fun replaceWorkout(workoutId: String, transform: (PlannedWorkout) -> PlannedWorkout) {
        val current = activePlan.value as? Loadable.Content ?: return
        val weeks = current.data.weeks.map { week ->
            week.copy(days = week.days.map { if (it.id == workoutId) transform(it) else it })
        }
        activePlan.value = current.copy(data = current.data.copy(weeks = weeks))
    }

    private fun TrainUiState.withSubmitting(workoutId: String?): TrainUiState =
        if (this is TrainUiState.Content) copy(data = data.copy(submittingWorkoutId = workoutId)) else this

    fun selectDay(date: LocalDate) {
        val start = selectedWeekStart.value
        val end = start.plusDays(DAYS_IN_WEEK - 1L)
        if (!date.isBefore(start) && !date.isAfter(end)) {
            if (date != selectedDate.value) moved.value = null
            selectedDate.value = date
        }
    }

    fun previousWeek() = shiftWeek(-1)

    fun nextWeek() = shiftWeek(1)

    private fun shiftWeek(deltaWeeks: Int) {
        moved.value = null
        val newStart = selectedWeekStart.value.plusWeeks(deltaWeeks.toLong())
        selectedWeekStart.value = newStart
        selectedDate.value = if (newStart == mondayOf(today())) today() else newStart
    }

    fun startGenerate() {
        val goal = currentGoal()
        val hasPlan = activePlan.value is Loadable.Content
        _planFlow.value = if (goal == null) PlanFlowUi.NoGoal else PlanFlowUi.GoalSummary(goal, hasPlan)
    }

    private fun currentGoal(): Goal? = (goals.value as? Loadable.Content)?.data?.goal

    /** A new plan asked for after changing the goal: waits for the new goal, then the usual flow. */
    fun generateForNewGoal() {
        goals.value = Loadable.Loading
        refresh()
        viewModelScope.launch {
            goals.first { it !is Loadable.Loading && !(it is Loadable.Content && it.isStale && !it.refreshFailed) }
            activePlan.first { it !is Loadable.Loading }
            startGenerate()
        }
    }

    fun confirmGenerate() {
        val state = _planFlow.value as? PlanFlowUi.GoalSummary ?: return
        generationJob?.cancel()
        _planFlow.value = PlanFlowUi.Progress(
            jobId = null,
            status = null,
            message = "Starting plan generation…"
        )
        generationJob = viewModelScope.launch { runGeneration(state.goal) }
    }

    fun backFromFlow() {
        val wasProgress = _planFlow.value is PlanFlowUi.Progress
        generationJob?.cancel()
        generationJob = null
        _planFlow.value = PlanFlowUi.Idle
        if (wasProgress) refresh()
    }

    fun retryGenerate() {
        val state = _planFlow.value as? PlanFlowUi.Failed ?: return
        val goal = state.goal
        val hasPlan = activePlan.value is Loadable.Content
        _planFlow.value = if (goal == null) PlanFlowUi.NoGoal else PlanFlowUi.GoalSummary(goal, hasPlan)
    }

    fun openProposal(proposalId: String) {
        val pending = (proposals.value as? Loadable.Content)?.data?.items
            ?.firstOrNull { it.id == proposalId && it.status == ProposalStatus.PENDING }
        if (pending == null) {
            notice.value = "That proposal is no longer waiting."
            return
        }
        val plan = decodeProposalPlan(pending)
        if (plan == null) {
            notice.value = "That proposal could not be read."
            return
        }
        _planFlow.value = PlanFlowUi.Review(pending, plan)
    }

    fun acceptProposal() = resolveProposal(accept = true)

    fun rejectProposal() = resolveProposal(accept = false)

    private fun resolveProposal(accept: Boolean) {
        val state = _planFlow.value as? PlanFlowUi.Review ?: return
        if (state.isSubmitting) return
        _planFlow.value = state.copy(isSubmitting = true, errorMessage = null)
        viewModelScope.launch {
            val result = if (accept) {
                data.acceptProposal(state.proposal.id)
            } else {
                data.rejectProposal(state.proposal.id)
            }
            when (result) {
                is ApiResult.Success -> {
                    _planFlow.value = PlanFlowUi.Idle
                    notice.value = if (accept) {
                        "Plan accepted. Your new plan is active."
                    } else {
                        "Plan rejected. Your current plan is unchanged."
                    }
                    refresh()
                }

                is ApiResult.Offline -> {
                    _planFlow.value = PlanFlowUi.Idle
                    notice.value = if (accept) {
                        "Plan acceptance saved offline. It will sync when you're back online."
                    } else {
                        "Plan rejection saved offline. It will sync when you're back online."
                    }
                    refresh()
                }

                is ApiResult.Error -> {
                    _planFlow.value = state.copy(
                        isSubmitting = false,
                        errorMessage = errorMessage(result.code, result.message)
                    )
                }
            }
        }
    }

    private suspend fun runGeneration(goal: Goal) {
        when (val result = data.generatePlan(goal.id)) {
            is ApiResult.Success -> pollJob(result.data.jobId, goal)

            is ApiResult.Error -> _planFlow.value = PlanFlowUi.Failed(
                message = errorMessage(result.code, result.message),
                goal = goal,
                aiUnavailable = result.code == ErrorCode.FEATURE_UNAVAILABLE
            )

            is ApiResult.Offline -> _planFlow.value = PlanFlowUi.Failed(
                message = OFFLINE_MESSAGE,
                goal = goal,
                offline = true
            )
        }
    }

    @Suppress("LongMethod", "ReturnCount")
    private suspend fun pollJob(jobId: String, goal: Goal) {
        _planFlow.value = PlanFlowUi.Progress(
            jobId = jobId,
            status = JobStatus.QUEUED,
            message = "Waiting to start…"
        )
        while (currentCoroutineContext().isActive) {
            when (val result = data.getJob(jobId)) {
                is ApiResult.Success -> {
                    val job = result.data
                    when (job.status) {
                        JobStatus.QUEUED -> {
                            _planFlow.value = PlanFlowUi.Progress(jobId, job.status, "Waiting to start…")
                            delay(pollIntervalMillis)
                        }

                        JobStatus.RUNNING -> {
                            _planFlow.value = PlanFlowUi.Progress(
                                jobId,
                                job.status,
                                "Building your plan from your goal and recent training…"
                            )
                            delay(pollIntervalMillis)
                        }

                        JobStatus.SUCCEEDED -> {
                            finishGeneration(jobId, goal)
                            return
                        }

                        JobStatus.FAILED -> {
                            val error = job.error
                            _planFlow.value = PlanFlowUi.Failed(
                                message = if (error != null) {
                                    errorMessage(error.code, error.message)
                                } else {
                                    "Plan generation failed. Try again."
                                },
                                goal = goal,
                                aiUnavailable = error?.code == ErrorCode.FEATURE_UNAVAILABLE
                            )
                            return
                        }
                    }
                }

                is ApiResult.Error -> {
                    _planFlow.value = PlanFlowUi.Failed(
                        message = errorMessage(result.code, result.message),
                        goal = goal,
                        aiUnavailable = result.code == ErrorCode.FEATURE_UNAVAILABLE
                    )
                    return
                }

                is ApiResult.Offline -> {
                    _planFlow.value = PlanFlowUi.Failed(
                        message = OFFLINE_MESSAGE,
                        goal = goal,
                        offline = true
                    )
                    return
                }
            }
        }
    }

    private suspend fun finishGeneration(jobId: String, goal: Goal) {
        _planFlow.value = PlanFlowUi.Progress(
            jobId = jobId,
            status = JobStatus.SUCCEEDED,
            message = "Preparing your proposal…"
        )
        when (val result = data.pendingTrainingPlanProposals()) {
            is ApiResult.Success -> {
                val proposals = result.data
                val proposal = selectNewestTrainingPlanProposal(proposals)
                if (proposal == null) {
                    val message = if (proposals.isEmpty()) {
                        "The plan finished but no proposal was waiting."
                    } else {
                        "The plan proposal could not be read."
                    }
                    _planFlow.value = PlanFlowUi.Failed(message = message, goal = goal)
                    return
                }
                val plan = decodeProposalPlan(proposal)
                _planFlow.value = if (plan == null) {
                    PlanFlowUi.Failed("The plan proposal could not be read.", goal)
                } else {
                    PlanFlowUi.Review(proposal, plan)
                }
            }

            is ApiResult.Error -> {
                _planFlow.value = PlanFlowUi.Failed(
                    message = errorMessage(result.code, result.message),
                    goal = goal,
                    aiUnavailable = result.code == ErrorCode.FEATURE_UNAVAILABLE
                )
            }

            is ApiResult.Offline -> {
                _planFlow.value = PlanFlowUi.Failed(
                    message = OFFLINE_MESSAGE,
                    goal = goal,
                    offline = true
                )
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
        sources: TrainSources,
        weekStart: LocalDate,
        date: LocalDate,
        noticeValue: String?
    ): TrainUiState {
        val all: List<Loadable<*>> = listOf(
            sources.goals,
            sources.plan,
            sources.workouts,
            sources.insights,
            sources.proposals
        )
        if (all.any { it is Loadable.Loading }) return TrainUiState.Loading
        if (all.none { it is Loadable.Content }) {
            val errors = all.filterIsInstance<Loadable.Error>()
            val error = errors.firstOrNull { it.kind == LoadErrorKind.API } ?: errors.firstOrNull()
            return TrainUiState.Error(
                kind = error?.kind ?: LoadErrorKind.API,
                message = error?.message
            )
        }
        val isStale = all.any { it is Loadable.Content<*> && it.isStale }
        val goal = sources.goals.contentOrNull()?.goal
        val plan = sources.plan.contentOrNull()
        val workoutList = sources.workouts.contentOrNull()?.items.orEmpty().sortedByDescending { it.startTime }
        val insightResponse = sources.insights.contentOrNull()
        val pendingProposal = sources.proposals.contentOrNull()?.items
            ?.firstOrNull { it.status == ProposalStatus.PENDING }
        val currentToday = today()
        val allPlanned = plan?.weeks?.flatMap { it.days }.orEmpty()
        val weekDates = (0 until DAYS_IN_WEEK).map { offset -> weekStart.plusDays(offset.toLong()) }
        val weekEnd = weekStart.plusDays(DAYS_IN_WEEK - 1L)
        val weekWorkouts = allPlanned.filter { planned ->
            parseLocalDate(planned.date)?.let { !it.isBefore(weekStart) && !it.isAfter(weekEnd) } == true
        }
        val selectedDayWorkouts = allPlanned.filter { it.date == date.toString() }
        val weekDays = weekDates.map { day ->
            val sessions = allPlanned.filter { parseLocalDate(it.date) == day }
            WeekDayUi(
                date = day,
                dayLabel = day.dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.forLanguageTag("en-NZ")),
                dateLabel = day.dayOfMonth.toString().padStart(2, '0'),
                hasWorkout = sessions.isNotEmpty(),
                isComplete = sessions.isNotEmpty() && sessions.any {
                    it.status == PlannedWorkoutStatus.DONE || it.completedWorkoutId != null
                },
                isSelected = day == date
            )
        }
        val hasInsights = insightResponse?.weeks?.isNotEmpty() == true
        val hasNoTraining = plan == null && workoutList.isEmpty() && !hasInsights && pendingProposal == null
        val content = TrainContent(
            today = currentToday,
            weekStart = weekStart,
            selectedDate = date,
            weekDays = weekDays,
            selectedDayWorkouts = selectedDayWorkouts,
            weekWorkouts = weekWorkouts,
            plan = plan,
            planWeek = plan?.let { planWeekFor(it, weekStart) },
            goal = goal,
            workouts = workoutList,
            insights = insightResponse,
            weeklyVolume = weeklyVolume(workoutList, currentToday, zone),
            pendingProposal = pendingProposal,
            notice = noticeValue
        )
        val refreshFailed = all.any { it is Loadable.Content<*> && it.refreshFailed }
        return TrainUiState.Content(content, isStale, refreshFailed, hasNoTraining)
    }

    private fun <T> Loadable<T>.contentOrNull(): T? = (this as? Loadable.Content)?.data

    private data class TrainSources(
        val goals: Loadable<GoalCurrentResponse>,
        val plan: Loadable<TrainingPlan>,
        val workouts: Loadable<WorkoutListResponse>,
        val insights: Loadable<TrainingInsightsResponse>,
        val proposals: Loadable<ProposalListResponse>
    )

    private companion object {
        private const val DEFAULT_POLL_INTERVAL_MS: Long = 1500L
        private const val DAYS_IN_WEEK: Int = 7
        private const val FITNESS_DAYS: Int = 42
    }
}

/**
 * Adds the trends to the screen. They load after the rest, so they never hold it back, except that
 * an account with no training is only empty once it is known to have no weight, sleep or HRV.
 */
private fun TrainUiState.withTrends(
    fitness: Loadable<FitnessTrendResponse>,
    daily: Loadable<DailyResponse>
): TrainUiState = when (this) {
    is TrainUiState.Content -> when {
        !hasNoTraining || daily.hasReadings() -> copy(
            data = data.copy(fitness = fitness, daily = daily),
            isStale = isStale || fitness.isStale() || daily.isStale(),
            refreshFailed = refreshFailed || fitness.refreshFailed() || daily.refreshFailed()
        )

        daily is Loadable.Loading -> TrainUiState.Loading

        else -> TrainUiState.Empty
    }

    else -> this
}

private fun Loadable<DailyResponse>.hasReadings(): Boolean = this is Loadable.Content &&
    data.days.any { day -> HealthMeasure.entries.any { it.value(day) != null } }

private fun Loadable<*>.isStale(): Boolean = this is Loadable.Content && isStale

private fun Loadable<*>.refreshFailed(): Boolean = this is Loadable.Content && refreshFailed

internal fun mondayOf(date: LocalDate): LocalDate = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))

@Suppress("ReturnCount", "MagicNumber")
internal fun planWeekFor(plan: TrainingPlan, weekStart: LocalDate): PlanWeek? {
    val weekEnd = weekStart.plusDays(6)
    val containing = plan.weeks.firstOrNull { week ->
        week.days.any { planned ->
            parseLocalDate(planned.date)?.let { !it.isBefore(weekStart) && !it.isAfter(weekEnd) } == true
        }
    }
    if (containing != null) return containing
    val planStart = parseLocalDate(plan.startDate)?.let(::mondayOf) ?: return null
    val index = ChronoUnit.WEEKS.between(planStart, weekStart).toInt() + 1
    return plan.weeks.firstOrNull { it.index == index } ?: plan.weeks.getOrNull(index - 1)
}

@Suppress("ReturnCount")
internal fun weeklyVolume(
    workouts: List<Workout>,
    today: LocalDate,
    zone: ZoneId,
    weeks: Int = 8
): List<WeeklyVolumePoint> {
    if (workouts.isEmpty() || weeks <= 0) return emptyList()
    val currentMonday = mondayOf(today)
    val firstMonday = currentMonday.minusWeeks((weeks - 1).toLong())
    val totals = mutableMapOf<LocalDate, Double>()
    workouts.forEach { workout ->
        val day = workoutLocalDate(workout, zone) ?: return@forEach
        val monday = mondayOf(day)
        if (!monday.isBefore(firstMonday) && !monday.isAfter(currentMonday)) {
            totals[monday] = (totals[monday] ?: 0.0) + workout.durationS / SECONDS_PER_MINUTE
        }
    }
    if (totals.isEmpty()) return emptyList()
    return (0 until weeks).map { weekIndex ->
        val monday = firstMonday.plusWeeks(weekIndex.toLong())
        WeeklyVolumePoint(monday, (totals[monday] ?: 0.0).roundToInt())
    }
}

private const val SECONDS_PER_MINUTE: Double = 60.0

@Suppress("SwallowedException")
internal fun decodeProposalPlan(proposal: Proposal): TrainingPlan? = try {
    FuelstrideJson.decodeFromJsonElement(TrainingPlan.serializer(), proposal.payload)
} catch (e: SerializationException) {
    null
} catch (e: IllegalArgumentException) {
    null
}

/**
 * Picks the newest readable training-plan proposal, independent of the order the API returns.
 * The job that just finished writes the latest [TrainingPlan.generatedBy] time; the proposal id
 * breaks ties so two proposals with the same timestamp still resolve deterministically.
 */
internal fun selectNewestTrainingPlanProposal(proposals: List<Proposal>): Proposal? =
    proposals.mapNotNull { proposal -> decodeProposalPlan(proposal)?.let { plan -> proposal to plan } }
        .maxWithOrNull(
            compareBy<Pair<Proposal, TrainingPlan>> { it.second.generatedBy.at }
                .thenBy { it.first.id }
        )
        ?.first
