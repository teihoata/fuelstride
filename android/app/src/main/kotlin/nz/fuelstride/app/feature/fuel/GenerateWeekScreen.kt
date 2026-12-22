@file:Suppress("MatchingDeclarationName", "TooManyFunctions")

package nz.fuelstride.app.feature.fuel

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.formatDurationSpoken
import nz.fuelstride.core.model.MealPlanDay
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Divider
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyField
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FieldName
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Icon
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.RecipeCover
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.StateShape
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Ticket
import nz.fuelstride.design.colorFor
import nz.fuelstride.design.fieldHeaderShade
import nz.fuelstride.design.fieldScrim

private const val SECONDS_PER_MINUTE: Double = 60.0

internal data class GenerateWeekActions(
    val onBack: () -> Unit = {},
    val onGenerate: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onAccept: () -> Unit = {},
    val onReject: () -> Unit = {},
    val onCancelGeneration: () -> Unit = {},
    val onStartAgain: () -> Unit = {},
    val onDone: () -> Unit = {},
    val onConnectAi: () -> Unit = {}
)

@Composable
internal fun GenerateWeekScreen(
    state: GenerateWeekUiState,
    actions: GenerateWeekActions,
    modifier: Modifier = Modifier
) {
    FuelSurface(modifier = modifier) {
        when (state) {
            is GenerateWeekUiState.Preferences -> PreferencesContent(state, actions)
            is GenerateWeekUiState.Generating -> GeneratingContent(actions)
            is GenerateWeekUiState.Review -> ReviewContent(state, actions)
            else -> StateContent(state, actions)
        }
    }
}

/** Loading, and the states that are one statement, shape and action. */
@Composable
private fun BoxScope.StateContent(state: GenerateWeekUiState, actions: GenerateWeekActions) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp)
    ) {
        FuelDetailHeader(title = "Generate a week", onBack = actions.onBack)
        when (state) {
            GenerateWeekUiState.LoadingPreferences -> PreferencesLoading()

            GenerateWeekUiState.Empty -> EmptyState(
                title = "No preferences yet",
                message = "Finish setting up your profile before generating a meal plan.",
                actionLabel = "Back to Fuel",
                onAction = actions.onBack
            )

            GenerateWeekUiState.Offline -> ErrorState(
                title = "You're offline",
                message = "Connect to the internet to load your preferences.",
                modifier = Modifier.padding(top = 24.dp),
                onRetry = actions.onRetry
            )

            is GenerateWeekUiState.Error -> ErrorState(
                title = "Could not load your preferences",
                message = state.message,
                modifier = Modifier.padding(top = 24.dp),
                onRetry = actions.onRetry
            )

            is GenerateWeekUiState.Accepted -> EmptyState(
                title = "Meal plan updated",
                message = if (state.savedOffline) {
                    "Accepted offline. Your new week will be saved when you're back online."
                } else {
                    "Your new week is ready in Fuel."
                },
                actionLabel = "Back to Fuel",
                onAction = actions.onDone,
                shape = StateShape.Scallop
            )

            GenerateWeekUiState.Rejected -> EmptyState(
                title = "Proposal rejected",
                message = "Your current meal plan is unchanged. You can change your preferences and " +
                    "generate again.",
                actionLabel = "Start again",
                onAction = actions.onStartAgain,
                shape = StateShape.Chevron
            )

            is GenerateWeekUiState.Failed -> FailedContent(state, actions)

            is GenerateWeekUiState.Preferences,
            is GenerateWeekUiState.Generating,
            is GenerateWeekUiState.Review -> Unit
        }
    }
}

@Composable
private fun FailedContent(state: GenerateWeekUiState.Failed, actions: GenerateWeekActions) {
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        ErrorState(
            title = if (state.offline) "You're offline" else "Could not generate your week",
            message = state.message,
            modifier = Modifier.padding(top = 24.dp),
            onRetry = if (state.aiUnavailable) null else actions.onRetry,
            retryLabel = "Try again"
        )
        if (state.aiUnavailable) {
            Button(
                text = "Connect an AI",
                onClick = actions.onConnectAi,
                modifier = Modifier.fillMaxWidth(),
                symbol = FuelstrideSymbols.SmartToy
            )
            Button(
                text = "Try again",
                onClick = actions.onRetry,
                modifier = Modifier.fillMaxWidth(),
                style = ButtonStyle.Text
            )
        }
    }
}

/** A short hero on the Fuel field: back, and the step's statement. */
@Composable
private fun GenerateHero(statement: String, onBack: () -> Unit) {
    EnergyField(energy = Energy.Fuel, modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fieldHeaderShade(FieldName.Fuel, height = 96.dp)
        ) {
            IconButton(
                symbol = FuelstrideSymbols.ArrowBack,
                contentDescription = "Back",
                onClick = onBack,
                modifier = Modifier.padding(8.dp),
                role = Role.OnField
            )
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .fieldScrim()
                    .padding(horizontal = 20.dp)
                    .padding(top = 48.dp, bottom = 24.dp)
            ) {
                Text(text = "Generate a week", role = TextRole.Eyebrow, colorRole = Role.OnField)
                Statement(
                    text = statement,
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .semantics { heading() },
                    colorRole = Role.OnField
                )
            }
        }
    }
}

@Composable
private fun PreferencesLoading() {
    Column(
        modifier = Modifier.padding(top = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Skeleton(modifier = Modifier.width(200.dp).height(40.dp), contentDescription = "Loading preferences")
        Skeleton(modifier = Modifier.fillMaxWidth().height(160.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(280.dp))
    }
}

/** A scrolling step: the hero, then its tickets. */
@Composable
private fun StepColumn(statement: String, onBack: () -> Unit, content: @Composable () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
    ) {
        GenerateHero(statement, onBack)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            content()
        }
    }
}

