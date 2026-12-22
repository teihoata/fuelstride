@file:Suppress("MagicNumber", "TooManyFunctions")

package nz.fuelstride.design

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text as M3Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import java.util.Locale
import kotlin.math.pow

/**
 * A paper-toned till receipt card with perforated top and bottom edges. In the dark scheme it is
 * paper (the light surface colour with dark text); in the light scheme it is
 * `surfaceContainerLowest` with an `outlineVariant` hairline following its edge, perforations
 * included (docs/DESIGN_LANGUAGE.md §1.2, §8 and §9.4).
 */
@Composable
public fun ReceiptList(
    modifier: Modifier = Modifier,
    header: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val dark = LocalDarkTheme.current
    val paper = remember { GeneratedTokens.lightSchemes.getValue(GeneratedTokens.Seed.BRAND).toColorScheme() }
    val typography = MaterialTheme.typography
    val shapes = MaterialTheme.shapes
    val shape = remember { PerforatedReceiptShape() }
    val background = if (dark) paper.surface else paper.surfaceContainerLowest
    val hairline = if (dark) Color.Transparent else paper.outlineVariant
    CompositionLocalProvider(LocalDarkTheme provides false) {
        MaterialTheme(colorScheme = paper, typography = typography, shapes = shapes) {
            Column(
                modifier = modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .background(background)
                    .drawBehind {
                        if (hairline.alpha > 0f) {
                            drawPath(
                                path = shape.createPath(size, this),
                                color = hairline,
                                style = Stroke(width = 2.dp.toPx())
                            )
                        }
                    }
                    .padding(horizontal = 18.dp)
                    .padding(top = 20.dp, bottom = 24.dp)
            ) {
                if (header != null) {
                    header()
                }
                content()
            }
        }
    }
}

/** A shape with semicircular tear perforations along the top and bottom edges. */
public class PerforatedReceiptShape(private val notchWidth: Dp = 14.dp, private val notchDepth: Dp = 5.dp) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline =
        Outline.Generic(createPath(size, density))

    internal fun createPath(size: Size, density: Density): Path {
        val width = with(density) { notchWidth.toPx() }
        val depth = with(density) { notchDepth.toPx() }
        val path = Path()
        path.moveTo(0f, 0f)
        var x = 0f
        while (x < size.width) {
            val end = minOf(x + width, size.width)
            val mid = (x + end) / 2f
            path.quadraticTo(mid, depth * 2f, end, 0f)
            x = end
        }
        path.lineTo(size.width, size.height)
        x = size.width
        while (x > 0f) {
            val start = maxOf(x - width, 0f)
            val mid = (x + start) / 2f
            path.quadraticTo(mid, size.height - depth * 2f, start, size.height)
            x = start
        }
        path.close()
        return path
    }
}

/** An aisle tab in its fixed aisle colour, with contrast-safe text. */
@Composable
public fun ReceiptAisleHeader(aisle: Aisle, modifier: Modifier = Modifier, label: String = aisle.label) {
    val background = aisle.token.colorFor(dark = false)
    val ink = contrastTextFor(background)
    Box(modifier = modifier.padding(top = 12.dp, bottom = 4.dp).semantics { heading() }) {
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(GeneratedTokens.Shape.xs.dp))
                .background(background)
                .padding(horizontal = 10.dp, vertical = 3.dp)
        ) {
            M3Text(
                text = label.uppercase(Locale.ROOT),
                style = TextRole.Eyebrow.style(MaterialTheme.typography),
                color = ink
            )
        }
    }
}

/** Picks paper ink or white, whichever is legible on [background]. */
public fun contrastTextFor(background: Color): Color {
    val ink = colorFromArgb(GeneratedTokens.lightSchemes.getValue(GeneratedTokens.Seed.BRAND).onSurface)
    val white = Color.White
    return if (contrastRatio(background, ink) >= contrastRatio(background, white)) ink else white
}

