package nz.fuelstride.app.feature.review

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import nz.fuelstride.app.feature.train.FieldHero
import nz.fuelstride.app.feature.train.FieldScreen
import nz.fuelstride.app.navigation.heroTopInset
import nz.fuelstride.core.model.ReviewAction
import nz.fuelstride.core.model.ReviewFinding
import nz.fuelstride.core.model.ReviewSuggestion
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.Energy
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideShapes
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.StatTile
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Toast
import nz.fuelstride.design.accentRole
import nz.fuelstride.design.energyContainer
import nz.fuelstride.design.onContainerRole

internal val GAP = 12.dp

/** The weekly review (docs/DESIGN_LANGUAGE.md §9.7): the headline finding, then the rest beneath. */
@Composable
internal fun WeeklyReviewScreen(
    state: WeeklyReviewUiState,
    actions: WeeklyReviewActions,
    modifier: Modifier = Modifier
) {
    when (state) {
        WeeklyReviewUiState.Loading -> ReviewLoading(actions.onBack, modifier)

        WeeklyReviewUiState.Empty -> ReviewStatePage(actions.onBack, modifier) {
            EmptyState(
                title = "No review yet.",
                message = "Your first one comes when your first week ends on Sunday.",
                energy = Energy.Stride,
                modifier = it
            )
        }

        is WeeklyReviewUiState.Error -> ReviewStatePage(actions.onBack, modifier) {
            val offline = state.kind == LoadErrorKind.OFFLINE
            ErrorState(
                title = if (offline) "You're offline." else "Could not load your week.",
                message = if (offline) {
                    "Check your connection and try again."
                } else {
                    state.message?.takeIf(String::isNotBlank) ?: "Something went wrong. Try again."
                },
                onRetry = actions.onRetry,
                energy = Energy.Stride,
                modifier = it
            )
        }

        is WeeklyReviewUiState.Content -> Box(modifier = modifier.fillMaxSize()) {
            ReviewContent(state.review, actions)
            if (state.refreshFailed) {
                Toast(
                    message = "Couldn't refresh. Showing saved data.",
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .padding(horizontal = 20.dp, vertical = GAP),
                    symbol = FuelstrideSymbols.CloudOff,
                    actionLabel = "Try again",
                    onAction = actions.onRetry
                )
            }
        }
    }
}

@Composable
private fun ReviewContent(review: WeeklyReview, actions: WeeklyReviewActions) {
    val headline = review.findings.first()
    FieldScreen(hero = { ReviewHero(review, headline, actions.onBack) }) {
        review.findings.drop(1).forEach { FindingCard(it) }
        review.suggestion?.let { SuggestionCard(it, actions) }
        ReviewTiles(reviewTiles(review))
        LoadChart(review)
        ReadinessChart(review)
        WeekButtons(review, actions)
    }
}

@Composable
private fun ReviewHero(review: WeeklyReview, headline: ReviewFinding, onBack: () -> Unit) {
    FieldHero(eyebrow = reviewWeekLabel(review), onBack = onBack, energy = headline.area.energy()) {
        headline.figure?.let { figure ->
            val shown = figureUi(figure)
            Row(
                modifier = Modifier.padding(top = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = shown.number,
                    modifier = Modifier.alignByBaseline(),
                    role = TextRole.Hero,
                    colorRole = Role.OnField,
                    maxLines = 1,
                    tabularNumbers = true
                )
                shown.unit?.let {
                    Text(
                        text = it,
                        modifier = Modifier.alignByBaseline(),
                        role = TextRole.TitleMedium,
                        colorRole = Role.OnField
                    )
                }
            }
        }
        Statement(
            text = headline.title,
            modifier = Modifier
                .padding(top = 8.dp)
                .semantics { heading() },
            colorRole = Role.OnField
        )
        Text(text = headline.detail, modifier = Modifier.padding(top = 8.dp), colorRole = Role.OnField)
    }
}

