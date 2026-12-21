@file:Suppress("MagicNumber")

package nz.fuelstride.design

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** The Material 3 colour roles from docs/DESIGN_LANGUAGE.md §1. */
public enum class Role {
    Primary,
    OnPrimary,
    PrimaryContainer,
    OnPrimaryContainer,
    Secondary,
    OnSecondary,
    SecondaryContainer,
    OnSecondaryContainer,
    Tertiary,
    OnTertiary,
    TertiaryContainer,
    OnTertiaryContainer,
    Error,
    OnError,
    ErrorContainer,
    OnErrorContainer,
    Surface,
    OnSurface,
    OnSurfaceVariant,
    SurfaceContainerLowest,
    SurfaceContainerLow,
    SurfaceContainer,
    SurfaceContainerHigh,
    SurfaceContainerHighest,
    Outline,
    OutlineVariant,
    Scrim,
    InverseSurface,
    InverseOnSurface
}

/** Resolves a [Role] against a Material 3 [ColorScheme]. */
@Suppress("CyclomaticComplexMethod")
public fun ColorScheme.colorFor(role: Role): Color = when (role) {
    Role.Primary -> primary
    Role.OnPrimary -> onPrimary
    Role.PrimaryContainer -> primaryContainer
    Role.OnPrimaryContainer -> onPrimaryContainer
    Role.Secondary -> secondary
    Role.OnSecondary -> onSecondary
    Role.SecondaryContainer -> secondaryContainer
    Role.OnSecondaryContainer -> onSecondaryContainer
    Role.Tertiary -> tertiary
    Role.OnTertiary -> onTertiary
    Role.TertiaryContainer -> tertiaryContainer
    Role.OnTertiaryContainer -> onTertiaryContainer
    Role.Error -> error
    Role.OnError -> onError
    Role.ErrorContainer -> errorContainer
    Role.OnErrorContainer -> onErrorContainer
    Role.Surface -> surface
    Role.OnSurface -> onSurface
    Role.OnSurfaceVariant -> onSurfaceVariant
    Role.SurfaceContainerLowest -> surfaceContainerLowest
    Role.SurfaceContainerLow -> surfaceContainerLow
    Role.SurfaceContainer -> surfaceContainer
    Role.SurfaceContainerHigh -> surfaceContainerHigh
    Role.SurfaceContainerHighest -> surfaceContainerHighest
    Role.Outline -> outline
    Role.OutlineVariant -> outlineVariant
    Role.Scrim -> scrim
    Role.InverseSurface -> inverseSurface
    Role.InverseOnSurface -> inverseOnSurface
}

/** The content role that pairs with a container role. */
@Suppress("CyclomaticComplexMethod")
public fun Role.onRole(): Role = when (this) {
    Role.Primary -> Role.OnPrimary
    Role.OnPrimary -> Role.Primary
    Role.PrimaryContainer -> Role.OnPrimaryContainer
    Role.OnPrimaryContainer -> Role.PrimaryContainer
    Role.Secondary -> Role.OnSecondary
    Role.OnSecondary -> Role.Secondary
    Role.SecondaryContainer -> Role.OnSecondaryContainer
    Role.OnSecondaryContainer -> Role.SecondaryContainer
    Role.Tertiary -> Role.OnTertiary
    Role.OnTertiary -> Role.Tertiary
    Role.TertiaryContainer -> Role.OnTertiaryContainer
    Role.OnTertiaryContainer -> Role.TertiaryContainer
    Role.Error -> Role.OnError
    Role.OnError -> Role.Error
    Role.ErrorContainer -> Role.OnErrorContainer
    Role.OnErrorContainer -> Role.ErrorContainer
    Role.InverseSurface -> Role.InverseOnSurface
    Role.InverseOnSurface -> Role.InverseSurface
    else -> Role.OnSurface
}

/** The Material 3 type scale roles from docs/DESIGN_LANGUAGE.md §4. */
public enum class TextRole {
    DisplayLarge,
    DisplayMedium,
    DisplaySmall,
    HeadlineLarge,
    HeadlineMedium,
    HeadlineSmall,
    TitleLarge,
    TitleMedium,
    TitleSmall,
    BodyLarge,
    BodyMedium,
    BodySmall,
    LabelLarge,
    LabelMedium,
    LabelSmall
}

/** Resolves a [TextRole] against the generated type scale. */
@Suppress("CyclomaticComplexMethod")
public fun TextRole.style(typography: Typography): TextStyle = when (this) {
    TextRole.DisplayLarge -> typography.displayLarge
    TextRole.DisplayMedium -> typography.displayMedium
    TextRole.DisplaySmall -> typography.displaySmall
    TextRole.HeadlineLarge -> typography.headlineLarge
    TextRole.HeadlineMedium -> typography.headlineMedium
    TextRole.HeadlineSmall -> typography.headlineSmall
    TextRole.TitleLarge -> typography.titleLarge
    TextRole.TitleMedium -> typography.titleMedium
    TextRole.TitleSmall -> typography.titleSmall
    TextRole.BodyLarge -> typography.bodyLarge
    TextRole.BodyMedium -> typography.bodyMedium
    TextRole.BodySmall -> typography.bodySmall
    TextRole.LabelLarge -> typography.labelLarge
    TextRole.LabelMedium -> typography.labelMedium
    TextRole.LabelSmall -> typography.labelSmall
}