private fun contrastRatio(first: Color, second: Color): Float {
    val light = maxOf(luminance(first), luminance(second))
    val dark = minOf(luminance(first), luminance(second))
    return (light + 0.05f) / (dark + 0.05f)
}

private fun luminance(color: Color): Float {
    fun channel(value: Float): Float = if (value <= 0.03928f) value / 12.92f else ((value + 0.055f) / 1.055f).pow(2.4f)
    return 0.2126f * channel(color.red) + 0.7152f * channel(color.green) + 0.0722f * channel(color.blue)
}

/** The one side action a [ReceiptRow] can carry, such as the item's menu, edit or delete. */
public data class ReceiptRowAction(
    public val symbol: ImageVector,
    public val contentDescription: String,
    public val onClick: () -> Unit,
    public val enabled: Boolean = true
)

/**
 * One line of the receipt: a tick box, the item name, a dotted leader, then the quantity and the
 * price on the right in tabular figures. Ticking strikes the name through left to right with
 * `bouncy`. When the name has no room beside the figures, they move under the name. A row with
 * [tickable] off has no box and does [onClick] instead.
 */
@Suppress("LongParameterList", "LongMethod", "CyclomaticComplexMethod")
@Composable
public fun ReceiptRow(
    name: String,
    modifier: Modifier = Modifier,
    quantity: String? = null,
    price: String? = null,
    note: String? = null,
    checked: Boolean = false,
    isLastItem: Boolean = false,
    onCheckedChange: (() -> Unit)? = null,
    tickable: Boolean = true,
    onClick: (() -> Unit)? = null,
    strikeWhenChecked: Boolean = true,
    checkedDescription: String = "Ticked",
    uncheckedDescription: String = "Not ticked",
    action: ReceiptRowAction? = null
) {
    val reduceMotion = LocalReduceMotion.current
    val haptics = rememberFuelstrideHaptics()
    val struck = checked && strikeWhenChecked
    val strike by animateFloatAsState(
        targetValue = if (struck) 1f else 0f,
        animationSpec = if (reduceMotion) reducedMotionTween() else motionSpec(GeneratedTokens.Motion.spatialBouncy),
        label = "receiptStrike"
    )
    val itemDescription = listOfNotNull(name, quantity, price, note).joinToString(", ")
    val pressModifier = when {
        tickable && onCheckedChange != null ->
            Modifier
                .pressSquash()
                .toggleable(
                    value = checked,
                    role = SemanticsRole.Checkbox,
                    onValueChange = {
                        if (checked || !strikeWhenChecked) {
                            haptics.selection()
                        } else {
                            haptics.tick()
                            if (isLastItem) haptics.success()
                        }
                        onCheckedChange()
                    }
                )

        onClick != null ->
            Modifier
                .pressSquash()
                .clickable(role = SemanticsRole.Button, onClick = onClick)

        else -> Modifier
    }
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            modifier = Modifier
                .weight(1f)
                .heightIn(min = 48.dp)
                .then(pressModifier)
                .semantics(mergeDescendants = true) {
                    contentDescription = itemDescription
                    if (tickable) {
                        stateDescription = if (checked) checkedDescription else uncheckedDescription
                    }
                }
                .padding(vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (tickable) {
                TickBox(checked = checked, modifier = Modifier.padding(end = 10.dp))
            }
            ReceiptLineLayout(
                name = {
                    StruckName(
                        name = name, // A struck list greys what is done; a pick list greys what is left out.
                        dimmed = checked == strikeWhenChecked,
                        strike = strike,
                        reduceMotion = reduceMotion && struck
                    )
                },
                figures = { ReceiptFigures(quantity, price) },
                note = {
                    if (note != null) {
                        Text(text = note, role = TextRole.BodySmall, colorRole = Role.OnSurfaceVariant)
                    }
                },
                hasFigures = quantity != null || price != null,
                modifier = Modifier.weight(1f)
            )
        }
        if (action != null) {
            IconButton(
                symbol = action.symbol,
                contentDescription = action.contentDescription,
                onClick = action.onClick,
                enabled = action.enabled
            )
        }
    }
}

