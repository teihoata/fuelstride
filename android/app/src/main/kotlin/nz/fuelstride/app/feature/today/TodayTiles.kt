package nz.fuelstride.app.feature.today

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.util.Locale
import nz.fuelstride.app.feature.train.mealSlotLabel
import nz.fuelstride.app.feature.train.sportLabel
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.formatDurationSpoken
import nz.fuelstride.core.formatEnergy
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.Workout
import nz.fuelstride.design.ArriveRollUp
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyTile
import nz.fuelstride.design.formatMoney
import nz.fuelstride.design.rememberArriveProgress
import nz.fuelstride.design.rememberFuelstrideHaptics

private const val STACK_FONT_SCALE: Float = 1.3f
private const val SECONDS_PER_MINUTE: Double = 60.0
private const val METRES_PER_KM = 1000.0
private const val NONE: String = "\u2013"

/** Train, Fuel and Shop, side by side and scrolling sideways, or stacked at large text. */
@Composable
internal fun TodayTiles(content: TodayContent, actions: TodayActions, modifier: Modifier = Modifier) {
    val density = LocalDensity.current
    val tiles: List<@Composable (Modifier) -> Unit> = listOf(
        { TrainTile(content, actions, it) },
        { FuelTile(content, actions.onOpenFuel, it) },
        { ShopTile(content.shop, actions.onOpenShop, it) }
    )
    if (density.fontScale > STACK_FONT_SCALE) {
        Column(
            modifier = modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            tiles.forEachIndexed { index, tile -> Arriving(index) { tile(Modifier.fillMaxWidth()) } }
        }
    } else {
        // The tiles measure their own numbers, so the row matches their heights after layout.
        var tallest by remember(content, density.fontScale) { mutableStateOf(0.dp) }
        val match: (Dp) -> Unit = { if (it > tallest) tallest = it }
        Row(
            modifier = modifier
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            tiles.forEachIndexed { index, tile ->
                Arriving(index) {
                    tile(
                        Modifier
                            .onSizeChanged { match(with(density) { it.height.toDp() }) }
                            .heightIn(min = tallest)
                    )
                }
            }
        }
    }
}

@Composable
private fun Arriving(index: Int, content: @Composable () -> Unit) {
    ArriveRollUp(progress = rememberArriveProgress(index = index + 1)) { content() }
}

/** What the Train tile shows with no session: a rest day only inside a plan. */
private fun emptyTrainValue(dayType: DayType?, noPlan: Boolean): String = when {
    dayType == DayType.REST -> "Rest"
    noPlan -> "No plan"
    else -> NONE
}

@Composable
private fun TrainTile(content: TodayContent, actions: TodayActions, modifier: Modifier) {
    val workout = content.workout
    val planned = workout.planned
    if (planned != null && planned.status == PlannedWorkoutStatus.PLANNED) {
        PlannedTile(planned, workout.isSubmitting, actions, modifier)
        return
    }
    val completed = workout.completed ?: workout.completedToday.firstOrNull().takeIf { planned == null }
    val durationSeconds: Double? = when {
        planned != null -> completed?.durationS ?: planned.durationMin * SECONDS_PER_MINUTE
        completed != null -> completed.durationS
        else -> null
    }
    val value = durationSeconds?.let(::formatDuration)
        ?: emptyTrainValue(content.dayType, workout.noPlan)
    val line = when {
        planned != null -> finishedLine(planned, completed)
        completed != null -> distanceLine(completed) ?: "Completed today"
        else -> "No workout planned today"
    }
    EnergyTile(
        eyebrow = "Train",
        value = value,
        line = line,
        actionLabel = "Open",
        actionText = "Open Train",
        onAction = actions.onOpenTrain,
        energy = Energy.Stride,
        modifier = modifier,
        numberDescription = durationSeconds?.let(::formatDurationSpoken)
    )
}

private fun finishedLine(planned: PlannedWorkout, completed: Workout?): String = when (planned.status) {
    PlannedWorkoutStatus.SKIPPED -> "Skipped for today"

    PlannedWorkoutStatus.MOVED -> "Moved to another day"

    PlannedWorkoutStatus.DONE, PlannedWorkoutStatus.PLANNED ->
        completed?.let(::distanceLine) ?: "Done · ${planned.title}"
}

/** "Run · 10.0 km"; the source and device are on the workout's own screen. */
private fun distanceLine(workout: Workout): String? = workout.distanceM?.takeIf { it > 0 }?.let { metres ->
    "${sportLabel(workout.sport)} · ${String.format(Locale.forLanguageTag("en-NZ"), "%.1f", metres / METRES_PER_KM)} km"
}

@Composable
private fun PlannedTile(planned: PlannedWorkout, submitting: Boolean, actions: TodayActions, modifier: Modifier) {
    val haptics = rememberFuelstrideHaptics()
    val seconds = planned.durationMin * SECONDS_PER_MINUTE
    EnergyTile(
        eyebrow = "Train",
        value = formatDuration(seconds),
        line = planned.title,
        actionLabel = if (submitting) "Saving…" else "Done",
        actionText = "Mark ${planned.title} done",
        onAction = {
            haptics.success()
            actions.onDone(planned.id)
        },
        secondaryLabel = "Skip",
        secondaryText = "Skip ${planned.title}",
        onSecondary = {
            haptics.selection()
            actions.onSkip(planned.id)
        },
        enabled = !submitting,
        energy = Energy.Stride,
        modifier = modifier,
        numberDescription = formatDurationSpoken(seconds)
    )
}

@Composable
private fun FuelTile(content: TodayContent, onOpen: () -> Unit, modifier: Modifier) {
    val targets = content.fuel.targets
    val energy = targets?.let { formatEnergy(it.energyKJ, content.energyUnit) }
    EnergyTile(
        eyebrow = "Fuel",
        value = energy?.substringBeforeLast(' ') ?: NONE,
        unit = energy?.substringAfterLast(' '),
        line = if (targets == null) "Add your profile in Settings for targets" else mealLine(content),
        actionLabel = "Open",
        actionText = "Open Fuel",
        onAction = onOpen,
        energy = Energy.Fuel,
        modifier = modifier
    )
}

private fun mealLine(content: TodayContent): String {
    val next = content.nextMeal
    return when {
        next != null -> "Next: ${mealSlotLabel(next.slot).lowercase()}, ${next.title}"
        content.fuel.meals.isNotEmpty() -> "No more meals today"
        content.fuel.hasMealPlan -> "No meals planned today"
        else -> "No meal plan yet"
    }
}

@Composable
private fun ShopTile(shop: TodayShopUi?, onOpen: () -> Unit, modifier: Modifier) {
    EnergyTile(
        eyebrow = "Shop",
        value = shop?.itemsLeft?.toString() ?: NONE,
        unit = shop?.let { if (it.itemsLeft == 1) "item" else "items" },
        line = when {
            shop == null -> "No shopping list yet"
            shop.totalCents == null -> "No estimate yet"
            else -> "About ${formatMoney(shop.totalCents)} still to buy"
        },
        actionLabel = "Open",
        actionText = "Open Shop",
        onAction = onOpen,
        energy = Energy.Fuel,
        paper = true,
        modifier = modifier
    )
}
