@file:Suppress("TooManyFunctions")

package nz.fuelstride.design

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface as M3Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

private val EDGE_WIDTH = 6.dp

/**
 * An opaque content card using the `lg` radius and 16dp padding. No shadows.
 */
@Composable
public fun Card(
    modifier: Modifier = Modifier,
    tonalLevel: SurfaceLevel = SurfaceLevel.Low,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        tonalLevel = tonalLevel,
        modifier = if (onClick != null) modifier.pressSquash() else modifier,
        shape = FuelstrideTokens.cardShape,
        onClick = onClick
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(LocalSpacing.current.cardPadding),
            content = content
        )
    }
}

/**
 * A hero card with the asymmetric corners of docs/DESIGN_LANGUAGE.md §3: `xl` on the
 * top-leading and bottom-trailing corners, `lg` on the other two. At most one per screen.
 */
@Composable
public fun HeroCard(
    modifier: Modifier = Modifier,
    tonalLevel: SurfaceLevel = SurfaceLevel.Low,
    onClick: (() -> Unit)? = null,
    edgeZone: Int? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val dark = LocalDarkTheme.current
    val zoneColours = listOf(
        GeneratedTokens.HeartRateZones.zone1,
        GeneratedTokens.HeartRateZones.zone2,
        GeneratedTokens.HeartRateZones.zone3,
        GeneratedTokens.HeartRateZones.zone4,
        GeneratedTokens.HeartRateZones.zone5
    )
    // The intensity edge: a 6 dp bar in the zone colour of the session's target (§9.2).
    val edge = edgeZone?.let { zoneColours.getOrNull(it - 1) }?.colorFor(dark)
    Surface(
        tonalLevel = tonalLevel,
        modifier = if (onClick != null) modifier.pressSquash() else modifier,
        shape = FuelstrideShapes.heroCard,
        onClick = onClick
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .drawBehind {
                    if (edge != null) {
                        val width = EDGE_WIDTH.toPx()
                        val x = if (layoutDirection == LayoutDirection.Rtl) size.width - width else 0f
                        drawRect(color = edge, topLeft = Offset(x, 0f), size = Size(width, size.height))
                    }
                }
                .padding(LocalSpacing.current.cardPadding),
            content = content
        )
    }
}

/**
 * A grouped card of [ListRow]s. The group clips its children to the card radius so only the first
 * and last rows carry the rounded corners.
 */
@Composable
public fun ListGroup(
    modifier: Modifier = Modifier,
    tonalLevel: SurfaceLevel = SurfaceLevel.Low,
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        tonalLevel = tonalLevel,
        modifier = modifier.fillMaxWidth(),
        shape = FuelstrideTokens.cardShape
    ) {
        Column(content = content)
    }
}

/**
 * One row inside a [ListGroup], at least 56dp tall with a 48dp minimum touch target.
 */
