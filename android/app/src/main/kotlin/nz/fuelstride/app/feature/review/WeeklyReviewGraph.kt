package nz.fuelstride.app.feature.review

import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.navigation.Routes

/** The weekly review, reached from Today while it is new and from Train at any time. */
internal fun NavGraphBuilder.weeklyReviewGraph(
    onBack: () -> Unit,
    onPlanMeals: () -> Unit,
    onAskCoach: (message: String?) -> Unit
) {
    composable(Routes.WEEKLY_REVIEW) {
        val gateway = (LocalContext.current.applicationContext as FuelstrideApplication).container.reviewGateway
        val viewModel: WeeklyReviewViewModel = viewModel(
            factory = viewModelFactory { initializer { WeeklyReviewViewModel(gateway) } }
        )
        val state by viewModel.uiState.collectAsStateWithLifecycle()
        WeeklyReviewScreen(
            state = state,
            actions = WeeklyReviewActions(
                onBack = onBack,
                onRetry = viewModel::retry,
                onPrevious = viewModel::showPrevious,
                onNext = viewModel::showNext,
                onPlanMeals = onPlanMeals,
                onAskCoach = onAskCoach
            )
        )
    }
}
