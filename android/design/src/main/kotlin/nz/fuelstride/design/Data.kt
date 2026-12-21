package nz.fuelstride.design

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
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
 * A line trend chart drawn with Compose Canvas. The full series is exposed as a TalkBack summary.
 */
@Suppress("LongMethod", "CyclomaticComplexMethod")
@Composable
public fun TrendChart(
    values: List<Float>,
    modifier: Modifier = Modifier,
    label: String = "Trend",
    valueFormatter: (Float) -> String = { it.roundToInt().toString() },
    role: Role = Role.Primary
) {
    val colorScheme = MaterialTheme.colorScheme
    val lineColor = colorScheme.colorFor(role)
    val gridColor = colorScheme.outlineVariant
    val minValue = values.minOrNull()
    val maxValue = values.maxOrNull()
    val summary = if (values.isEmpty()) {
        "$label chart. No data yet."
    } else {
        "$label chart. ${values.size} points. Low ${valueFormatter(minValue ?: 0f)}, " +
            "high ${valueFormatter(maxValue ?: 0f)}, latest ${valueFormatter(values.last())}."
    }
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clearAndSetSemantics { contentDescription = summary }
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(140.dp)
        ) {
            val inset = 6.dp.toPx()
            val chartWidth = size.width - inset * 2f
            val chartHeight = size.height - inset * 2f
            if (chartWidth <= 0f || chartHeight <= 0f) return@Canvas
            listOf(0f, 0.5f, 1f).forEach { fraction ->
                val y = inset + chartHeight * fraction
                drawLine(
                    color = gridColor,
                    start = Offset(inset, y),
                    end = Offset(size.width - inset, y),
                    strokeWidth = 1.dp.toPx()
                )
            }
            if (values.isEmpty()) return@Canvas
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
            drawPath(
                path = fillPath,
                brush = Brush.verticalGradient(
                    colors = listOf(lineColor.copy(alpha = 0.22f), Color.Transparent),
                    startY = inset,
                    endY = size.height - inset
                )
            )
            drawPath(
                path = linePath,
                color = lineColor,
                style = Stroke(
                    width = 2.5.dp.toPx(),
                    cap = StrokeCap.Round,
                    join = StrokeJoin.Round
                )
            )
            drawCircle(
                color = lineColor,
                radius = 3.5.dp.toPx(),
                center = last
            )
        }
        if (values.isNotEmpty()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "Low ${valueFormatter(minValue ?: 0f)}",
                    role = TextRole.LabelSmall,
                    colorRole = Role.OnSurfaceVariant,
                    tabularNumbers = true
                )
                Text(
                    text = "High ${valueFormatter(maxValue ?: 0f)}",
                    role = TextRole.LabelSmall,
                    colorRole = Role.OnSurfaceVariant,
                    tabularNumbers = true
                )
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
                    .height(16.dp)
                    .clip(FuelstrideTokens.fullShape),
                horizontalArrangement = Arrangement.spacedBy(2.dp)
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
                    .height(16.dp)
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
                    .height(16.dp)
                    .clip(FuelstrideTokens.fullShape),
                horizontalArrangement = Arrangement.spacedBy(2.dp)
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
    public val isComplete: Boolean = false
)

/**
 * A seven-day selector strip with workout markers. Each day is a selectable tab for TalkBack.
 */
@Suppress("LongMethod")
@Composable
public fun WeekStrip(
    days: List<WeekDay>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
    label: String = "Week"
) {
    val haptics = rememberFuelstrideHaptics()
    val colorScheme = MaterialTheme.colorScheme
    Row(
        modifier = modifier
            .fillMaxWidth()
            .selectableGroup()
            .semantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        days.forEachIndexed { index, day ->
            val selected = index == selectedIndex
            val status = buildList {
                if (day.hasWorkout) add("workout planned")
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
            val background = if (selected) colorScheme.primaryContainer else Color.Transparent
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clip(FuelstrideTokens.fieldShape)
                    .background(background)
                    .selectable(
                        selected = selected,
                        role = SemanticsRole.Tab,
                        onClick = {
                            haptics.selection()
                            onSelect(index)
                        }
                    )
                    .semantics { contentDescription = description }
                    .padding(vertical = 8.dp, horizontal = 2.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = day.dayLabel,
                    role = TextRole.LabelSmall,
                    colorRole = if (selected) Role.OnPrimaryContainer else Role.OnSurfaceVariant,
                    textAlign = TextAlign.Center
                )
                Text(
                    text = day.dateLabel,
                    role = TextRole.TitleSmall,
                    colorRole = if (selected) Role.OnPrimaryContainer else Role.OnSurface,
                    tabularNumbers = true,
                    textAlign = TextAlign.Center
                )
                Box(
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .size(6.dp)
                        .background(
                            color = when {
                                day.isComplete -> colorScheme.primary
                                day.hasWorkout -> colorScheme.outline
                                else -> Color.Transparent
                            },
                            shape = CircleShape
                        )
                )
            }
        }
    }
}
