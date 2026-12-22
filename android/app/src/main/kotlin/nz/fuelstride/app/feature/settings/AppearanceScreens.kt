@file:Suppress("MatchingDeclarationName", "LongMethod", "LongParameterList")

package nz.fuelstride.app.feature.settings

import android.os.Build
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyField
import nz.fuelstride.design.FieldName
import nz.fuelstride.design.FuelstrideShapes
import nz.fuelstride.design.GeneratedTokens
import nz.fuelstride.design.Icon
import nz.fuelstride.design.Role
import nz.fuelstride.design.ScallopBadge
import nz.fuelstride.design.SeedSwatch
import nz.fuelstride.design.SegmentedControl
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Surface
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Switch
import nz.fuelstride.design.TabGlyph
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.fieldScrim
import nz.fuelstride.design.filled

internal data class AppearanceActions(
    val onBack: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onAppearanceChange: (Appearance) -> Unit = {},
    val onSeedChange: (GeneratedTokens.Seed) -> Unit = {},
    val onDynamicColorChange: (Boolean) -> Unit = {},
    val onEnergyUnitChange: (EnergyUnit) -> Unit = {}
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AppearanceScreen(
    state: AppearanceUiState,
    actions: AppearanceActions = AppearanceActions(),
    dynamicColorSupported: Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
) {
    SettingsSurface(notice = state.notice, noticeIsError = state.noticeIsError) {
        SettingsColumn {
            SettingsHeader(title = "Appearance", onBack = actions.onBack)
            if (state.loading) {
                SettingsLoadingRows(rows = 4)
                return@SettingsColumn
            }
            if (state.loadError != null) {
                Text(
                    text = "Energy unit setting unavailable. ${state.loadError}",
                    role = TextRole.BodyMedium,
                    colorRole = Role.Error
                )
                Button(text = "Try again", onClick = actions.onRetry, style = ButtonStyle.Tonal)
            }
            SettingsSectionTitle("Theme")
            SegmentedControl(
                options = AppearanceOptions,
                selectedIndex = state.theme.appearance.ordinal,
                onSelect = { index -> actions.onAppearanceChange(Appearance.entries[index]) },
                label = "Appearance"
            )
            SettingsSectionTitle("Colour")
            TodayPreview()
            if (dynamicColorSupported) {
                Switch(
                    checked = state.theme.dynamicColor,
                    onCheckedChange = actions.onDynamicColorChange,
                    label = "Use my wallpaper colours",
                    supportingText = "The main green follows your wallpaper. Food and rest keep theirs."
                )
            } else {
                SettingsNote("Dynamic colour needs Android 12 or later.")
            }
            SettingsNote(
                if (dynamicColorSupported && state.theme.dynamicColor) {
                    "Seed colour applies when dynamic colour is off."
                } else {
                    "Choose the accent colour used across the app."
                }
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                SwatchSeeds.forEach { seed ->
                    SeedSwatch(
                        seed = seed,
                        label = seed.label(),
                        selected = state.theme.seed.shownAs() == seed,
                        onClick = { actions.onSeedChange(seed) }
                    )
                }
            }
            SettingsSectionTitle("Energy")
            SegmentedControl(
                options = EnergyUnitOptions,
                selectedIndex = if (state.energyUnit == EnergyUnit.KJ) 0 else 1,
                onSelect = { index ->
                    actions.onEnergyUnitChange(if (index == 0) EnergyUnit.KJ else EnergyUnit.KCAL)
                },
                label = "Energy unit"
            )
            SettingsNote("Used for energy targets and meal nutrition.")
            if (state.savingEnergyUnit) {
                Text(
                    text = "Saving…",
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
            SettingsNote("Theme and colour changes apply straight away.")
        }
    }
}

private val AppearanceOptions: List<String> = listOf("System", "Light", "Dark")

private val EnergyUnitOptions: List<String> = listOf("kJ", "kcal")

/** The seeds Appearance offers (design language §1.5). */
private val SwatchSeeds: List<GeneratedTokens.Seed> = listOf(
    GeneratedTokens.Seed.BRAND,
    GeneratedTokens.Seed.OCEAN,
    GeneratedTokens.Seed.VIOLET,
    GeneratedTokens.Seed.ROSE,
    GeneratedTokens.Seed.GOLD
)

/** A seed saved by an earlier version that looks the same as one still offered. */
private fun GeneratedTokens.Seed.shownAs(): GeneratedTokens.Seed =
    if (this == GeneratedTokens.Seed.EMBER) GeneratedTokens.Seed.GOLD else this

/** A small picture of Today in the applied colours; it follows every change above and below. */
@Composable
private fun TodayPreview() {
    Surface(
        tonalLevel = SurfaceLevel.Container,
        modifier = Modifier
            .fillMaxWidth()
            .clearAndSetSemantics { contentDescription = "Preview of Today in your colours" },
        shape = FuelstrideShapes.heroCard
    ) {
        Column {
            EnergyField(energy = Energy.Stride, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.fillMaxWidth().fieldScrim().padding(16.dp)) {
                    Text(text = "Today", role = TextRole.Eyebrow, colorRole = Role.OnField)
                    Statement(text = "Easy day. Keep it easy.", colorRole = Role.OnField)
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth().padding(16.dp),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                ScallopBadge("", symbol = TabGlyph.Train.filled(), filled = true, energy = Energy.Stride)
                ScallopBadge("", symbol = TabGlyph.Fuel.filled(), filled = true, energy = Energy.Fuel)
                ScallopBadge("", symbol = TabGlyph.Coach.filled(), filled = true, energy = Energy.Dusk)
            }
        }
    }
}

@Composable
internal fun AboutScreen(version: String, onBack: () -> Unit = {}) {
    SettingsSurface {
        SettingsColumn {
            SettingsHeader(title = "About", onBack = onBack)
            EnergyField(
                field = FieldName.Dawn,
                modifier = Modifier.fillMaxWidth(),
                shape = FuelstrideShapes.heroCard
            ) {
                Column(modifier = Modifier.fillMaxWidth().fieldScrim().padding(24.dp)) {
                    Icon(
                        symbol = TabGlyph.Train.filled(),
                        contentDescription = null,
                        size = 56.dp,
                        tintRole = Role.OnField
                    )
                    Statement(text = "Fuelstride", colorRole = Role.OnField)
                }
            }
            SettingsCard {
                Text(text = "Version $version", role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
                Text(
                    text = "Training, meals and groceries in one place, built for New Zealand.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
            SettingsSectionTitle("Licences")
            SettingsCard {
                Text(
                    text = "Fuelstride is released under the MIT licence.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurface
                )
                SettingsNote(
                    "Open source software includes Kotlin, Jetpack Compose, Ktor, kotlinx.serialization and " +
                        "Room (Apache License 2.0). Material Symbols icons and Material Color Utilities are " +
                        "from Google (Apache License 2.0). Haze is by Chris Banes (Apache License 2.0)."
                )
            }
            SettingsSectionTitle("Attributions")
            SettingsCard {
                Text(
                    text = "Food composition: New Zealand FOODfiles, used unaltered and attributed.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurface
                )
                Text(
                    text = "National average prices: Stats NZ Food Price Index.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurface
                )
                Text(
                    text = "Garmin data is shown with Garmin attribution.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurface
                )
            }
            SettingsSectionTitle("Disclaimer")
            SettingsCard {
                Text(
                    text = "Fuelstride is not a medical device. Training plans, nutrition targets and coach " +
                        "replies are general information, not medical advice. Talk to a health professional " +
                        "about injury, illness or dietary changes.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
    }
}