/** The 4-point spacing scale from docs/DESIGN_LANGUAGE.md §5, in dp. */
public data class Spacing(
    public val xs: Dp = GeneratedTokens.Spacing.xs.dp,
    public val sm: Dp = GeneratedTokens.Spacing.sm.dp,
    public val md: Dp = GeneratedTokens.Spacing.md.dp,
    public val lg: Dp = GeneratedTokens.Spacing.lg.dp,
    public val xl: Dp = GeneratedTokens.Spacing.xl.dp,
    public val xxl: Dp = GeneratedTokens.Spacing.xxl.dp,
    public val xxxl: Dp = GeneratedTokens.Spacing.xxxl.dp,
    public val screenGutter: Dp = GeneratedTokens.Spacing.screenGutter.dp,
    public val cardPadding: Dp = GeneratedTokens.Spacing.cardPadding.dp,
    public val cardGap: Dp = GeneratedTokens.Spacing.cardGap.dp
)

/** Builds a Material 3 [Shapes] from the generated shape tokens. */
public fun generatedShapes(): Shapes = Shapes(
    extraSmall = RoundedCornerShape(GeneratedTokens.Shape.xs.dp),
    small = RoundedCornerShape(GeneratedTokens.Shape.sm.dp),
    medium = RoundedCornerShape(GeneratedTokens.Shape.md.dp),
    large = RoundedCornerShape(GeneratedTokens.Shape.lg.dp),
    extraLarge = RoundedCornerShape(GeneratedTokens.Shape.lg.dp)
)

/** Builds a Material 3 [Typography] from the generated type tokens. System sans only. */
public fun generatedTypography(): Typography = Typography(
    displayLarge = GeneratedTokens.TypeScale.displayLarge.toTextStyle(),
    displayMedium = GeneratedTokens.TypeScale.displayMedium.toTextStyle(),
    displaySmall = GeneratedTokens.TypeScale.displaySmall.toTextStyle(),
    headlineLarge = GeneratedTokens.TypeScale.headlineLarge.toTextStyle(),
    headlineMedium = GeneratedTokens.TypeScale.headlineMedium.toTextStyle(),
    headlineSmall = GeneratedTokens.TypeScale.headlineSmall.toTextStyle(),
    titleLarge = GeneratedTokens.TypeScale.titleLarge.toTextStyle(),
    titleMedium = GeneratedTokens.TypeScale.titleMedium.toTextStyle(),
    titleSmall = GeneratedTokens.TypeScale.titleSmall.toTextStyle(),
    bodyLarge = GeneratedTokens.TypeScale.bodyLarge.toTextStyle(),
    bodyMedium = GeneratedTokens.TypeScale.bodyMedium.toTextStyle(),
    bodySmall = GeneratedTokens.TypeScale.bodySmall.toTextStyle(),
    labelLarge = GeneratedTokens.TypeScale.labelLarge.toTextStyle(),
    labelMedium = GeneratedTokens.TypeScale.labelMedium.toTextStyle(),
    labelSmall = GeneratedTokens.TypeScale.labelSmall.toTextStyle()
)

private fun GeneratedTokens.TypeStyleToken.toTextStyle(): TextStyle = TextStyle(
    fontFamily = FontFamily.Default,
    fontWeight = FontWeight(weight),
    fontSize = size.sp,
    lineHeight = lineHeight.sp,
    letterSpacing = letterSpacing.sp
)

/** Resolves a generated data colour for the active light or dark scheme. */
public fun GeneratedTokens.DataColor.colorFor(dark: Boolean): Color = Color(if (dark) this.dark else this.light)

/** The shared shape, spacing and type tokens from the generated file. */
public object FuelstrideTokens {
    /** Material 3 shapes built from the generated radii. */
    public val shapes: Shapes = generatedShapes()

    /** Material 3 typography built from the generated type scale. */
    public val typography: Typography = generatedTypography()

    /** Spacing scale in dp. */
    public val spacing: Spacing = Spacing()

    /** Corner radius for cards and sheets. */
    public val cardShape: RoundedCornerShape = RoundedCornerShape(GeneratedTokens.Shape.lg.dp)

    /** Fully rounded shape for buttons, chips and the floating action cluster. */
    public val fullShape: RoundedCornerShape = RoundedCornerShape(GeneratedTokens.Shape.full.dp)

    /** Shape for text fields, pickers and banners. */
    public val fieldShape: RoundedCornerShape = RoundedCornerShape(GeneratedTokens.Shape.md.dp)
}
