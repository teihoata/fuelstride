package nz.fuelstride.design

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text as M3Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * A metric card: label, large tabular value, optional unit, symbol and change note.
 */
@Suppress("LongMethod", "LongParameterList")
@Composable
public fun MetricTile(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    unit: String? = null,
    symbol: ImageVector? = null,
    deltaText: String? = null,
    deltaRole: Role = Role.Primary,
    onClick: (() -> Unit)? = null
) {
    Card(
        modifier = modifier.semantics(mergeDescendants = true) {},
        tonalLevel = SurfaceLevel.Low,
        onClick = onClick
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = label,
                    role = TextRole.LabelMedium,
                    colorRole = Role.OnSurfaceVariant
                )
                Row(
                    modifier = Modifier.padding(top = 4.dp),
                    verticalAlignment = Alignment.Bottom
                ) {
                    Text(
                        text = value,
                        role = TextRole.HeadlineMedium,
                        colorRole = Role.OnSurface,
                        tabularNumbers = true
                    )
                    if (unit != null) {
                        Text(
                            text = unit,
                            modifier = Modifier.padding(start = 4.dp, bottom = 4.dp),
                            role = TextRole.TitleSmall,
                            colorRole = Role.OnSurfaceVariant
                        )
                    }
                }
                if (deltaText != null) {
                    Text(
                        text = deltaText,
                        modifier = Modifier.padding(top = 4.dp),
                        role = TextRole.LabelSmall,
                        colorRole = deltaRole
                    )
                }
            }
            if (symbol != null) {
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        symbol = symbol,
                        contentDescription = null,
                        size = 20.dp,
                        tintRole = Role.Primary
                    )
                }
            }
        }
    }
}

/**
 * A small tile for one signed figure in the energy it belongs to, four to a row under a hero
 * (docs/DESIGN_LANGUAGE.md §9.1). TalkBack reads [contentDescription] as one item.
 */
@Composable
public fun StatTile(
    label: String,
    value: String,
    energy: Energy,
    contentDescription: String,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(GeneratedTokens.Shape.lg.dp))
            .background(MaterialTheme.colorScheme.surfaceContainer)
            .clearAndSetSemantics { this.contentDescription = contentDescription }
            .padding(horizontal = 12.dp, vertical = 14.dp)
    ) {
        Text(text = label, role = TextRole.Eyebrow, colorRole = Role.OnSurfaceVariant, maxLines = 2)
        Text(
            text = value,
            modifier = Modifier.padding(top = 4.dp),
            role = TextRole.HeadlineMedium,
            colorRole = energy.accentRole(),
            maxLines = 1,
            tabularNumbers = true
        )
    }
}

/**
 * A circular progress ring with a text value and caption in the middle, and progress semantics.
 */