/** A finding in one card: its figure in its energy, then the sentence. */
@Composable
private fun FindingCard(finding: ReviewFinding) {
    Card(modifier = Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}) {
        finding.figure?.let {
            Text(
                text = figureUi(it).text,
                role = TextRole.DisplayMedium,
                colorRole = finding.area.energy().accentRole(),
                tabularNumbers = true
            )
        }
        Text(text = finding.title, role = TextRole.TitleMedium)
        Text(
            text = finding.detail,
            modifier = Modifier.padding(top = 4.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
    }
}

/** What it means for the week after: one suggestion, solid in its energy like Today's refuel card. */
@Composable
private fun SuggestionCard(suggestion: ReviewSuggestion, actions: WeeklyReviewActions) {
    val meals = suggestion.action == ReviewAction.PLAN_MEALS
    val energy = if (meals) Energy.Fuel else Energy.Dusk
    val ink = energy.onContainerRole()
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(FuelstrideShapes.heroCard)
            .background(MaterialTheme.colorScheme.energyContainer(energy))
            .padding(20.dp)
    ) {
        Text(text = "Next", role = TextRole.Eyebrow, colorRole = ink)
        Text(
            text = suggestion.title,
            modifier = Modifier
                .padding(top = 4.dp)
                .semantics { heading() },
            role = TextRole.HeadlineMedium,
            colorRole = ink
        )
        Text(
            text = suggestion.detail,
            modifier = Modifier.padding(top = 4.dp, bottom = GAP),
            colorRole = ink
        )
        Button(
            text = if (meals) "Plan meals" else "Ask the coach",
            onClick = { if (meals) actions.onPlanMeals() else actions.onAskCoach(suggestion.message) },
            role = ink
        )
    }
}

/** Two to a row, so "3h 25m" fits whole; an odd last one takes the row. */
@Composable
private fun ReviewTiles(tiles: List<ReviewTileUi>) {
    if (tiles.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        tiles.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { tile ->
                    StatTile(
                        label = tile.label,
                        value = tile.value,
                        energy = tile.energy,
                        contentDescription = tile.spoken,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WeekButtons(review: WeeklyReview, actions: WeeklyReviewActions) {
    if (review.previousWeekStart == null && review.nextWeekStart == null) return
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (review.previousWeekStart != null) {
            Button(text = "Week before", onClick = actions.onPrevious, style = ButtonStyle.Tonal)
        }
        if (review.nextWeekStart != null) {
            Button(text = "Week after", onClick = actions.onNext, style = ButtonStyle.Tonal)
        }
    }
}

/** A page with no hero: the back button, then one of the shared states. */
@Composable
private fun ReviewStatePage(onBack: () -> Unit, modifier: Modifier, content: @Composable (Modifier) -> Unit) {
    Screen(modifier = modifier) {
        Column(modifier = Modifier.fillMaxSize().padding(top = heroTopInset() + 4.dp)) {
            IconButton(
                symbol = FuelstrideSymbols.ArrowBack,
                contentDescription = "Back",
                onClick = onBack,
                modifier = Modifier.padding(start = 8.dp)
            )
            content(Modifier.weight(1f))
        }
    }
}

/** Skeletons in the shape of the review, on its hero. */
@Composable
private fun ReviewLoading(onBack: () -> Unit, modifier: Modifier) {
    FieldScreen(
        modifier = modifier,
        hero = {
            FieldHero(eyebrow = "Your week", onBack = onBack) {
                Skeleton(
                    modifier = Modifier.padding(top = 20.dp).size(width = 120.dp, height = 84.dp),
                    contentDescription = "Loading your week"
                )
                Skeleton(
                    modifier = Modifier.padding(top = 20.dp).size(width = 260.dp, height = 40.dp),
                    contentDescription = "Loading headline"
                )
            }
        }
    ) {
        listOf("Loading findings" to 120, "Loading suggestion" to 168, "Loading numbers" to 96)
            .forEach { (description, height) ->
                Skeleton(
                    modifier = Modifier.fillMaxWidth().height(height.dp),
                    contentDescription = description
                )
            }
    }
}
