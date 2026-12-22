@file:Suppress("TooManyFunctions")

package nz.fuelstride.design

import android.content.Context
import android.os.Build
import android.os.PowerManager
import android.view.WindowManager
import androidx.annotation.RequiresApi
import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.SpringSpec
import androidx.compose.animation.core.TweenSpec
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ProvidableCompositionLocal
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity

/** The user's appearance choice. */
public enum class Appearance {
    /** Follow the system light or dark setting. */
    System,
    Light,
    Dark
}

/**
 * The appearance settings the person chooses in Settings: seed colour, light or dark, and whether
 * Android 12+ wallpaper colour is switched on. Brand colour is the default; wallpaper colour is
 * an opt-in that drives only the `primary` family (docs/DESIGN_LANGUAGE.md §1.5).
 */
public data class ThemeSettings(
    public val seed: GeneratedTokens.Seed = GeneratedTokens.Seed.BRAND,
    public val appearance: Appearance = Appearance.System,
    public val dynamicColor: Boolean = false
)

/** Whether the active scheme is dark. */
public val LocalDarkTheme: ProvidableCompositionLocal<Boolean> = compositionLocalOf { false }

/** Whether movement should be replaced by a short cross-fade. */
public val LocalReduceMotion: ProvidableCompositionLocal<Boolean> = compositionLocalOf { false }

/** Whether chrome should be opaque instead of blurred glass. */
public val LocalReduceTransparency: ProvidableCompositionLocal<Boolean> = compositionLocalOf { false }

/** The spacing scale for the current theme. */
public val LocalSpacing: ProvidableCompositionLocal<Spacing> = compositionLocalOf { FuelstrideTokens.spacing }

/** Whether the generated seed scheme or system dynamic colour should be used. */
public fun useDynamicColor(settings: ThemeSettings, sdkInt: Int = Build.VERSION.SDK_INT): Boolean =
    settings.dynamicColor && sdkInt >= Build.VERSION_CODES.S

/** Resolves the light or dark choice against the system setting. */
public fun resolveDarkTheme(appearance: Appearance, systemDark: Boolean): Boolean = when (appearance) {
    Appearance.System -> systemDark
    Appearance.Light -> false
    Appearance.Dark -> true
}

/** Converts a generated scheme into a Material 3 [ColorScheme]. */
public fun GeneratedTokens.ColorScheme.toColorScheme(): ColorScheme = ColorScheme(
    primary = color(primary),
    onPrimary = color(onPrimary),
    primaryContainer = color(primaryContainer),
    onPrimaryContainer = color(onPrimaryContainer),
    inversePrimary = color(primaryContainer),
    secondary = color(secondary),
    onSecondary = color(onSecondary),
    secondaryContainer = color(secondaryContainer),
    onSecondaryContainer = color(onSecondaryContainer),
    tertiary = color(tertiary),
    onTertiary = color(onTertiary),
    tertiaryContainer = color(tertiaryContainer),
    onTertiaryContainer = color(onTertiaryContainer),
    error = color(error),
    onError = color(onError),
    errorContainer = color(errorContainer),
    onErrorContainer = color(onErrorContainer),
    background = color(surface),
    onBackground = color(onSurface),
    surface = color(surface),
    onSurface = color(onSurface),
    surfaceVariant = color(surfaceContainerHighest),
    onSurfaceVariant = color(onSurfaceVariant),
    surfaceTint = color(primary),
    inverseSurface = color(inverseSurface),
    inverseOnSurface = color(inverseOnSurface),
    outline = color(outline),
    outlineVariant = color(outlineVariant),
    scrim = color(scrim),
    surfaceBright = color(surfaceContainerHighest),
    surfaceDim = color(surfaceContainerLowest),
    surfaceContainerLowest = color(surfaceContainerLowest),
    surfaceContainerLow = color(surfaceContainerLow),
    surfaceContainer = color(surfaceContainer),
    surfaceContainerHigh = color(surfaceContainerHigh),
    surfaceContainerHighest = color(surfaceContainerHighest),
    primaryFixed = color(primaryContainer),
    primaryFixedDim = color(primary),
    onPrimaryFixed = color(onPrimaryContainer),
    onPrimaryFixedVariant = color(onPrimary),
    secondaryFixed = color(secondaryContainer),
    secondaryFixedDim = color(secondary),
    onSecondaryFixed = color(onSecondaryContainer),
    onSecondaryFixedVariant = color(onSecondary),
    tertiaryFixed = color(tertiaryContainer),
    tertiaryFixedDim = color(tertiary),
    onTertiaryFixed = color(onTertiaryContainer),
    onTertiaryFixedVariant = color(onTertiary)
)

private fun color(argb: Long): androidx.compose.ui.graphics.Color = androidx.compose.ui.graphics.Color(argb)

/**
 * Whether the system asks apps to reduce motion (animator duration scale is zero).
 */
@Composable
public fun systemReduceMotion(): Boolean {
    val context = LocalContext.current
    return remember(context) { !android.animation.ValueAnimator.areAnimatorsEnabled() }
}

/**
 * Whether the system has disabled cross-window blur (Android 16's "Reduce blur effects" and some
 * manufacturers' reduce transparency settings turn this off), or battery saver asks apps to avoid
 * blurring.
 */