@Composable
private fun TickBox(checked: Boolean, modifier: Modifier = Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    Box(
        modifier = modifier
            .size(22.dp)
            .clip(RoundedCornerShape(6.dp))
            .background(if (checked) colorScheme.onSurface else Color.Transparent)
            .border(width = 2.dp, color = colorScheme.onSurface, shape = RoundedCornerShape(6.dp)),
        contentAlignment = Alignment.Center
    ) {
        if (checked) {
            Canvas(modifier = Modifier.size(14.dp)) {
                val path = Path().apply {
                    moveTo(size.width * 0.14f, size.height * 0.52f)
                    lineTo(size.width * 0.40f, size.height * 0.78f)
                    lineTo(size.width * 0.88f, size.height * 0.22f)
                }
                drawPath(
                    path = path,
                    color = colorScheme.surface,
                    style = Stroke(width = 2.2.dp.toPx(), cap = StrokeCap.Round)
                )
            }
        }
    }
}

/** The item name, struck through line by line as [strike] goes from 0 to 1. */
@Composable
private fun StruckName(name: String, dimmed: Boolean, strike: Float, reduceMotion: Boolean) {
    val colorScheme = MaterialTheme.colorScheme
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val style = TextRole.BodyLarge.style(MaterialTheme.typography)
    M3Text(
        text = name,
        modifier = Modifier.drawWithContent {
            drawContent()
            val result = layout
            if (strike > 0f && result != null && !reduceMotion) {
                repeat(result.lineCount) { line ->
                    val y = (result.getLineTop(line) + result.getLineBottom(line)) / 2f
                    val start = result.getLineLeft(line)
                    drawLine(
                        color = colorScheme.onSurface,
                        start = Offset(start, y),
                        end = Offset(start + (result.getLineRight(line) - start) * strike, y),
                        strokeWidth = 2.dp.toPx(),
                        cap = StrokeCap.Round
                    )
                }
            }
        },
        color = if (dimmed) colorScheme.onSurfaceVariant else colorScheme.onSurface,
        style = if (reduceMotion) style.copy(textDecoration = TextDecoration.LineThrough) else style,
        onTextLayout = { layout = it }
    )
}

@Composable
private fun ReceiptFigures(quantity: String?, price: String?) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        if (quantity != null) {
            Text(
                text = quantity,
                role = TextRole.LabelMedium,
                colorRole = Role.OnSurfaceVariant,
                tabularNumbers = true,
                maxLines = 1
            )
        }
        if (price != null) {
            Text(
                text = price,
                role = TextRole.TitleMedium,
                colorRole = Role.OnSurface,
                tabularNumbers = true,
                maxLines = 1
            )
        }
    }
}

/**
 * Name, dotted leader and figures on one line, the figures against the right edge. The figures drop
 * to their own line when the name would get less than [MIN_NAME_WIDTH], or would wrap in large text.
 */
