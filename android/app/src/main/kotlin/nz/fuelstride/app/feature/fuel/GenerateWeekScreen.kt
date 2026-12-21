@file:Suppress("MatchingDeclarationName")

package nz.fuelstride.app.feature.fuel

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.model.MealPlanDay
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

internal data class GenerateWeekActions(
    val onBack: () -> Unit = {},
    val onGenerate: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onAccept: () -> Unit = {},
    val onReject: () -> Unit = {},
    val onCancelGeneration: () -> Unit = {},
    val onStartAgain: () -> Unit = {},
    val onDone: () -> Unit = {}
)

@Composable
internal fun GenerateWeekScreen(
    state: GenerateWeekUiState,
    actions: GenerateWeekActions,
    modifier: Modifier = Modifier
) {
    FuelSurface(modifier = modifier) {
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
                    symbol = FuelstrideSymbols.RestaurantMenu,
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

                is GenerateWeekUiState.Preferences -> PreferencesContent(state, actions)

                is GenerateWeekUiState.Generating -> GeneratingContent(actions)

                is GenerateWeekUiState.Review -> ReviewContent(state, actions)

                is GenerateWeekUiState.Accepted -> AcceptedContent(state, actions)

                GenerateWeekUiState.Rejected -> EmptyState(
                    title = "Proposal rejected",
                    message = "Your current meal plan is unchanged. You can change your preferences and " +
                        "generate again.",
                    symbol = FuelstrideSymbols.Cancel,
                    actionLabel = "Start again",
                    onAction = actions.onStartAgain
                )

                is GenerateWeekUiState.Failed -> ErrorState(
                    title = if (state.offline) "You're offline" else "Could not generate your week",
                    message = state.message,
                    modifier = Modifier.padding(top = 24.dp),
                    onRetry = actions.onRetry,
                    retryLabel = "Try again"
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
        Skeleton(modifier = Modifier.width(200.dp).height(26.dp), contentDescription = "Loading preferences")
        Skeleton(modifier = Modifier.fillMaxWidth().height(56.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(56.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(56.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(88.dp))
    }
}

@Composable
private fun PreferencesContent(state: GenerateWeekUiState.Preferences, actions: GenerateWeekActions) {
    val summary = state.summary
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(top = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "Check your preferences",
            modifier = Modifier.semantics { heading() },
            role = TextRole.HeadlineSmall
        )
        Text(
            text = "We'll build a week of meals around these.",
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        Card(tonalLevel = SurfaceLevel.Container) {
            PreferenceRow("Dietary pattern", summary.pattern)
            Divider()
            PreferenceRow("Allergens", summary.allergens)
            Divider()
            PreferenceRow("Dislikes", summary.dislikes)
            Divider()
            PreferenceRow("Cooking skill", summary.cookingSkill)
            Divider()
            PreferenceRow("Weeknight limit", "${summary.maxWeeknightMinutes} min")
            Divider()
            PreferenceRow("Household", "${summary.householdSize} people")
        }
        Card(tonalLevel = SurfaceLevel.Low) {
            Text(text = "Week to plan", role = TextRole.TitleMedium)
            Text(
                text = "${formatDate(state.weekStart)} to ${formatDate(state.weekEnd)}",
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant,
                tabularNumbers = true
            )
        }
        Button(
            text = "Generate week",
            onClick = actions.onGenerate,
            modifier = Modifier.fillMaxWidth(),
            symbol = FuelstrideSymbols.RestaurantMenu
        )
        Spacer(modifier = Modifier.height(16.dp))
    }
}

@Composable
private fun PreferenceRow(label: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = label,
            modifier = Modifier.weight(1f),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        Text(text = value, role = TextRole.BodyMedium)
    }
}

@Composable
private fun GeneratingContent(actions: GenerateWeekActions) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        CircularProgressIndicator(
            modifier = Modifier
                .width(56.dp)
                .height(56.dp)
                .semantics { contentDescription = "Generating your week" }
        )
        Text(
            text = "Building your week",
            modifier = Modifier
                .padding(top = 16.dp)
                .semantics { heading() },
            role = TextRole.TitleLarge,
            textAlign = TextAlign.Center
        )
        Text(
            text = "Matching meals to your preferences and daily targets. This can take a moment.",
            modifier = Modifier.padding(top = 8.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant,
            textAlign = TextAlign.Center
        )
        Button(
            text = "Cancel",
            onClick = actions.onCancelGeneration,
            modifier = Modifier.padding(top = 16.dp),
            style = ButtonStyle.Text
        )
    }
}

@Composable
private fun ReviewContent(state: GenerateWeekUiState.Review, actions: GenerateWeekActions) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(top = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "Review your week",
            modifier = Modifier.semantics { heading() },
            role = TextRole.HeadlineSmall
        )
        Text(
            text = state.proposal.summary,
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        Text(
            text = "Week of ${formatDate(state.weekStart)}",
            role = TextRole.LabelLarge,
            colorRole = Role.Primary
        )
        val plan = state.plan
        if (plan == null || plan.days.isEmpty()) {
            Card(tonalLevel = SurfaceLevel.Low) {
                Text(
                    text = "The meals in this proposal aren't ready to preview yet.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        } else {
            plan.days.sortedBy { it.date }.forEach { day ->
                ProposalDayCard(day = day, titles = state.recipeTitles)
            }
        }
        state.errorMessage?.let { message ->
            Banner(
                title = "Could not save this proposal",
                message = message,
                symbol = FuelstrideSymbols.Warning,
                role = Role.ErrorContainer
            )
        }
        ReviewActions(state, actions)
        Spacer(modifier = Modifier.height(16.dp))
    }
}

@Composable
private fun ProposalDayCard(day: MealPlanDay, titles: Map<String, String>) {
    Card(tonalLevel = SurfaceLevel.Low) {
        Text(
            text = "${dayTitle(day.date)} ${formatDate(day.date)}",
            role = TextRole.TitleSmall
        )
        if (day.meals.isEmpty()) {
            Text(
                text = "No meals planned.",
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        } else {
            day.meals.sortedBy { it.slot.ordinal }.forEach { meal ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = mealSlotLabel(meal.slot),
                        modifier = Modifier.width(84.dp),
                        role = TextRole.LabelMedium,
                        colorRole = Role.Primary
                    )
                    Text(
                        text = titles[meal.recipeId] ?: "Recipe",
                        modifier = Modifier.weight(1f),
                        role = TextRole.BodyMedium
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ReviewActions(state: GenerateWeekUiState.Review, actions: GenerateWeekActions) {
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Button(
            text = if (state.submitting) "Saving…" else "Accept week",
            onClick = actions.onAccept,
            symbol = FuelstrideSymbols.CheckCircle,
            enabled = !state.submitting
        )
        Button(
            text = "Reject",
            onClick = actions.onReject,
            style = ButtonStyle.Outlined,
            enabled = !state.submitting
        )
    }
}

@Composable
private fun AcceptedContent(state: GenerateWeekUiState.Accepted, actions: GenerateWeekActions) {
    EmptyState(
        title = "Meal plan updated",
        message = if (state.savedOffline) {
            "Accepted offline. Your new week will be saved when you're back online."
        } else {
            "Your new week is ready in Fuel."
        },
        symbol = FuelstrideSymbols.CheckCircle,
        actionLabel = "Back to Fuel",
        onAction = actions.onDone
    )
}
