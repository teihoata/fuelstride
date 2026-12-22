package nz.fuelstride.design

import androidx.compose.animation.core.SpringSpec
import androidx.compose.animation.core.TweenSpec
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.unit.sp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ThemeTest {
    @Test
    fun everySeedHasLightAndDarkGeneratedSchemes() {
        GeneratedTokens.Seed.entries.forEach { seed ->
            assertNotNull("light scheme for $seed", GeneratedTokens.lightSchemes[seed])
            assertNotNull("dark scheme for $seed", GeneratedTokens.darkSchemes[seed])
        }
    }

    @Test
    fun generatedSchemesConvertEveryRole() {
        GeneratedTokens.Seed.entries.forEach { seed ->
            val light = GeneratedTokens.lightSchemes.getValue(seed)
            val dark = GeneratedTokens.darkSchemes.getValue(seed)
            Role.entries.forEach { role ->
                assertEquals(
                    "$seed light $role",
                    expectedColor(light, role),
                    light.toColorScheme().colorFor(role)
                )
                assertEquals(
                    "$seed dark $role",
                    expectedColor(dark, role),
                    dark.toColorScheme().colorFor(role)
                )
            }
        }
    }

    @Test
    fun dynamicColorOnlyOnAndroid12AndLaterWhenEnabled() {
        val enabled = ThemeSettings(dynamicColor = true)
        val disabled = ThemeSettings(dynamicColor = false)
        assertTrue(useDynamicColor(enabled, sdkInt = 31))
        assertTrue(useDynamicColor(enabled, sdkInt = 36))
        assertFalse(useDynamicColor(enabled, sdkInt = 30))
        assertFalse(useDynamicColor(disabled, sdkInt = 36))
    }

    @Test
    fun appearanceResolvesAgainstSystemSetting() {
        assertTrue(resolveDarkTheme(Appearance.System, systemDark = true))
        assertFalse(resolveDarkTheme(Appearance.System, systemDark = false))
        assertTrue(resolveDarkTheme(Appearance.Dark, systemDark = false))
        assertFalse(resolveDarkTheme(Appearance.Light, systemDark = true))
    }

    @Test
    fun themeSettingsDefaultsToBrandSeedAndSystemAppearance() {
        val settings = ThemeSettings()
        assertEquals(GeneratedTokens.Seed.BRAND, settings.seed)
        assertEquals(Appearance.System, settings.appearance)
        assertFalse(settings.dynamicColor)
    }

    @Test
    fun motionUsesSpringsOrCrossFadeWhenReduced() {
        val spring = FuelstrideMotion.spatialFast<Float>(reduceMotion = false)
        assertTrue(spring is SpringSpec<Float>)
        val springSpec = spring as SpringSpec<Float>
        assertEquals(GeneratedTokens.Motion.spatialFast.dampingRatio, springSpec.dampingRatio, 0.0001f)
        assertEquals(GeneratedTokens.Motion.spatialFast.stiffness, springSpec.stiffness, 0.0001f)

        val reduced = FuelstrideMotion.spatialFast<Float>(reduceMotion = true)
        assertTrue(reduced is TweenSpec<Float>)
        val tween = reduced as TweenSpec<Float>
        assertTrue(tween.durationMillis in 1..200)
    }

    @Test
    fun typographyMatchesGeneratedTypeScale() {
        val typography = generatedTypography()
        assertEquals(GeneratedTokens.TypeScale.displayLarge.size.sp, typography.displayLarge.fontSize)
        assertEquals(GeneratedTokens.TypeScale.headlineSmall.lineHeight.sp, typography.headlineSmall.lineHeight)
        assertEquals(GeneratedTokens.TypeScale.bodyLarge.size.sp, typography.bodyLarge.fontSize)
        assertEquals(GeneratedTokens.TypeScale.labelLarge.weight, typography.labelLarge.fontWeight?.weight)
        assertEquals(GeneratedTokens.TypeScale.bodySmall.size.sp, typography.bodySmall.fontSize)
        assertEquals(GeneratedTokens.TypeScale.titleMedium.letterSpacing.sp, typography.titleMedium.letterSpacing)
    }

    @Test
    fun rolesPairWithTheirContentRoles() {
        assertEquals(Role.OnPrimary, Role.Primary.onRole())
        assertEquals(Role.OnPrimaryContainer, Role.PrimaryContainer.onRole())
        assertEquals(Role.OnErrorContainer, Role.ErrorContainer.onRole())
        assertEquals(Role.OnSurface, Role.SurfaceContainer.onRole())
        assertEquals(Role.InverseOnSurface, Role.InverseSurface.onRole())
    }

    @Test
    fun dataColoursResolveForLightAndDark() {
        val zone = GeneratedTokens.HeartRateZones.zone1
        assertEquals(Color(zone.light), zone.colorFor(dark = false))
        assertEquals(Color(zone.dark), zone.colorFor(dark = true))
    }

    @Test
    fun symbolsAreMappedAndNonEmpty() {
        val symbols = listOf(
            FuelstrideSymbols.Today,
            FuelstrideSymbols.TabTrain,
            FuelstrideSymbols.TabFuel,
            FuelstrideSymbols.TabShop,
            FuelstrideSymbols.TabCoach,
            FuelstrideSymbols.Settings,
            FuelstrideSymbols.Inbox,
            FuelstrideSymbols.Error
        )
        symbols.forEach { symbol ->
            assertTrue(symbol.name.isNotBlank())
            assertTrue(symbol.root.size > 0)
        }
        assertEquals(FuelstrideSymbols.DirectionsRun, FuelstrideSymbols.TabTrain)
        assertEquals(FuelstrideSymbols.Restaurant, FuelstrideSymbols.TabFuel)
        assertEquals(FuelstrideSymbols.ShoppingBasket, FuelstrideSymbols.TabShop)
        assertEquals(FuelstrideSymbols.SmartToy, FuelstrideSymbols.TabCoach)
    }

    @Test
    fun hapticsUseSelectionTickSuccessAndWarningFeedback() {
        val recorder = RecordingHapticFeedback()
        val haptics = FuelstrideHaptics(recorder)
        haptics.selection()
        haptics.tick()
        haptics.success()
        haptics.warning()
        assertEquals(
            listOf(
                HapticFeedbackType.SegmentTick,
                HapticFeedbackType.TextHandleMove,
                HapticFeedbackType.Confirm,
                HapticFeedbackType.Reject
            ),
            recorder.types
        )
    }

    @Test
    fun wallpaperDrivesOnlyThePrimaryFamily() {
        val baseLight = GeneratedTokens.lightSchemes.getValue(GeneratedTokens.Seed.BRAND).toColorScheme()
        val wallpaperLight = GeneratedTokens.lightSchemes.getValue(GeneratedTokens.Seed.OCEAN).toColorScheme()
        val mergedLight = mergeWallpaperPrimary(wallpaperLight, baseLight)
        assertEquals(wallpaperLight.primary, mergedLight.primary)
        assertEquals(wallpaperLight.onPrimary, mergedLight.onPrimary)
        assertEquals(wallpaperLight.primaryContainer, mergedLight.primaryContainer)
        assertEquals(wallpaperLight.onPrimaryContainer, mergedLight.onPrimaryContainer)
        assertEquals(baseLight.secondary, mergedLight.secondary)
        assertEquals(baseLight.secondaryContainer, mergedLight.secondaryContainer)
        assertEquals(baseLight.tertiary, mergedLight.tertiary)
        assertEquals(baseLight.tertiaryContainer, mergedLight.tertiaryContainer)
        assertEquals(baseLight.surface, mergedLight.surface)

        val baseDark = GeneratedTokens.darkSchemes.getValue(GeneratedTokens.Seed.BRAND).toColorScheme()
        val wallpaperDark = GeneratedTokens.darkSchemes.getValue(GeneratedTokens.Seed.ROSE).toColorScheme()
        val mergedDark = mergeWallpaperPrimary(wallpaperDark, baseDark)
        assertEquals(wallpaperDark.primaryContainer, mergedDark.primaryContainer)
        assertEquals(baseDark.secondaryContainer, mergedDark.secondaryContainer)
        assertEquals(baseDark.tertiaryContainer, mergedDark.tertiaryContainer)
        assertEquals(baseDark.surfaceContainerHighest, mergedDark.surfaceContainerHighest)
    }

    @Test
    fun motionBouncyAndReducedCrossFadeRespectReduceMotion() {
        val bouncy = FuelstrideMotionDefaults.bouncy<Float>(reduceMotion = false)
        assertTrue(bouncy is SpringSpec<Float>)
        assertEquals(GeneratedTokens.Motion.spatialBouncy.dampingRatio, (bouncy as SpringSpec<Float>).dampingRatio)
        assertEquals(GeneratedTokens.Motion.spatialBouncy.stiffness, bouncy.stiffness)
        val reduced = FuelstrideMotion.spatialDefault<Float>(reduceMotion = true)
        assertTrue(reduced is TweenSpec<Float>)
        assertEquals(150, (reduced as TweenSpec<Float>).durationMillis)
    }

    @Test
    fun runtimeFieldShaderOnlyOnAndroid13WithoutReduceMotionOrPowerSaving() {
        assertTrue(shouldUseRuntimeFieldShader(33, reduceMotion = false, powerSaving = false, inspection = false))
        assertTrue(shouldUseRuntimeFieldShader(36, reduceMotion = false, powerSaving = false, inspection = false))
        assertFalse(shouldUseRuntimeFieldShader(32, reduceMotion = false, powerSaving = false, inspection = false))
        assertFalse(shouldUseRuntimeFieldShader(36, reduceMotion = true, powerSaving = false, inspection = false))
        assertFalse(shouldUseRuntimeFieldShader(36, reduceMotion = false, powerSaving = true, inspection = false))
        assertFalse(shouldUseRuntimeFieldShader(36, reduceMotion = false, powerSaving = false, inspection = true))
        assertFalse(
            shouldUseRuntimeFieldShader(
                36,
                reduceMotion = false,
                powerSaving = false,
                inspection = false,
                resumed = false
            )
        )
    }

    @Suppress("CyclomaticComplexMethod")
    private fun expectedColor(scheme: GeneratedTokens.ColorScheme, role: Role): Color {
        val argb = when (role) {
            Role.Primary -> scheme.primary
            Role.OnPrimary -> scheme.onPrimary
            Role.PrimaryContainer -> scheme.primaryContainer
            Role.OnPrimaryContainer -> scheme.onPrimaryContainer
            Role.Secondary -> scheme.secondary
            Role.OnSecondary -> scheme.onSecondary
            Role.SecondaryContainer -> scheme.secondaryContainer
            Role.OnSecondaryContainer -> scheme.onSecondaryContainer
            Role.Tertiary -> scheme.tertiary
            Role.OnTertiary -> scheme.onTertiary
            Role.TertiaryContainer -> scheme.tertiaryContainer
            Role.OnTertiaryContainer -> scheme.onTertiaryContainer
            Role.Error -> scheme.error
            Role.OnError -> scheme.onError
            Role.ErrorContainer -> scheme.errorContainer
            Role.OnErrorContainer -> scheme.onErrorContainer
            Role.Surface -> scheme.surface
            Role.OnSurface -> scheme.onSurface
            Role.OnSurfaceVariant -> scheme.onSurfaceVariant
            Role.SurfaceContainerLowest -> scheme.surfaceContainerLowest
            Role.SurfaceContainerLow -> scheme.surfaceContainerLow
            Role.SurfaceContainer -> scheme.surfaceContainer
            Role.SurfaceContainerHigh -> scheme.surfaceContainerHigh
            Role.SurfaceContainerHighest -> scheme.surfaceContainerHighest
            Role.Outline -> scheme.outline
            Role.OutlineVariant -> scheme.outlineVariant
            Role.Scrim -> scheme.scrim
            Role.InverseSurface -> scheme.inverseSurface
            Role.InverseOnSurface -> scheme.inverseOnSurface
            Role.OnField -> GeneratedTokens.Fields.stride.onField
        }
        return Color(argb)
    }
}

private class RecordingHapticFeedback : HapticFeedback {
    val types = mutableListOf<HapticFeedbackType>()

    override fun performHapticFeedback(hapticFeedbackType: HapticFeedbackType) {
        types += hapticFeedbackType
    }
}
