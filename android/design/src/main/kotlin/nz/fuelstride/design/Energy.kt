@file:Suppress("TooManyFunctions")

package nz.fuelstride.design

import androidx.compose.material3.ColorScheme
import androidx.compose.runtime.ProvidableCompositionLocal
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * The four energy fields from docs/DESIGN_LANGUAGE.md §1.3. The three [Energy] values map to
 * three of them; [Dawn] is Stride meeting Fuel on onboarding, the app icon and the splash.
 */
public enum class FieldName {
    Stride,
    Fuel,
    Dusk,
    Dawn
}

/**
 * The three energies of Fuelstride (docs/DESIGN_LANGUAGE.md §1.1). Every screen belongs to one
 * energy, or shows two meeting. Each energy resolves to its roles in the active scheme and to its
 * field:
 *
 * - [Stride]: the `primary` family (training, readiness, the main action).
 * - [Fuel]: the `tertiary` family (food, energy, shopping).
 * - [Dusk]: the `secondary` family (sleep, recovery, the coach).
 */
public enum class Energy {
    Stride,
    Fuel,
    Dusk;

    /** The energy field behind heroes on a screen of this energy. */
    public val field: FieldName
        get() = when (this) {
            Stride -> FieldName.Stride
            Fuel -> FieldName.Fuel
            Dusk -> FieldName.Dusk
        }
}

/** The energy the current screen belongs to. Components default their accent to it. */
public val LocalEnergy: ProvidableCompositionLocal<Energy> = compositionLocalOf { Energy.Stride }

/** The container role of an energy: the vivid seed colour used for every filled control. */
public fun Energy.containerRole(): Role = when (this) {
    Energy.Stride -> Role.PrimaryContainer
    Energy.Fuel -> Role.TertiaryContainer
    Energy.Dusk -> Role.SecondaryContainer
}

/** The content role that sits on [containerRole]. */
public fun Energy.onContainerRole(): Role = when (this) {
    Energy.Stride -> Role.OnPrimaryContainer
    Energy.Fuel -> Role.OnTertiaryContainer
    Energy.Dusk -> Role.OnSecondaryContainer
}

/** The pale accent role of an energy, for text, icons and thin strokes on ink or paper. */
public fun Energy.accentRole(): Role = when (this) {
    Energy.Stride -> Role.Primary
    Energy.Fuel -> Role.Tertiary
    Energy.Dusk -> Role.Secondary
}

/** The content role that sits on [accentRole]. */
public fun Energy.onAccentRole(): Role = when (this) {
    Energy.Stride -> Role.OnPrimary
    Energy.Fuel -> Role.OnTertiary
    Energy.Dusk -> Role.OnSecondary
}

/** The filled container role of an energy, for tiles, badges and the selected tab blob. */
public fun ColorScheme.energyContainer(energy: Energy): Color = when (energy) {
    Energy.Stride -> primaryContainer
    Energy.Fuel -> tertiaryContainer
    Energy.Dusk -> secondaryContainer
}

/** The content role that sits on [energyContainer]. */
public fun ColorScheme.energyOnContainer(energy: Energy): Color = when (energy) {
    Energy.Stride -> onPrimaryContainer
    Energy.Fuel -> onTertiaryContainer
    Energy.Dusk -> onSecondaryContainer
}

/** The accent role of an energy, for strokes, charts and icons on surfaces. */
public fun ColorScheme.energyAccent(energy: Energy): Color = when (energy) {
    Energy.Stride -> primary
    Energy.Fuel -> tertiary
    Energy.Dusk -> secondary
}

/** The content role that sits on [energyAccent]. */
public fun ColorScheme.energyOnAccent(energy: Energy): Color = when (energy) {
    Energy.Stride -> onPrimary
    Energy.Fuel -> onTertiary
    Energy.Dusk -> onSecondary
}

/** The four field stop colours, deep, mid, vivid and highlight, for the active scheme. */
public fun GeneratedTokens.FieldToken.stops(dark: Boolean): List<Color> =
    (if (dark) this.dark else this.light).map { colorFromArgb(it) }

/** The field tokens for a [FieldName]. */
public fun GeneratedTokens.Fields.token(field: FieldName): GeneratedTokens.FieldToken = when (field) {
    FieldName.Stride -> GeneratedTokens.Fields.stride
    FieldName.Fuel -> GeneratedTokens.Fields.fuel
    FieldName.Dusk -> GeneratedTokens.Fields.dusk
    FieldName.Dawn -> GeneratedTokens.Fields.dawn
}

internal fun colorFromArgb(argb: Long): Color = Color(argb)