@Suppress("LongParameterList")
@Composable
public fun Ring(
    progress: Float,
    modifier: Modifier = Modifier,
    label: String = "Progress",
    valueText: String? = null,
    caption: String? = null,
    role: Role = Role.Primary,
    size: Dp = 120.dp,
    strokeWidth: Dp = 12.dp
) {
    val clamped = progress.coerceIn(0f, 1f)
    val colorScheme = MaterialTheme.colorScheme
    val trackColor = colorScheme.surfaceContainerHighest
    val progressColor = colorScheme.colorFor(role)
    val shownValue = valueText ?: "${(clamped * 100).roundToInt()}%"
    val description = if (caption != null) "$label, $shownValue, $caption" else "$label, $shownValue"
    Box(
        modifier = modifier
            .size(size)
            .clearAndSetSemantics {
                contentDescription = description
                progressBarRangeInfo = ProgressBarRangeInfo(clamped, 0f..1f)
            },
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.size(size)) {
            val stroke = strokeWidth.toPx()
            val radius = (this.size.minDimension - stroke) / 2f
            drawCircle(
                color = trackColor,
                radius = radius,
                style = Stroke(width = stroke)
            )
            if (clamped > 0f) {
                drawArc(
                    color = progressColor,
                    startAngle = -90f,
                    sweepAngle = 360f * clamped,
                    useCenter = false,
                    style = Stroke(width = stroke, cap = StrokeCap.Round)
                )
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = shownValue,
                role = TextRole.TitleLarge,
                colorRole = Role.OnSurface,
                tabularNumbers = true,
                textAlign = TextAlign.Center
            )
            if (caption != null) {
                Text(
                    text = caption,
                    role = TextRole.LabelSmall,
                    colorRole = Role.OnSurfaceVariant,
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}

/**
 * A line trend chart drawn with Compose Canvas (docs/DESIGN_LANGUAGE.md §8): 4 dp strokes, a
 * gradient fill fading to the surface, the latest point as a glowing dot and the y-range as two
 * `eyebrow` labels. The full series is exposed as a TalkBack summary.
 */
@Suppress("LongMethod", "CyclomaticComplexMethod")
@Composable
public fun TrendChart(
    values: List<Float>,
    modifier: Modifier = Modifier,
    label: String = "Trend",
    valueFormatter: (Float) -> String = { it.roundToInt().toString() },
    role: Role = Role.Primary,
    spokenValueFormatter: ((Float) -> String)? = null
) {
    val colorScheme = MaterialTheme.colorScheme
    val lineColor = colorScheme.colorFor(role)
    val surface = colorScheme.surface
    val minValue = values.minOrNull()
    val maxValue = values.maxOrNull()
    val spoken = spokenValueFormatter ?: valueFormatter
    val summary = if (values.isEmpty()) {
        "$label chart. No data yet."
    } else {
        "$label chart. ${values.size} points. Low ${spoken(minValue ?: 0f)}, " +
            "high ${spoken(maxValue ?: 0f)}, latest ${spoken(values.last())}."
    }
    val reduceMotion = LocalReduceMotion.current
    val progress = rememberArriveProgress(reduceMotion = reduceMotion)
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clearAndSetSemantics { contentDescription = summary }
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(150.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Canvas(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
            ) {
                val inset = 8.dp.toPx()
                val chartWidth = size.width - inset * 2f
                val chartHeight = size.height - inset * 2f
                if (chartWidth <= 0f || chartHeight <= 0f || values.isEmpty()) return@Canvas
                val low = minValue ?: 0f
                val high = maxValue ?: 0f
                val range = high - low
                fun pointAt(index: Int): Offset {
                    val x = if (values.size == 1) {
                        size.width / 2f
                    } else {
                        inset + chartWidth * index / (values.size - 1).toFloat()
                    }
                    val normalised = if (range == 0f) 0.5f else (values[index] - low) / range
                    val y = inset + chartHeight * (1f - normalised)
                    return Offset(x, y)
                }
                val linePath = Path()
                val fillPath = Path()
                val first = pointAt(0)
                linePath.moveTo(first.x, first.y)
                fillPath.moveTo(first.x, size.height - inset)
                fillPath.lineTo(first.x, first.y)
                for (index in 1 until values.size) {
                    val point = pointAt(index)
                    linePath.lineTo(point.x, point.y)
                    fillPath.lineTo(point.x, point.y)
                }
                val last = pointAt(values.size - 1)
                fillPath.lineTo(last.x, size.height - inset)
                fillPath.close()
                clipRect(right = size.width * progress.coerceIn(0f, 1f)) {
                    drawPath(
                        path = fillPath,
                        brush = Brush.verticalGradient(
                            colors = listOf(lineColor.copy(alpha = 0.38f), surface),
                            startY = inset,
                            endY = size.height - inset
                        )
                    )
                    drawPath(
                        path = linePath,
                        color = lineColor,
                        style = Stroke(
                            width = 4.dp.toPx(),
                            cap = StrokeCap.Round,
                            join = StrokeJoin.Round
                        )
                    )
                    drawCircle(
                        color = lineColor.copy(alpha = 0.22f),
                        radius = 18.dp.toPx(),
                        center = last
                    )
                    drawCircle(
                        color = lineColor.copy(alpha = 0.35f),
                        radius = 11.dp.toPx(),
                        center = last
                    )
                    drawCircle(
                        color = lineColor,
                        radius = 6.dp.toPx(),
                        center = last
                    )
                    drawCircle(
                        color = surface,
                        radius = 2.dp.toPx(),
                        center = last
                    )
                }
            }
            if (values.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxHeight()
                        .padding(vertical = 4.dp),
                    horizontalAlignment = Alignment.End,
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    listOf(maxValue ?: 0f, minValue ?: 0f).forEach {
                        Text(
                            text = valueFormatter(it),
                            role = TextRole.Eyebrow,
                            colorRole = Role.OnSurfaceVariant,
                            tabularNumbers = true
                        )
                    }
                }
            }
        }
    }
}

/**
 * A five-zone heart-rate bar using the fixed data colours, always paired with zone labels.
 */
@Suppress("LongMethod")
@Composable
public fun ZoneBar(zoneSeconds: List<Float>, modifier: Modifier = Modifier, label: String = "Heart rate zones") {
    val dark = LocalDarkTheme.current
    val zones = List(5) { index ->
        val seconds = zoneSeconds.getOrElse(index) { 0f }
        if (seconds.isFinite() && seconds > 0f) seconds else 0f
    }
    val total = zones.sum()
    val colors = listOf(
        GeneratedTokens.HeartRateZones.zone1,
        GeneratedTokens.HeartRateZones.zone2,
        GeneratedTokens.HeartRateZones.zone3,
        GeneratedTokens.HeartRateZones.zone4,
        GeneratedTokens.HeartRateZones.zone5
    ).map { it.colorFor(dark) }
    val summary = buildString {
        append(label)
        append(". ")
        zones.forEachIndexed { index, seconds ->
            val percent = if (total > 0f) (seconds / total * 100f).roundToInt() else 0
            if (index > 0) append(", ")
            append("Zone ${index + 1} $percent percent")
        }
        append(".")
    }
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clearAndSetSemantics { contentDescription = summary }
    ) {
        if (total > 0f) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(20.dp)
                    .clip(FuelstrideTokens.fullShape),
                horizontalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                zones.forEachIndexed { index, seconds ->
                    if (seconds > 0f) {
                        Box(
                            modifier = Modifier
                                .weight(seconds)
                                .fillMaxHeight()
                                .background(colors[index])
                                .testTag(ZONE_SEGMENT_TAG)
                        )
                    }
                }
            }
        } else {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(20.dp)
                    .background(
                        MaterialTheme.colorScheme.surfaceContainerHighest,
                        FuelstrideTokens.fullShape
                    )
                    .testTag(ZONE_TRACK_TAG)
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 6.dp)
        ) {
            zones.forEachIndexed { index, seconds ->
                val percent = if (total > 0f) (seconds / total * 100f).roundToInt() else 0
                Column(
                    modifier = Modifier.weight(1f),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = "Z${index + 1}",
                        role = TextRole.LabelSmall,
                        colorRole = Role.OnSurface
                    )
                    Text(
                        text = "$percent%",
                        role = TextRole.LabelSmall,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                }
            }
        }
    }
}