@Composable
private fun ReceiptLineLayout(
    name: @Composable () -> Unit,
    figures: @Composable () -> Unit,
    note: @Composable () -> Unit,
    hasFigures: Boolean,
    modifier: Modifier = Modifier
) {
    val large = currentFontScale() > STACKED_FONT_SCALE
    Layout(
        contents = listOf(name, { if (hasFigures) DottedLeader() }, figures, note),
        modifier = modifier.fillMaxWidth()
    ) { slots, constraints ->
        // In the order of `contents`: the name, the leader, the figures and the note.
        val names = slots[0]
        val leaders = slots[1]
        val figureGroups = slots[2]
        val notes = slots[3]
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val width = constraints.maxWidth
        val gap = 8.dp.roundToPx()
        val figure = figureGroups.first().measure(loose)
        val beside = width - figure.width - gap * 2 - MIN_LEADER_WIDTH.roundToPx()
        val cramped = beside < MIN_NAME_WIDTH.roundToPx()
        val wraps = large && names.first().maxIntrinsicWidth(constraints.maxHeight) > beside
        val stacked = hasFigures && (cramped || wraps)
        val nameWidth = if (stacked || !hasFigures) width else beside
        val label = names.first().measure(loose.copy(maxWidth = nameWidth.coerceAtLeast(0)))
        val under = notes.firstOrNull()?.measure(loose)
        val underHeight = under?.height ?: 0
        if (stacked) {
            layout(width, label.height + underHeight + figure.height) {
                label.placeRelative(0, 0)
                under?.placeRelative(0, label.height)
                figure.placeRelative(width - figure.width, label.height + underHeight)
            }
        } else {
            val height = maxOf(label.height, figure.height)
            val leaderWidth = (width - label.width - figure.width - gap * 2).coerceAtLeast(0)
            val leader = leaders.firstOrNull()?.measure(loose.copy(minWidth = leaderWidth, maxWidth = leaderWidth))
            layout(width, height + underHeight) {
                under?.placeRelative(0, height)
                label.placeRelative(0, (height - label.height) / 2)
                leader?.placeRelative(label.width + gap, height / 2)
                figure.placeRelative(width - figure.width, (height - figure.height) / 2)
            }
        }
    }
}

private const val STACKED_FONT_SCALE: Float = 1.3f
private val MIN_NAME_WIDTH: Dp = 104.dp
private val MIN_LEADER_WIDTH: Dp = 16.dp

@Composable
private fun DottedLeader(modifier: Modifier = Modifier) {
    val color = MaterialTheme.colorScheme.outlineVariant
    Canvas(modifier = modifier.fillMaxWidth().height(1.dp)) {
        val y = size.height / 2f
        drawLine(
            color = color,
            start = Offset(0f, y),
            end = Offset(size.width, y),
            strokeWidth = 2.dp.toPx(),
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(0.1f, 7.dp.toPx()), 0f),
            cap = StrokeCap.Round
        )
    }
}

/**
 * The running total in `heroSmall` that counts to its new value when it changes
 * (docs/DESIGN_LANGUAGE.md §8 and §9.4). It shrinks to fit its width rather than clipping, and reads
 * to TalkBack as one label and amount.
 */
@Suppress("LongParameterList", "LongMethod")
@Composable
public fun TillTotal(
    amountCents: Long,
    modifier: Modifier = Modifier,
    estimateLabel: String? = null,
    currencySymbol: String = "$",
    startFromZero: Boolean = false
) {
    val label = estimateLabel?.replaceFirstChar { it.titlecase(Locale.ROOT) }
    val amount = formatMoney(amountCents, "").trim()
    val summary = listOfNotNull(label, "$currencySymbol$amount").joinToString(": ")
    Column(modifier = modifier.clearAndSetSemantics { contentDescription = summary }) {
        if (label != null) {
            Text(
                text = label,
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val measurer = rememberTextMeasurer()
            val typography = MaterialTheme.typography
            val density = LocalDensity.current
            val tabular = TextStyle(fontFeatureSettings = "tnum")
            val needed = measurer.measure(amount, TextRole.HeroSmall.style(typography).merge(tabular)).size.width +
                measurer.measure(currencySymbol, TextRole.DisplaySmall.style(typography)).size.width +
                with(density) { 4.dp.toPx() }
            val fit = minOf(1f, constraints.maxWidth / needed)
            CompositionLocalProvider(
                LocalDensity provides Density(density.density, density.fontScale * fit)
            ) {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text(
                        text = currencySymbol,
                        modifier = Modifier
                            .alignByBaseline()
                            .padding(end = 2.dp),
                        role = TextRole.DisplaySmall,
                        colorRole = Role.OnSurface
                    )
                    RollingNumber(
                        value = amountCents,
                        modifier = Modifier.alignByBaseline(),
                        role = TextRole.HeroSmall,
                        colorRole = Role.OnSurface,
                        startFromZero = startFromZero,
                        formatter = { formatMoney(it, "").trim() }
                    )
                }
            }
        }
    }
}