@Suppress("LongParameterList")
@Composable
public fun ListRow(
    headline: String,
    modifier: Modifier = Modifier,
    supportingText: String? = null,
    leadingSymbol: ImageVector? = null,
    trailingSymbol: ImageVector? = null,
    trailingDescription: String? = null,
    trailingText: String? = null,
    onClick: (() -> Unit)? = null,
    enabled: Boolean = true,
    leadingEnergy: Energy? = null,
    supportingDescription: String? = null
) {
    val rowModifier = if (onClick != null) {
        modifier
            .pressSquash(enabled = enabled)
            .clickable(
                enabled = enabled,
                role = SemanticsRole.Button,
                onClick = onClick
            )
    } else {
        modifier.semantics(mergeDescendants = true) {}
    }
    Row(
        modifier = rowModifier
            .fillMaxWidth()
            .heightIn(min = 56.dp)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (leadingSymbol != null) ListRowLeading(leadingSymbol, leadingEnergy)
        Column(modifier = Modifier.weight(1f)) {
            Text(text = headline, role = TextRole.BodyLarge, colorRole = Role.OnSurface)
            if (supportingText != null) {
                Text(
                    text = supportingText,
                    modifier = if (supportingDescription != null) {
                        Modifier.semantics { contentDescription = supportingDescription }
                    } else {
                        Modifier
                    },
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
        if (trailingText != null) {
            Text(
                text = trailingText,
                role = TextRole.LabelLarge,
                colorRole = Role.OnSurfaceVariant,
                tabularNumbers = true
            )
        }
        if (trailingSymbol != null) {
            Icon(
                symbol = trailingSymbol,
                contentDescription = trailingDescription,
                tintRole = Role.OnSurfaceVariant
            )
        }
    }
}

/** The symbol a row leads with: a filled scallop in its energy, or a quiet circle. */
@Composable
private fun ListRowLeading(symbol: ImageVector, energy: Energy?) {
    if (energy != null) {
        // Decoration: the headline says what the row is.
        Box(modifier = Modifier.clearAndSetSemantics {}) {
            ScallopBadge(contentDescription = "", symbol = symbol, filled = true, energy = energy, size = 44.dp)
        }
    } else {
        Box(
            modifier = Modifier
                .size(40.dp)
                .background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(symbol = symbol, contentDescription = null, size = 22.dp, tintRole = Role.Primary)
        }
    }
}

/**
 * A themed Material 3 modal bottom sheet with a title header and close button.
 */
@Suppress("LongMethod")
@OptIn(ExperimentalMaterial3Api::class)
@Composable
public fun Sheet(
    visible: Boolean,
    onDismissRequest: () -> Unit,
    title: String,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    if (!visible) return
    val colorScheme = MaterialTheme.colorScheme
    val sheetShape = RoundedCornerShape(
        topStart = GeneratedTokens.Shape.lg.dp,
        topEnd = GeneratedTokens.Shape.lg.dp
    )
    ModalBottomSheet(
        onDismissRequest = onDismissRequest,
        modifier = modifier,
        shape = sheetShape,
        containerColor = androidx.compose.ui.graphics.Color.Transparent,
        contentColor = colorScheme.onSurface,
        dragHandle = null
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            GlassSurface(
                modifier = Modifier.fillMaxWidth(),
                shape = sheetShape,
                glassState = LocalGlassState.current
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(width = 32.dp, height = 4.dp)
                            .background(colorScheme.onSurfaceVariant, FuelstrideTokens.fullShape)
                            .align(Alignment.CenterHorizontally)
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .padding(horizontal = 16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = title,
                            modifier = Modifier
                                .weight(1f)
                                .semantics { heading() },
                            role = TextRole.TitleLarge,
                            colorRole = Role.OnSurface
                        )
                        IconButton(
                            symbol = FuelstrideSymbols.Close,
                            contentDescription = "Close sheet",
                            onClick = onDismissRequest
                        )
                    }
                }
            }
            Surface(
                tonalLevel = SurfaceLevel.Low,
                modifier = Modifier.fillMaxWidth(),
                shape = RectangleShape
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp)
                        .padding(top = 12.dp, bottom = 24.dp)
                ) {
                    content()
                }
            }
        }
    }
}

/**
 * An inline tonal banner for a notice or prompt, with an optional action.
 */
@Composable
public fun Banner(
    title: String,
    modifier: Modifier = Modifier,
    message: String? = null,
    symbol: ImageVector = FuelstrideSymbols.Info,
    role: Role = Role.PrimaryContainer,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    val colorScheme = MaterialTheme.colorScheme
    M3Surface(
        modifier = modifier
            .fillMaxWidth()
            .semantics { liveRegion = LiveRegionMode.Polite },
        shape = FuelstrideTokens.fieldShape,
        color = colorScheme.colorFor(role),
        contentColor = colorScheme.colorFor(role.onRole()),
        tonalElevation = 0.dp,
        shadowElevation = 0.dp
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp)
        ) {
            Row(
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Icon(
                    symbol = symbol,
                    contentDescription = null,
                    tintRole = role.onRole()
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        role = TextRole.TitleSmall,
                        colorRole = role.onRole()
                    )
                    if (message != null) {
                        Text(
                            text = message,
                            modifier = Modifier.padding(top = 2.dp),
                            role = TextRole.BodySmall,
                            colorRole = role.onRole()
                        )
                    }
                }
            }
            if (actionLabel != null && onAction != null) {
                Button(
                    text = actionLabel,
                    onClick = onAction,
                    modifier = Modifier
                        .align(Alignment.End)
                        .padding(top = 4.dp),
                    style = ButtonStyle.Text,
                    role = role.onRole()
                )
            }
        }
    }
}

/**
 * A glass toast for transient feedback. Opaque `surfaceContainerHigh` when glass is unavailable.
 */
