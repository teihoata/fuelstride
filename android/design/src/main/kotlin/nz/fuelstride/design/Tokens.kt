@file:Suppress("MagicNumber")
@file:OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)

package nz.fuelstride.design

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontVariation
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
    InverseOnSurface,
    OnField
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
    Role.OnField -> colorFromArgb(GeneratedTokens.Fields.stride.onField)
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
    Role.OnField -> Role.OnField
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
    LabelSmall,
    Hero,
    HeroSmall,
    Statement,
    Eyebrow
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
    TextRole.Hero -> GeneratedTokens.TypeScale.hero.toTextStyle()
    TextRole.HeroSmall -> GeneratedTokens.TypeScale.heroSmall.toTextStyle()
    TextRole.Statement -> GeneratedTokens.TypeScale.statement.toTextStyle()
    TextRole.Eyebrow -> GeneratedTokens.TypeScale.eyebrow.toTextStyle()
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

/**
 * Roboto Flex, bundled in the design module under the Open Font Licence (see
 * `assets/licenses/roboto-flex-OFL.txt`), with the weight and width axes set per style
 * (docs/DESIGN_LANGUAGE.md §4). The expanded width is Roboto Flex's `wdth` 151, the maximum.
 */
public object FuelstrideFonts {
    private const val NORMAL_WIDTH: Float = 100f
    private const val EXPANDED_WIDTH: Float = 151f
    private val WEIGHTS: List<Int> = listOf(400, 500, 600, 700, 800)

    private fun font(weight: Int, expanded: Boolean): Font = Font(
        resId = R.font.roboto_flex,
        weight = FontWeight(weight),
        style = FontStyle.Normal,
        variationSettings = FontVariation.Settings(
            FontVariation.weight(weight),
            FontVariation.width(if (expanded) EXPANDED_WIDTH else NORMAL_WIDTH)
        )
    )

    /** Roboto Flex at its normal width, the body and heading family. */
    public val normal: FontFamily = FontFamily(WEIGHTS.map { font(it, expanded = false) })

    /** Roboto Flex at its expanded width, for `hero`, `heroSmall` and `statement`. */
    public val expanded: FontFamily = FontFamily(WEIGHTS.map { font(it, expanded = true) })
}

/** Builds a Material 3 [Typography] from the generated type tokens in Roboto Flex. */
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

/** Converts a generated type token into a Compose [TextStyle] with the Roboto Flex axes set. */
public fun GeneratedTokens.TypeStyleToken.toTextStyle(): TextStyle = TextStyle(
    fontFamily = if (width == GeneratedTokens.TextWidth.EXPANDED) FuelstrideFonts.expanded else FuelstrideFonts.normal,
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
