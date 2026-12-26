package nz.fuelstride.app.feature.review

import java.util.Locale
import kotlinx.coroutines.flow.flowOf
import nz.fuelstride.app.feature.train.MainDispatcherRule
import nz.fuelstride.core.model.ReviewFigure
import nz.fuelstride.core.model.ReviewGroceryBasis
import nz.fuelstride.core.model.ReviewUnit
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class WeeklyReviewViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private fun showing(vararg updates: Loadable<WeeklyReview>) = FakeReviewGateway(mapOf(null to flowOf(*updates)))

    @Test
    fun theNewestWeekShowsAndCountsAsOpened() {
        val gateway = FakeReviewGateway()
        val viewModel = WeeklyReviewViewModel(gateway)
        assertEquals(WeeklyReviewUiState.Content(ReviewSamples.great, isStale = false), viewModel.uiState.value)
        assertEquals(listOf("2026-12-14"), gateway.opened)
    }

    @Test
    fun earlierWeeksCanBeReadAndLeftAgain() {
        val gateway = FakeReviewGateway()
        val viewModel = WeeklyReviewViewModel(gateway)
        viewModel.showPrevious()
        assertEquals(
            WeeklyReviewUiState.Content(ReviewSamples.weekBefore, isStale = false),
            viewModel.uiState.value
        )
        // There is nothing before it.
        viewModel.showPrevious()
        viewModel.showNext()
        assertEquals(listOf(null, "2026-12-07", "2026-12-14"), gateway.asked)
    }

    @Test
    fun beforeTheFirstWeekEndsThereIsNoReview() {
        val gateway = showing(Loadable.Loading, Loadable.Empty)
        assertEquals(WeeklyReviewUiState.Empty, WeeklyReviewViewModel(gateway).uiState.value)
        assertTrue(gateway.opened.isEmpty())
    }

    @Test
    fun aFailureOffersToTryAgain() {
        val gateway = showing(Loadable.Error(LoadErrorKind.OFFLINE))
        val viewModel = WeeklyReviewViewModel(gateway)
        assertEquals(WeeklyReviewUiState.Error(LoadErrorKind.OFFLINE, null), viewModel.uiState.value)
        viewModel.retry()
        assertEquals(2, gateway.asked.size)
        assertTrue(gateway.opened.isEmpty())
    }

    @Test
    fun aSavedCopyShowsWhenTheServerCannotBeReached() {
        val gateway = showing(Loadable.Content(ReviewSamples.great, isStale = true, refreshFailed = true))
        assertEquals(
            WeeklyReviewUiState.Content(ReviewSamples.great, isStale = true, refreshFailed = true),
            WeeklyReviewViewModel(gateway).uiState.value
        )
    }

    @Test
    fun figuresAreFormattedInMetricAndWholeDollars() {
        fun text(value: Double, unit: ReviewUnit, outOf: Int? = null) = figureUi(ReviewFigure(value, unit, outOf)).text
        assertEquals("3 of 4", text(3.0, ReviewUnit.SESSIONS, 4))
        assertEquals("1 session", text(1.0, ReviewUnit.SESSIONS))
        assertEquals("+7%", text(7.0, ReviewUnit.PERCENT_CHANGE))
        assertEquals("−12%", text(-12.0, ReviewUnit.PERCENT_CHANGE))
        assertEquals("−0.3 kg", text(-0.3, ReviewUnit.KG_CHANGE))
        assertEquals("7 days", text(7.0, ReviewUnit.DAYS))
        assertEquals("$143", text(14_250.0, ReviewUnit.CENTS))
    }

    @Test
    fun theGroceriesTileSaysWhereItsNumberComesFrom() {
        val estimate = ReviewSamples.great
        val receipts = estimate.copy(groceries = estimate.groceries?.copy(basis = ReviewGroceryBasis.RECEIPTS))
        assertEquals("Groceries, estimate, about $143", reviewTiles(estimate).last().spoken)
        assertEquals("Groceries, receipts", reviewTiles(receipts).last().label)
    }

    @Test
    fun tilesHoldWhatTheFindingsHaveNotSaid() {
        assertEquals(
            listOf("Time", "Fitness", "Fatigue", "Weight", "Groceries, estimate"),
            reviewTiles(ReviewSamples.great).map { it.label }
        )
        // A week with nothing recorded shows no row of zeros.
        assertEquals(emptyList<ReviewTileUi>(), reviewTiles(ReviewSamples.quiet))
    }

    @Test
    fun figuresDoNotChangeWithThePhonesLanguage() {
        val before = Locale.getDefault()
        try {
            Locale.setDefault(Locale.GERMANY)
            assertEquals("+0.5 kg", figureUi(ReviewFigure(0.5, ReviewUnit.KG_CHANGE)).text)
        } finally {
            Locale.setDefault(before)
        }
    }
}