@Composable
public fun Toast(
    message: String,
    modifier: Modifier = Modifier,
    symbol: ImageVector = FuelstrideSymbols.Info,
    glassState: GlassState? = LocalGlassState.current,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    GlassSurface(
        modifier = modifier.semantics(mergeDescendants = true) {
            liveRegion = LiveRegionMode.Polite
        },
        shape = FuelstrideTokens.fullShape,
        glassState = glassState
    ) {
        Row(
            modifier = Modifier
                .heightIn(min = 48.dp)
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(
                symbol = symbol,
                contentDescription = null,
                size = 20.dp,
                tintRole = Role.OnSurfaceVariant
            )
            Text(
                text = message,
                modifier = Modifier.weight(1f, fill = false),
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurface
            )
            if (actionLabel != null && onAction != null) {
                Button(text = actionLabel, onClick = onAction, style = ButtonStyle.Text, role = Role.OnSurface)
            }
        }
    }
}

/** The large energy shape an empty or error state shows (docs/DESIGN_LANGUAGE.md §8). */
public enum class StateShape {
    Scallop,
    Arc,
    Chevron
}

/**
 * The shared empty state: a [Statement], one large shape in the screen's energy and one action.
 */
@Suppress("LongParameterList", "UNUSED_PARAMETER")
@Composable
public fun EmptyState(
    title: String,
    modifier: Modifier = Modifier,
    message: String? = null,
    symbol: ImageVector? = null,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    energy: Energy = LocalEnergy.current,
    shape: StateShape = StateShape.Scallop
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        StateIllustration(shape = shape, energy = energy)
        Statement(
            text = title,
            modifier = Modifier
                .padding(top = 24.dp)
                .semantics { heading() },
            colorRole = Role.OnSurface,
            textAlign = TextAlign.Center
        )
        if (message != null) {
            Text(
                text = message,
                modifier = Modifier.padding(top = 12.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant,
                textAlign = TextAlign.Center
            )
        }
        if (actionLabel != null && onAction != null) {
            Button(
                text = actionLabel,
                onClick = onAction,
                modifier = Modifier.padding(top = 24.dp),
                role = energy.containerRole()
            )
        }
    }
}

/**
 * The shared error state with a retry action: a [Statement], one large shape in the screen's
 * energy and one action.
 */
@Suppress("LongParameterList")
@Composable
public fun ErrorState(
    title: String,
    message: String,
    modifier: Modifier = Modifier,
    retryLabel: String = "Try again",
    onRetry: (() -> Unit)? = null,
    energy: Energy = LocalEnergy.current,
    shape: StateShape = StateShape.Arc
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(24.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        StateIllustration(shape = shape, energy = energy)
        Statement(
            text = title,
            modifier = Modifier
                .padding(top = 24.dp)
                .semantics { heading() },
            colorRole = Role.OnSurface,
            textAlign = TextAlign.Center
        )
        Text(
            text = message,
            modifier = Modifier.padding(top = 12.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant,
            textAlign = TextAlign.Center
        )
        if (onRetry != null) {
            Button(
                text = retryLabel,
                onClick = onRetry,
                modifier = Modifier.padding(top = 24.dp),
                style = ButtonStyle.Filled,
                role = energy.containerRole()
            )
        }
    }
}

@Composable
private fun StateIllustration(shape: StateShape, energy: Energy) {
    val colorScheme = MaterialTheme.colorScheme
    val container = colorScheme.energyContainer(energy)
    val accent = colorScheme.energyAccent(energy)
    when (shape) {
        StateShape.Scallop -> Box(
            modifier = Modifier.size(128.dp),
            contentAlignment = Alignment.Center
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(container, FuelstrideShapes.scallop)
            )
            Box(
                modifier = Modifier
                    .size(78.dp)
                    .background(colorScheme.surface, FuelstrideShapes.scallop)
            )
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .background(container, FuelstrideShapes.scallop)
            )
        }

        StateShape.Arc -> Canvas(modifier = Modifier.size(128.dp)) {
            val stroke = 18.dp.toPx()
            val inset = stroke / 2f + 2.dp.toPx()
            val arcSize = Size(size.width - inset * 2f, size.height - inset * 2f)
            drawArc(
                color = container.copy(alpha = 0.35f),
                startAngle = 135f,
                sweepAngle = 270f,
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = arcSize,
                style = Stroke(width = stroke, cap = StrokeCap.Round)
            )
            drawArc(
                color = accent,
                startAngle = 135f,
                sweepAngle = 190f,
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = arcSize,
                style = Stroke(width = stroke, cap = StrokeCap.Round)
            )
        }

        StateShape.Chevron -> Image(
            imageVector = GeneratedGlyphs.AppMarkFilled,
            contentDescription = null,
            colorFilter = ColorFilter.tint(accent),
            modifier = Modifier.size(112.dp)
        )
    }
}