/** Formats integer cents as NZ dollars with two decimals and grouping, e.g. `86.40`. */
public fun formatMoney(amountCents: Long, symbol: String = "$"): String {
    val negative = amountCents < 0
    val absolute = if (negative) -amountCents else amountCents
    val dollars = absolute / 100
    val cents = absolute % 100
    val body = String.format(Locale.ROOT, "%s%,d.%02d", if (negative) "-" else "", dollars, cents)
    return "$symbol$body"
}

/**
 * A proposal from the coach or a generator: a card with a perforated tear line, a summary above
 * it and the actions below. Accept is the only filled button on it.
 */
@Suppress("LongParameterList", "LongMethod")
@OptIn(ExperimentalLayoutApi::class)
@Composable
public fun Ticket(
    title: String,
    modifier: Modifier = Modifier,
    eyebrow: String? = null,
    energy: Energy = LocalEnergy.current,
    acceptLabel: String? = null,
    onAccept: (() -> Unit)? = null,
    declineLabel: String? = null,
    onDecline: (() -> Unit)? = null,
    actionsEnabled: Boolean = true,
    summary: @Composable ColumnScope.() -> Unit = {}
) {
    val colorScheme = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(GeneratedTokens.Shape.lg.dp)
    val accentRole = energy.accentRole()
    val containerRole = energy.containerRole()
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colorScheme.surfaceContainerHigh)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(top = 16.dp, bottom = 14.dp)
        ) {
            if (eyebrow != null) {
                Text(text = eyebrow, role = TextRole.Eyebrow, colorRole = accentRole)
            }
            Text(
                text = title,
                modifier = Modifier
                    .padding(top = 4.dp)
                    .semantics { heading() },
                role = TextRole.TitleLarge,
                colorRole = Role.OnSurface
            )
            Column(
                modifier = Modifier.padding(top = 8.dp),
                content = summary
            )
        }
        TearLine()
        if (acceptLabel != null || declineLabel != null) {
            FlowRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(top = 12.dp, bottom = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (acceptLabel != null && onAccept != null) {
                    Button(
                        text = acceptLabel,
                        onClick = onAccept,
                        enabled = actionsEnabled,
                        role = containerRole
                    )
                }
                if (declineLabel != null && onDecline != null) {
                    Button(
                        text = declineLabel,
                        onClick = onDecline,
                        style = ButtonStyle.Tonal,
                        enabled = actionsEnabled
                    )
                }
            }
        }
    }
}

@Composable
private fun TearLine() {
    val color = MaterialTheme.colorScheme.outline
    val surface = MaterialTheme.colorScheme.surface
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 20.dp)
    ) {
        Canvas(modifier = Modifier.fillMaxWidth().heightIn(min = 20.dp)) {
            val y = size.height / 2f
            drawLine(
                color = color,
                start = Offset(14.dp.toPx(), y),
                end = Offset(size.width - 14.dp.toPx(), y),
                strokeWidth = 2.dp.toPx(),
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(8.dp.toPx(), 8.dp.toPx()), 0f)
            )
        }
        Box(
            modifier = Modifier
                .align(Alignment.CenterStart)
                .offset(x = (-10).dp)
                .size(20.dp)
                .background(surface, androidx.compose.foundation.shape.CircleShape)
        )
        Box(
            modifier = Modifier
                .align(Alignment.CenterEnd)
                .offset(x = 10.dp)
                .size(20.dp)
                .background(surface, androidx.compose.foundation.shape.CircleShape)
        )
    }
}

/** An optional row of trailing actions for a [Ticket], kept for screens that compose their own. */
@Composable
public fun TicketActions(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) {
    Row(
        modifier = modifier.padding(horizontal = 20.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
        content = content
    )
}
