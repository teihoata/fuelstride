package nz.fuelstride.app.feature.fuel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.LocalDate
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.last
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.JobStatus
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalKind
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.design.Aisle

private const val DEFAULT_PREFERENCES_ERROR = "Could not load your preferences. Try again."
private const val NO_PROPOSAL_MESSAGE = "No meal plan proposal was ready. Try again."
private const val OFFLINE_GENERATE_MESSAGE = "You're offline. Connect to the internet to generate a week."
private const val TIMEOUT_MESSAGE = "Generating your week took too long. Try again."
private const val FAILED_GENERATE_MESSAGE = "The week could not be generated. Try again."
private const val POLL_INTERVAL_MS = 1_500L
private const val MAX_POLLS = 60

internal sealed interface GenerateWeekUiState {
    data object LoadingPreferences : GenerateWeekUiState
    data object Empty : GenerateWeekUiState
    data object Offline : GenerateWeekUiState
    data class Error(val message: String) : GenerateWeekUiState
    data class Preferences(val summary: PreferencesSummary, val weekStart: String, val weekEnd: String) :
        GenerateWeekUiState

    data class Generating(val weekStart: String) : GenerateWeekUiState
    data class Review(
        val proposal: Proposal,
        val plan: MealPlan?,
        val weekStart: String,
        val recipeTitles: Map<String, String>,
        val recipeAisles: Map<String, List<Aisle>> = emptyMap(),
        val submitting: Boolean = false,
        val errorMessage: String? = null
    ) : GenerateWeekUiState

    data class Accepted(val planId: String?, val savedOffline: Boolean = false) : GenerateWeekUiState
    data object Rejected : GenerateWeekUiState
    data class Failed(val message: String, val offline: Boolean = false, val aiUnavailable: Boolean = false) :
        GenerateWeekUiState
}