@Composable
public fun systemReduceTransparency(): Boolean {
    val context = LocalContext.current
    return remember(context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            true
        } else {
            val windowManager = context.getSystemService(WindowManager::class.java)
            val powerManager = context.getSystemService(PowerManager::class.java)
            val blurDisabled = windowManager != null && !windowManager.isCrossWindowBlurEnabled
            val powerSaving = powerManager?.isPowerSaveMode == true
            blurDisabled || powerSaving
        }
    }
}

/**
 * The Fuelstride Material 3 theme.
 *
 * Uses Android 12+ dynamic colour when enabled in [ThemeSettings], and the generated seed scheme
 * otherwise. Light and dark follow [ThemeSettings.appearance] and the system setting.
 */
@Composable
public fun FuelstrideTheme(
    settings: ThemeSettings = ThemeSettings(),
    reduceMotion: Boolean = systemReduceMotion(),
    reduceTransparency: Boolean = systemReduceTransparency(),
    content: @Composable () -> Unit
) {
    val context = LocalContext.current
    val systemDark = isSystemInDarkTheme()
    val darkTheme = resolveDarkTheme(settings.appearance, systemDark)
    val colorScheme = remember(settings, darkTheme, context) {
        val base = if (darkTheme) {
            GeneratedTokens.darkSchemes.getValue(settings.seed).toColorScheme()
        } else {
            GeneratedTokens.lightSchemes.getValue(settings.seed).toColorScheme()
        }
        if (settings.dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            mergeWallpaperPrimary(
                wallpaper = dynamicColorScheme(context, darkTheme),
                base = base
            )
        } else {
            base
        }
    }
    CompositionLocalProvider(
        LocalDarkTheme provides darkTheme,
        LocalReduceMotion provides reduceMotion,
        LocalReduceTransparency provides reduceTransparency,
        LocalSpacing provides FuelstrideTokens.spacing
    ) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = FuelstrideTokens.typography,
            shapes = FuelstrideTokens.shapes,
            content = content
        )
    }
}

/**
 * Compatibility overload for callers that pass the dark and dynamic flags directly.
 */
@Composable
public fun FuelstrideTheme(darkTheme: Boolean, dynamicColor: Boolean, content: @Composable () -> Unit) {
    FuelstrideTheme(
        settings = ThemeSettings(
            appearance = if (darkTheme) Appearance.Dark else Appearance.Light,
            dynamicColor = dynamicColor
        ),
        content = content
    )
}

@RequiresApi(Build.VERSION_CODES.S)
private fun dynamicColorScheme(context: Context, dark: Boolean): ColorScheme =
    if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)

/**
 * Applies the wallpaper's `primary` family only, keeping the brand's Dusk and Fuel families and
 * the ink or paper surfaces (docs/DESIGN_LANGUAGE.md §1.5).
 */
public fun mergeWallpaperPrimary(wallpaper: ColorScheme, base: ColorScheme): ColorScheme = base.copy(
    primary = wallpaper.primary,
    onPrimary = wallpaper.onPrimary,
    primaryContainer = wallpaper.primaryContainer,
    onPrimaryContainer = wallpaper.onPrimaryContainer,
    inversePrimary = wallpaper.inversePrimary,
    primaryFixed = wallpaper.primaryFixed,
    primaryFixedDim = wallpaper.primaryFixedDim,
    onPrimaryFixed = wallpaper.onPrimaryFixed,
    onPrimaryFixedVariant = wallpaper.onPrimaryFixedVariant
)

/** Motion tokens from the generated file, with reduced-motion fallbacks. */
public object FuelstrideMotion {
    private const val REDUCED_MOTION_MILLIS: Int = 150

    /** Fast spatial motion for small transitions. */
    public fun <T> spatialFast(reduceMotion: Boolean): FiniteAnimationSpec<T> =
        spec(GeneratedTokens.Motion.spatialFast, reduceMotion)

    /** Default spatial motion for shared-axis and expand transitions. */
    public fun <T> spatialDefault(reduceMotion: Boolean): FiniteAnimationSpec<T> =
        spec(GeneratedTokens.Motion.spatialDefault, reduceMotion)

    /** Effects motion for fades and colour changes. */
    public fun <T> effectsDefault(reduceMotion: Boolean): FiniteAnimationSpec<T> =
        spec(GeneratedTokens.Motion.effectsDefault, reduceMotion)

    /** Builds a spring from [token], or a short cross-fade when [reduceMotion] is on. */
    public fun <T> spec(token: GeneratedTokens.SpringToken, reduceMotion: Boolean): FiniteAnimationSpec<T> =
        if (reduceMotion) {
            TweenSpec(durationMillis = REDUCED_MOTION_MILLIS)
        } else {
            SpringSpec(dampingRatio = token.dampingRatio, stiffness = token.stiffness)
        }
}

/** Resolves a motion spec for the current reduce-motion setting. */
@Composable
public fun <T> motionSpec(token: GeneratedTokens.SpringToken): FiniteAnimationSpec<T> {
    val reduceMotion = LocalReduceMotion.current
    return remember(token, reduceMotion) {
        FuelstrideMotion.spec(token, reduceMotion)
    }
}

/** The font scale currently applied to text. */
@Composable
public fun currentFontScale(): Float = LocalDensity.current.fontScale