private const val ZONE_SEGMENT_TAG: String = "zone-segment"
private const val ZONE_TRACK_TAG: String = "zone-track"

/**
 * A stacked protein, carbohydrate and fat bar using the fixed macro data colours, with a legend.
 */
@Suppress("LongMethod")
@Composable
public fun MacroBar(
    proteinG: Float,
    carbsG: Float,
    fatG: Float,
    modifier: Modifier = Modifier,
    label: String = "Macros"
) {
    val dark = LocalDarkTheme.current
    val protein = max(proteinG, 0f)
    val carbs = max(carbsG, 0f)
    val fat = max(fatG, 0f)
    val total = protein + carbs + fat
    val segments = listOf(
        Triple("Protein", protein, GeneratedTokens.Macros.protein.colorFor(dark)),
        Triple("Carbs", carbs, GeneratedTokens.Macros.carbs.colorFor(dark)),
        Triple("Fat", fat, GeneratedTokens.Macros.fat.colorFor(dark))
    )
    val summary = "$label. Protein ${protein.roundToInt()} grams, " +
        "carbohydrate ${carbs.roundToInt()} grams, fat ${fat.roundToInt()} grams."
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clearAndSetSemantics { contentDescription = summary }
    ) {
        if (total > 0f) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(20.dp)
                    .clip(FuelstrideTokens.fullShape),
                horizontalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                segments.forEach { (_, grams, color) ->
                    if (grams > 0f) {
                        Box(
                            modifier = Modifier
                                .weight(grams)
                                .fillMaxHeight()
                                .background(color)
                        )
                    }
                }
            }
        } else {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(16.dp)
                    .background(MaterialTheme.colorScheme.surfaceContainerHighest, FuelstrideTokens.fullShape)
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            segments.forEach { (name, grams, color) ->
                Column(
                    modifier = Modifier.weight(1f),
                    horizontalAlignment = Alignment.Start
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(8.dp)
                                .background(color, CircleShape)
                        )
                        Text(
                            text = name,
                            modifier = Modifier.padding(start = 4.dp),
                            role = TextRole.LabelSmall,
                            colorRole = Role.OnSurface
                        )
                    }
                    Text(
                        text = "${grams.roundToInt()} g",
                        role = TextRole.LabelSmall,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                }
            }
        }
    }
}

