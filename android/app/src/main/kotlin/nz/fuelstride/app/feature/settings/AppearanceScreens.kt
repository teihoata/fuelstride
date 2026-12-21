@file:Suppress("MatchingDeclarationName", "LongMethod", "LongParameterList")

package nz.fuelstride.app.feature.settings

import android.os.Build
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Card
import nz.fuelstride.design.Chip
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.GeneratedTokens
import nz.fuelstride.design.Role
import nz.fuelstride.design.SegmentedControl
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Switch
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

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
    SettingsSurface {
        SettingsColumn {
            SettingsHeader(title = "Appearance", onBack = actions.onBack)
            if (state.loading) {
                SettingsLoadingRows(rows = 4)
                return@SettingsColumn
            }
            if (state.loadError != null) {
                Banner(
                    title = "Energy unit setting unavailable",
                    message = state.loadError,
                    symbol = FuelstrideSymbols.Warning,
                    role = Role.PrimaryContainer,
                    actionLabel = "Try again",
                    onAction = actions.onRetry
                )
            }
            SettingsSectionTitle("Theme")
            SegmentedControl(
                options = AppearanceOptions,
                selectedIndex = state.theme.appearance.ordinal,
                onSelect = { index -> actions.onAppearanceChange(Appearance.entries[index]) },
                label = "Appearance"
            )
            SettingsSectionTitle("Colour")
            if (dynamicColorSupported) {
                Switch(
                    checked = state.theme.dynamicColor,
                    onCheckedChange = actions.onDynamicColorChange,
                    label = "Dynamic colour",
                    supportingText = "Use colours from your wallpaper."
                )
            } else {
                SettingsNote("Dynamic colour needs Android 12 or later.")
            }
            Text(text = "Seed colour", role = TextRole.LabelLarge, colorRole = Role.OnSurface)
            SettingsNote(
                if (dynamicColorSupported && state.theme.dynamicColor) {
                    "Seed colour applies when dynamic colour is off."
                } else {
                    "Choose the accent colour used across the app."
                }
            )
            FlowRow(
                modifier = Modifier,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                GeneratedTokens.Seed.entries.forEach { seed ->
                    Chip(
                        label = seed.label(),
                        selected = state.theme.seed == seed,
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
            SettingsNotice(state.notice, state.noticeIsError)
            SettingsNote("Theme and colour changes apply straight away.")
        }
    }
}

private val AppearanceOptions: List<String> = listOf("System", "Light", "Dark")

private val EnergyUnitOptions: List<String> = listOf("kJ", "kcal")

@Composable
internal fun AboutScreen(version: String, onBack: () -> Unit = {}) {
    SettingsSurface {
        SettingsColumn {
            SettingsHeader(title = "About", onBack = onBack)
            Card(tonalLevel = SurfaceLevel.Low) {
                Text(text = "Fuelstride", role = TextRole.TitleLarge, colorRole = Role.OnSurface)
                Text(text = "Version $version", role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
                Text(
                    text = "Training, meals and groceries in one place, built for New Zealand.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
            SettingsSectionTitle("Licences")
            Card(tonalLevel = SurfaceLevel.Low) {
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
            Card(tonalLevel = SurfaceLevel.Low) {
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
            Card(tonalLevel = SurfaceLevel.Low) {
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
