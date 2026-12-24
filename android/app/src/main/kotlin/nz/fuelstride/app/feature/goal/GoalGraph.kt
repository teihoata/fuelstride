package nz.fuelstride.app.feature.goal

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavGraphBuilder
import androidx.navigation.NavHostController
import androidx.navigation.compose.composable
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.feature.onboarding.GoalFormActions
import nz.fuelstride.app.navigation.Routes
import nz.fuelstride.core.repository.Loadable

@Composable
private fun rememberGoalGateway(): GoalGateway =
    (LocalContext.current.applicationContext as FuelstrideApplication).container.goalGateway

/** The goal row's text, read again after a save. */
@Composable
internal fun rememberGoalSummary(): String {
    val gateway = rememberGoalGateway()
    val revision by GoalSignals.revision.collectAsStateWithLifecycle()
    val summary by produceState("Loading your goal", gateway, revision) {
        gateway.current().collect { update ->
            when (update) {
                is Loadable.Content -> value = goalSummaryText(update.data.goal)
                Loadable.Empty -> value = goalSummaryText(null)
                is Loadable.Error -> value = "Couldn't load your goal"
                Loadable.Loading -> Unit
            }
        }
    }
    return summary
}

/** Calls [onSaved] once for each goal saved since this screen was first shown. */
@Composable
internal fun OnGoalSaved(onSaved: () -> Unit) {
    val revision by GoalSignals.revision.collectAsStateWithLifecycle()
    var seen by rememberSaveable { mutableIntStateOf(revision) }
    LaunchedEffect(revision) {
        if (revision != seen) {
            seen = revision
            onSaved()
        }
    }
}

/** The goal form, reached from Settings and from Train. */
fun NavGraphBuilder.goalGraph(navController: NavHostController, openPlan: () -> Unit) {
    composable(Routes.GOAL) {
        val gateway = rememberGoalGateway()
        val viewModel: GoalEditorViewModel = viewModel(
            factory = viewModelFactory { initializer { GoalEditorViewModel(gateway) } }
        )
        val state by viewModel.state.collectAsStateWithLifecycle()
        GoalEditorScreen(
            state = state,
            actions = GoalEditorActions(
                onBack = { navController.popBackStack() },
                onRetry = viewModel::load,
                form = GoalFormActions(
                    onKindChange = viewModel::onKindChange,
                    onTitleChange = viewModel::onTitleChange,
                    onSportChange = viewModel::onSportChange,
                    onTargetDateSelected = viewModel::onTargetDateSelected,
                    onDayToggled = viewModel::onDayToggled,
                    onMinutesChange = viewModel::onMinutesChange
                ),
                onKeepTargetChange = viewModel::onKeepTargetChange,
                onSave = viewModel::save,
                onNewPlan = {
                    GoalSignals.planRequested.value = true
                    navController.popBackStack()
                    openPlan()
                }
            )
        )
    }
}