/** One day in a [WeekStrip]. */
public data class WeekDay(
    public val dayLabel: String,
    public val dateLabel: String,
    public val hasWorkout: Boolean = false,
    public val isComplete: Boolean = false,
    public val energy: Energy? = null,
    public val plannedLabel: String = "workout planned"
)

/**
 * A seven-day selector strip (docs/DESIGN_LANGUAGE.md §8): the selected day sits on a scallop in
 * the screen's energy colour and days with something planned carry a dot in that thing's energy.
 * Each day is a selectable tab for TalkBack.
 */
@Suppress("LongMethod", "CyclomaticComplexMethod")
@Composable
public fun WeekStrip(
    days: List<WeekDay>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
    label: String = "Week",
    energy: Energy = LocalEnergy.current,
    onField: Boolean = false
) {
    val haptics = rememberFuelstrideHaptics()
    val colorScheme = MaterialTheme.colorScheme
    val reduceMotion = LocalReduceMotion.current
    Row(
        modifier = modifier
            .fillMaxWidth()
            .selectableGroup()
            .semantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalAlignment = Alignment.Top
    ) {
        days.forEachIndexed { index, day ->
            val selected = index == selectedIndex
            val status = buildList {
                if (day.hasWorkout) add(day.plannedLabel)
                if (day.isComplete) add("completed")
            }.joinToString(", ")
            val description = buildString {
                append(day.dayLabel)
                append(' ')
                append(day.dateLabel)
                if (status.isNotEmpty()) {
                    append(", ")
                    append(status)
                }
            }
            val scallopScale by animateFloatAsState(
                targetValue = if (selected) 1f else 0f,
                animationSpec = if (reduceMotion) {
                    reducedMotionTween()
                } else {
                    motionSpec(
                        GeneratedTokens.Motion.spatialBouncy
                    )
                },
                label = "weekScallop"
            )
            val dotEnergy = day.energy ?: Energy.Stride
            val dotColor = when {
                !day.isComplete && !day.hasWorkout -> Color.Transparent
                onField -> colorScheme.colorFor(Role.OnField)
                else -> colorScheme.energyAccent(dotEnergy)
            }
            val textRole = if (onField) Role.OnField else Role.OnSurface
            // On a field the scallop is white with the field's deep colour as its text.
            val scallopColor = if (onField) colorScheme.colorFor(Role.OnField) else colorScheme.energyContainer(energy)
            Column(
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 48.dp)
                    .pressSquash()
                    .selectable(
                        selected = selected,
                        role = SemanticsRole.Tab,
                        onClick = {
                            haptics.selection()
                            onSelect(index)
                        }
                    )
                    .semantics { contentDescription = description }
                    .padding(vertical = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = day.dayLabel,
                    role = TextRole.LabelSmall,
                    colorRole = textRole,
                    textAlign = TextAlign.Center
                )
                Box(
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .size(44.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .graphicsLayer {
                                scaleX = scallopScale
                                scaleY = scallopScale
                                alpha = scallopScale
                            }
                            .background(scallopColor, FuelstrideShapes.scallop)
                    )
                    if (selected && onField) {
                        M3Text(
                            text = day.dateLabel,
                            style = TextRole.TitleSmall.style(MaterialTheme.typography)
                                .copy(fontFeatureSettings = "tnum"),
                            color = energy.field.deep()
                        )
                    } else {
                        Text(
                            text = day.dateLabel,
                            role = TextRole.TitleSmall,
                            colorRole = if (selected) energy.onContainerRole() else textRole,
                            tabularNumbers = true,
                            textAlign = TextAlign.Center
                        )
                    }
                }
                Box(
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .size(7.dp)
                        .background(dotColor, CircleShape)
                )
            }
        }
    }
}