@Composable
private fun PreferencesContent(state: GenerateWeekUiState.Preferences, actions: GenerateWeekActions) {
    val summary = state.summary
    StepColumn(statement = "Check your preferences.", onBack = actions.onBack) {
        Ticket(
            title = "${formatDate(state.weekStart)} to ${formatDate(state.weekEnd)}",
            eyebrow = "Week to plan",
            acceptLabel = "Generate week",
            onAccept = actions.onGenerate
        ) {
            Text(
                text = "We'll build a week of meals around these.",
                modifier = Modifier.padding(bottom = 8.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
            PreferenceRow("Dietary pattern", summary.pattern)
            Divider()
            PreferenceRow("Allergens", summary.allergens)
            Divider()
            PreferenceRow("Dislikes", summary.dislikes)
            Divider()
            PreferenceRow("Cooking skill", summary.cookingSkill)
            Divider()
            PreferenceRow(
                label = "Weeknight limit",
                value = formatDuration(summary.maxWeeknightMinutes * SECONDS_PER_MINUTE),
                valueDescription = formatDurationSpoken(summary.maxWeeknightMinutes * SECONDS_PER_MINUTE)
            )
            Divider()
            PreferenceRow("Household", "${summary.householdSize} people")
        }
    }
}

@Composable
private fun PreferenceRow(label: String, value: String, valueDescription: String? = null) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp)
            .semantics(mergeDescendants = true) {},
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = label,
            modifier = Modifier.weight(1f),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        Text(
            text = value,
            modifier = Modifier
                .weight(1f)
                .then(
                    if (valueDescription != null) {
                        Modifier.semantics { contentDescription = valueDescription }
                    } else {
                        Modifier
                    }
                ),
            role = TextRole.TitleSmall
        )
    }
}

/** The whole screen is the field while the week is built; the words sit low, on its deep colours. */
@Composable
private fun GeneratingContent(actions: GenerateWeekActions) {
    EnergyField(energy = Energy.Fuel, modifier = Modifier.fillMaxSize()) {
        CircularProgressIndicator(
            modifier = Modifier
                .align(Alignment.Center)
                .size(96.dp)
                .semantics { contentDescription = "Generating your week" },
            color = MaterialTheme.colorScheme.colorFor(Role.OnField),
            strokeWidth = 10.dp
        )
        Icon(
            symbol = FuelstrideSymbols.RestaurantMenu,
            contentDescription = null,
            modifier = Modifier.align(Alignment.Center),
            tintRole = Role.OnField,
            size = 40.dp
        )
        Column(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .fillMaxWidth()
                .fieldScrim()
                .padding(20.dp)
        ) {
            Statement(
                text = "Building your week.",
                modifier = Modifier.semantics { heading() },
                colorRole = Role.OnField
            )
            Text(
                text = "Matching meals to your preferences and daily targets. This can take a moment.",
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodyLarge,
                colorRole = Role.OnField
            )
            Button(
                text = "Cancel",
                onClick = actions.onCancelGeneration,
                modifier = Modifier.padding(top = 16.dp),
                style = ButtonStyle.Outlined,
                role = Role.OnField
            )
        }
    }
}

@Composable
private fun ReviewContent(state: GenerateWeekUiState.Review, actions: GenerateWeekActions) {
    StepColumn(statement = "Review your week.", onBack = actions.onBack) {
        state.errorMessage?.let { message ->
            Banner(
                title = "Could not save this proposal",
                message = message,
                symbol = FuelstrideSymbols.Warning,
                role = Role.ErrorContainer
            )
        }
        Ticket(
            title = "Week of ${formatDate(state.weekStart)}",
            eyebrow = "Proposal · meal plan",
            // A proposal's Accept is Dusk wherever it appears (docs/DESIGN_LANGUAGE.md §8).
            energy = Energy.Dusk,
            acceptLabel = if (state.submitting) "Saving…" else "Accept week",
            onAccept = actions.onAccept,
            declineLabel = "Reject",
            onDecline = actions.onReject,
            actionsEnabled = !state.submitting
        ) {
            Text(
                text = state.proposal.summary,
                role = TextRole.BodyLarge,
                colorRole = Role.OnSurfaceVariant
            )
            val plan = state.plan
            if (plan == null || plan.days.isEmpty()) {
                Text(
                    text = "The meals in this proposal aren't ready to preview yet.",
                    modifier = Modifier.padding(top = 12.dp),
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            } else {
                plan.days.sortedBy { it.date }.forEach { day ->
                    ProposalDay(day = day, state = state)
                }
            }
        }
    }
}

@Composable
private fun ProposalDay(day: MealPlanDay, state: GenerateWeekUiState.Review) {
    Text(
        text = "${dayTitle(day.date)} ${formatDate(day.date)}",
        modifier = Modifier
            .padding(top = 16.dp)
            .semantics { heading() },
        role = TextRole.Eyebrow,
        colorRole = Role.Tertiary
    )
    if (day.meals.isEmpty()) {
        Text(
            text = "No meals planned.",
            modifier = Modifier.padding(top = 4.dp),
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
    }
    day.meals.sortedBy { it.slot.ordinal }.forEach { meal ->
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp)
                .semantics(mergeDescendants = true) {},
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            RecipeCover(
                recipeId = meal.recipeId,
                aisles = state.recipeAisles[meal.recipeId].orEmpty(),
                modifier = Modifier.size(56.dp)
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = mealSlotLabel(meal.slot),
                    role = TextRole.LabelMedium,
                    colorRole = Role.OnSurfaceVariant
                )
                Text(text = state.recipeTitles[meal.recipeId] ?: "Recipe", role = TextRole.TitleMedium)
            }
        }
    }
}
