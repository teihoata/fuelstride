package nz.fuelstride.app.feature.today

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Energy
import nz.fuelstride.design.FuelstrideShapes
import nz.fuelstride.design.HeroNumber
import nz.fuelstride.design.HeroNumberStyle
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.energyContainer
import nz.fuelstride.design.rememberFuelstrideHaptics

private val INK = Role.OnTertiaryContainer

/**
 * The one obvious thing on Today after a workout (docs/DESIGN_LANGUAGE.md §9.1): what to eat and
 * drink, by when, and what is planned that covers it. Solid Fuel over the Stride hero.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun TodayRefuelCard(refuel: RefuelUi, actions: TodayActions, modifier: Modifier = Modifier) {
    val haptics = rememberFuelstrideHaptics()
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(FuelstrideShapes.heroCard)
            .background(MaterialTheme.colorScheme.energyContainer(Energy.Fuel))
            .testTag(TODAY_REFUEL_TAG)
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        val amounts = refuel.amounts
        if (amounts == null) {
            Text(text = refuel.eyebrow, role = TextRole.Eyebrow, colorRole = INK)
            Text(text = "Your next meal covers it", role = TextRole.HeadlineMedium, colorRole = INK)
        } else {
            RefuelAmounts(refuel.eyebrow, amounts)
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            refuel.mealLine?.let { Text(text = it, role = TextRole.TitleMedium, colorRole = INK) }
            Text(text = refuel.reason, role = TextRole.BodyMedium, colorRole = INK)
            refuel.weightLine?.let { Text(text = it, role = TextRole.BodyMedium, colorRole = INK) }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                text = "I've eaten",
                onClick = {
                    haptics.success()
                    actions.onRefuelEaten()
                },
                role = INK
            )
            when (refuel.step) {
                RefuelStep.OPEN_FUEL ->
                    Button(text = "See meals", onClick = actions.onOpenFuel, style = ButtonStyle.Text, role = INK)

                RefuelStep.ASK_COACH ->
                    Button(text = "Ask the coach", onClick = actions.onOpenCoach, style = ButtonStyle.Text, role = INK)
            }
        }
    }
}

/** Carbs as the big number, protein and fluid beside it, read out as one sentence. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RefuelAmounts(eyebrow: String, amounts: RefuelAmountsUi) {
    FlowRow(
        modifier = Modifier
            .fillMaxWidth()
            .clearAndSetSemantics {
                contentDescription = "$eyebrow: ${amounts.carbsG} grams of carbs, " +
                    "${amounts.proteinG} grams of protein and ${amounts.fluid} of fluid."
            },
        horizontalArrangement = Arrangement.spacedBy(20.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.Bottom
    ) {
        HeroNumber(
            value = amounts.carbsG.toLong(),
            eyebrow = eyebrow,
            unit = "g carbs",
            style = HeroNumberStyle.HeroSmall,
            colorRole = INK,
            eyebrowRole = INK
        )
        // Together, so a wide carbs number moves both to the next line.
        Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
            SecondAmount("Protein", "${amounts.proteinG} g")
            SecondAmount("Fluid", amounts.fluid)
        }
    }
}

@Composable
private fun SecondAmount(label: String, value: String) {
    Column {
        Text(text = label, role = TextRole.Eyebrow, colorRole = INK)
        Text(text = value, role = TextRole.HeadlineSmall, colorRole = INK, maxLines = 1, tabularNumbers = true)
    }
}

/** Test tag for the refuel card. */
internal const val TODAY_REFUEL_TAG: String = "today-refuel"
