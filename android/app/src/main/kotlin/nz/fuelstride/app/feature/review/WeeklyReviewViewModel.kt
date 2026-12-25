package nz.fuelstride.app.feature.review

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

internal sealed interface WeeklyReviewUiState {
    data object Loading : WeeklyReviewUiState

    /** [isStale] while a saved copy is shown; [refreshFailed] once the server could not replace it. */
    data class Content(val review: WeeklyReview, val isStale: Boolean, val refreshFailed: Boolean = false) :
        WeeklyReviewUiState

    data object Empty : WeeklyReviewUiState

    data class Error(val kind: LoadErrorKind, val message: String?) : WeeklyReviewUiState
}

/** One finished week at a time, starting with the newest. */
internal class WeeklyReviewViewModel(private val gateway: ReviewGateway) : ViewModel() {
    private data class Shown(val weekStart: String?, val attempt: Int)

    private val shown = MutableStateFlow(Shown(weekStart = null, attempt = 0))
    private val _uiState = MutableStateFlow<WeeklyReviewUiState>(WeeklyReviewUiState.Loading)
    val uiState: StateFlow<WeeklyReviewUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            shown.collectLatest { (weekStart, _) ->
                _uiState.value = WeeklyReviewUiState.Loading
                gateway.review(weekStart).collect { update ->
                    _uiState.value = stateOf(update)
                    if (update is Loadable.Content) gateway.markOpened(update.data.weekStart)
                }
            }
        }
    }

    fun retry() {
        shown.value = shown.value.copy(attempt = shown.value.attempt + 1)
    }

    fun showPrevious() = show { it.previousWeekStart }

    fun showNext() = show { it.nextWeekStart }

    private fun show(week: (WeeklyReview) -> String?) {
        val review = (_uiState.value as? WeeklyReviewUiState.Content)?.review ?: return
        val weekStart = week(review) ?: return
        shown.value = Shown(weekStart, attempt = 0)
    }

    private fun stateOf(update: Loadable<WeeklyReview>): WeeklyReviewUiState = when (update) {
        Loadable.Loading -> WeeklyReviewUiState.Loading
        Loadable.Empty -> WeeklyReviewUiState.Empty
        is Loadable.Content -> WeeklyReviewUiState.Content(update.data, update.isStale, update.refreshFailed)
        is Loadable.Error -> WeeklyReviewUiState.Error(update.kind, update.message)
    }
}