@Suppress("TooManyFunctions")
internal class GenerateWeekViewModel(
    private val repository: FuelRepository,
    private val today: () -> LocalDate = { LocalDate.now(NewZealandZone) }
) : ViewModel() {
    private val _state = MutableStateFlow<GenerateWeekUiState>(GenerateWeekUiState.LoadingPreferences)
    val state: StateFlow<GenerateWeekUiState> = _state.asStateFlow()

    private val weekStart: String = mondayOf(today()).toString()
    private var profileJob: Job? = null
    private var generationJob: Job? = null

    init {
        loadPreferences()
    }

    fun retryLoading() {
        loadPreferences()
    }

    fun generate() {
        if (generationJob?.isActive == true) return
        val start = weekStart
        _state.value = GenerateWeekUiState.Generating(start)
        generationJob = viewModelScope.launch { runGeneration(start) }
    }

    fun cancelGeneration() {
        generationJob?.cancel()
        generationJob = null
        loadPreferences()
    }

    fun retry() {
        when (val current = _state.value) {
            is GenerateWeekUiState.Failed -> generate()
            GenerateWeekUiState.Offline, is GenerateWeekUiState.Error -> loadPreferences()
            else -> Unit
        }
    }

    fun startAgain() {
        loadPreferences()
    }

    fun accept() {
        val review = _state.value as? GenerateWeekUiState.Review ?: return
        if (review.submitting) return
        _state.value = review.copy(submitting = true, errorMessage = null)
        viewModelScope.launch {
            when (val result = repository.acceptProposal(review.proposal.id)) {
                is ApiResult.Success -> _state.value = GenerateWeekUiState.Accepted(review.plan?.id)

                is ApiResult.Offline -> _state.value = GenerateWeekUiState.Accepted(
                    planId = review.plan?.id,
                    savedOffline = true
                )

                is ApiResult.Error -> updateReviewError(result.message)
            }
        }
    }

    fun reject() {
        val review = _state.value as? GenerateWeekUiState.Review ?: return
        if (review.submitting) return
        _state.value = review.copy(submitting = true, errorMessage = null)
        viewModelScope.launch {
            when (val result = repository.rejectProposal(review.proposal.id)) {
                is ApiResult.Success, is ApiResult.Offline -> _state.value = GenerateWeekUiState.Rejected
                is ApiResult.Error -> updateReviewError(result.message)
            }
        }
    }

    private fun updateReviewError(message: String) {
        val current = _state.value as? GenerateWeekUiState.Review ?: return
        _state.value = current.copy(submitting = false, errorMessage = message)
    }

    private fun loadPreferences() {
        profileJob?.cancel()
        _state.value = GenerateWeekUiState.LoadingPreferences
        profileJob = viewModelScope.launch {
            repository.profile().collect { loadable ->
                if (_state.value !is GenerateWeekUiState.LoadingPreferences) return@collect
                _state.value = mapPreferences(loadable)
            }
        }
    }

    private fun mapPreferences(loadable: Loadable<MeResponse>): GenerateWeekUiState = when (loadable) {
        Loadable.Loading -> GenerateWeekUiState.LoadingPreferences

        Loadable.Empty -> GenerateWeekUiState.Empty

        is Loadable.Error -> if (loadable.kind == LoadErrorKind.OFFLINE) {
            GenerateWeekUiState.Offline
        } else {
            GenerateWeekUiState.Error(loadable.message ?: DEFAULT_PREFERENCES_ERROR)
        }

        is Loadable.Content -> GenerateWeekUiState.Preferences(
            summary = preferencesSummary(loadable.data.profile.dietary, loadable.data.profile.householdSize),
            weekStart = weekStart,
            weekEnd = weekEnd(weekStart)
        )
    }

    @Suppress("ReturnCount")
    private suspend fun runGeneration(start: String) {
        val jobId = when (val accepted = repository.generateMealPlan(start)) {
            is ApiResult.Success -> accepted.data.jobId

            is ApiResult.Offline -> {
                _state.value = GenerateWeekUiState.Failed(OFFLINE_GENERATE_MESSAGE, offline = true)
                return
            }

            is ApiResult.Error -> {
                _state.value = GenerateWeekUiState.Failed(
                    message = accepted.message,
                    aiUnavailable = accepted.code == ErrorCode.FEATURE_UNAVAILABLE
                )
                return
            }
        }
        repeat(MAX_POLLS) {
            when (val status = repository.job(jobId)) {
                is ApiResult.Success -> when (status.data.status) {
                    JobStatus.SUCCEEDED -> {
                        loadProposal(start)
                        return
                    }

                    JobStatus.FAILED -> {
                        val error = status.data.error
                        _state.value = GenerateWeekUiState.Failed(
                            message = error?.message ?: FAILED_GENERATE_MESSAGE,
                            aiUnavailable = error?.code == ErrorCode.FEATURE_UNAVAILABLE
                        )
                        return
                    }

                    JobStatus.QUEUED, JobStatus.RUNNING -> delay(POLL_INTERVAL_MS)
                }

                is ApiResult.Offline -> {
                    _state.value = GenerateWeekUiState.Failed(OFFLINE_GENERATE_MESSAGE, offline = true)
                    return
                }

                is ApiResult.Error -> {
                    _state.value = GenerateWeekUiState.Failed(
                        message = status.message,
                        aiUnavailable = status.code == ErrorCode.FEATURE_UNAVAILABLE
                    )
                    return
                }
            }
        }
        _state.value = GenerateWeekUiState.Failed(TIMEOUT_MESSAGE)
    }

    private suspend fun loadProposal(start: String) {
        when (val result = repository.pendingMealPlanProposals().last()) {
            Loadable.Loading, Loadable.Empty -> {
                _state.value = GenerateWeekUiState.Failed(NO_PROPOSAL_MESSAGE)
            }

            is Loadable.Error -> {
                _state.value = GenerateWeekUiState.Failed(
                    message = if (result.kind == LoadErrorKind.OFFLINE) {
                        OFFLINE_GENERATE_MESSAGE
                    } else {
                        result.message ?: NO_PROPOSAL_MESSAGE
                    },
                    offline = result.kind == LoadErrorKind.OFFLINE
                )
            }

            is Loadable.Content -> {
                val pending = result.data.items.filter {
                    it.kind == ProposalKind.MEAL_PLAN && it.status == ProposalStatus.PENDING
                }
                if (pending.isEmpty()) {
                    _state.value = GenerateWeekUiState.Failed(NO_PROPOSAL_MESSAGE)
                } else {
                    val decoded = pending.map { proposal -> proposal to decodeMealPlanPayload(proposal.payload) }
                    val (proposal, plan) = decoded.firstOrNull { (_, candidate) -> candidate?.weekStart == start }
                        ?: decoded.first()
                    val recipes = loadRecipes(plan)
                    _state.value = GenerateWeekUiState.Review(
                        proposal = proposal,
                        plan = plan,
                        weekStart = plan?.weekStart ?: start,
                        recipeTitles = recipes.mapValues { (_, recipe) -> recipe?.title ?: "Recipe" },
                        recipeAisles = recipes.mapValues { (_, recipe) -> recipe?.let(::coverAisles).orEmpty() }
                    )
                }
            }
        }
    }

    private suspend fun loadRecipes(plan: MealPlan?): Map<String, Recipe?> = coroutineScope {
        val ids = plan?.days?.flatMap { day -> day.meals }?.map { it.recipeId }?.distinct().orEmpty()
        ids.map { id ->
            async {
                val recipe = repository.recipe(id).last()
                id to (recipe as? Loadable.Content)?.data
            }
        }.awaitAll().toMap()
    }
}
