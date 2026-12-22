@file:Suppress("MagicNumber", "TooManyFunctions")

package nz.fuelstride.design

import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * The week as seven rounded bars of training load (docs/DESIGN_LANGUAGE.md §8): today's bar in
 * full Stride, past bars solid, future bars outlined, and a rest day as a Dusk dot. Tapping a bar
 * selects the day.
 */
@Suppress("LongParameterList", "LongMethod", "CyclomaticComplexMethod")
@Composable
public fun LoadSkyline(
    loads: List<Float>,
    modifier: Modifier = Modifier.fillMaxWidth().height(160.dp),
    todayIndex: Int = 2,
    selectedIndex: Int = todayIndex,
    onSelect: (Int) -> Unit = {},
    labels: List<String> = listOf("M", "T", "W", "T", "F", "S", "S"),
    energy: Energy = Energy.Stride,
    onField: Boolean = false,
    onFieldRole: Role = Role.OnField,
    descriptions: List<String>? = null
) {
    val colorScheme = MaterialTheme.colorScheme
    val haptics = rememberFuelstrideHaptics()
    val accent = if (onField) colorScheme.colorFor(onFieldRole) else colorScheme.energyAccent(energy)
    val past = if (onField) accent.copy(alpha = 0.5f) else accent
    // On a field the rest dot takes the dark scheme's pale Dusk, which reads on every field colour.
    val rest = if (onField) {
        GeneratedTokens.darkSchemes.getValue(GeneratedTokens.Seed.BRAND).toColorScheme().secondary
    } else {
        colorScheme.secondary
    }
    val topShape = RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp)
    val dayLoads = List(7) { index -> loads.getOrElse(index) { 0f }.let { if (it.isFinite() && it > 0f) it else 0f } }
    val peak = max(dayLoads.maxOrNull() ?: 0f, 1f)
    val summary = if (descriptions != null) {
        "The week's training. " + descriptions.joinToString(". ") + "."
    } else {
        buildString {
            append("Training load for the week. ")
            dayLoads.forEachIndexed { index, load ->
                if (index > 0) append(", ")
                append(labels.getOrElse(index) { "Day ${index + 1}" })
                if (load <= 0f) append(" rest day") else append(" ${load.roundToInt()}")
            }
            append(".")
        }
    }
    val reduceMotion = LocalReduceMotion.current
    val density = LocalDensity.current
    BoxWithConstraints(
        modifier = modifier
            .selectableGroup()
            .semantics { contentDescription = summary }
    ) {
        val labelHeight = with(density) { MaterialTheme.typography.labelSmall.lineHeight.toDp() } + 6.dp
        val barArea = (maxHeight - labelHeight - 8.dp).coerceAtLeast(24.dp)
        Row(
            modifier = Modifier.fillMaxSize(),
            verticalAlignment = Alignment.Bottom
        ) {
            dayLoads.forEachIndexed { index, load ->
                val selected = index == selectedIndex
                val isToday = index == todayIndex
                val isPast = index < todayIndex
                val description = descriptions?.getOrNull(index) ?: buildList {
                    add(labels.getOrElse(index) { "Day ${index + 1}" })
                    if (load <= 0f) add("rest day") else add("load ${load.roundToInt()}")
                    if (isToday) add("today")
                }.joinToString(", ")
                val grow = rememberArriveProgress(reduceMotion = reduceMotion, index = index)
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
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
                        // The gap between bars belongs to the tap target, so seven days stay 48dp wide.
                        .padding(horizontal = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Bottom
                ) {
                    // The selected day's letter sits on a filled pill, so selection never relies on colour.
                    val labelColour = if (onField) onFieldRole else Role.OnSurfaceVariant
                    Box(
                        modifier = Modifier
                            .padding(bottom = 4.dp)
                            .then(
                                if (selected) {
                                    Modifier.background(colorScheme.colorFor(labelColour), CircleShape)
                                } else {
                                    Modifier
                                }
                            )
                            .padding(horizontal = 8.dp, vertical = 2.dp)
                            .clearAndSetSemantics {},
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = labels.getOrElse(index) { "${index + 1}" },
                            role = TextRole.LabelSmall,
                            colorRole = when {
                                !selected -> labelColour
                                onField -> Role.Scrim
                                else -> Role.Surface
                            },
                            textAlign = TextAlign.Center
                        )
                    }
                    if (load <= 0f) {
                        Box(
                            modifier = Modifier
                                .padding(bottom = 16.dp)
                                .size(16.dp)
                                .background(rest, CircleShape)
                        )
                    } else {
                        val barHeight = (barArea * (load / peak) * grow).coerceAtLeast(8.dp)
                        when {
                            isToday -> Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(barHeight)
                                    .clip(topShape)
                                    .background(accent)
                            )

                            isPast -> Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(barHeight)
                                    .clip(topShape)
                                    .background(past)
                            )

                            else -> Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(barHeight)
                                    .clip(topShape)
                                    .border(2.dp, accent, topShape)
                            )
                        }
                    }
                }
            }
        }
    }
}

/** One aisle of the supermarket, with its fixed data colour from docs/DESIGN_LANGUAGE.md §1.4. */
public enum class Aisle(public val token: GeneratedTokens.DataColor, public val label: String) {
    Produce(GeneratedTokens.Aisles.produce, "Produce"),
    Bakery(GeneratedTokens.Aisles.bakery, "Bakery"),
    MeatSeafood(GeneratedTokens.Aisles.meat_seafood, "Meat and seafood"),
    DairyEggs(GeneratedTokens.Aisles.dairy_eggs, "Dairy and eggs"),
    Chilled(GeneratedTokens.Aisles.chilled, "Chilled"),
    Frozen(GeneratedTokens.Aisles.frozen, "Frozen"),
    Pantry(GeneratedTokens.Aisles.pantry, "Pantry"),
    Drinks(GeneratedTokens.Aisles.drinks, "Drinks"),
    Health(GeneratedTokens.Aisles.health, "Health"),
    Household(GeneratedTokens.Aisles.household, "Household"),
    Other(GeneratedTokens.Aisles.other, "Other")
}

/**
 * Macro split as a thick three-part ring ("the plate") with kilojoules as a [HeroNumber] in the
 * middle (docs/DESIGN_LANGUAGE.md §8).
 */
@Suppress("LongParameterList", "LongMethod")
@Composable
public fun PlateRing(
    kilojoules: Long,
    proteinG: Float,
    carbsG: Float,
    fatG: Float,
    modifier: Modifier = Modifier,
    size: Dp = 260.dp,
    startFromZero: Boolean = false,
    label: String = "Macros",
    unit: String = "kJ",
    unitName: String = "kilojoules",
    onField: Boolean = false
) {
    // On a field the ring sits on its own plate of the field's deep colour, which is dark in both
    // schemes, so it takes the dark data tones.
    val dark = onField || LocalDarkTheme.current
    val plate = if (onField) FieldName.Fuel.deep() else null
    val textRole = if (onField) Role.OnField else Role.OnSurface
    val colorScheme = MaterialTheme.colorScheme
    val protein = max(proteinG, 0f)
    val carbs = max(carbsG, 0f)
    val fat = max(fatG, 0f)
    val total = protein + carbs + fat
    val colours = listOf(
        GeneratedTokens.Macros.protein.colorFor(dark),
        GeneratedTokens.Macros.carbs.colorFor(dark),
        GeneratedTokens.Macros.fat.colorFor(dark)
    )
    val formattedEnergy = String.format(java.util.Locale.ROOT, "%,d", kilojoules)
    val summary = "$label. Protein ${protein.roundToInt()} grams, " +
        "carbohydrate ${carbs.roundToInt()} grams, fat ${fat.roundToInt()} grams. " +
        "Energy $formattedEnergy $unitName."
    val reduceMotion = LocalReduceMotion.current
    val sweep = remember { Animatable(if (reduceMotion) 1f else 0f) }
    LaunchedEffect(reduceMotion) {
        if (reduceMotion) {
            sweep.snapTo(1f)
        } else {
            sweep.snapTo(0f)
            sweep.animateTo(1f, animationSpec = FuelstrideMotion.spatialDefault(reduceMotion = false))
        }
    }
    Box(
        modifier = modifier
            .size(size)
            .clearAndSetSemantics { contentDescription = summary },
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val centre = Offset(this.size.width / 2f, this.size.height / 2f)
            val margin = if (plate != null) PLATE_MARGIN.toPx() else 0f
            if (plate != null) {
                drawCircle(color = plate, radius = this.size.minDimension / 2f, center = centre)
            }
            val strokeWidth = this.size.minDimension * if (plate != null) 0.12f else 0.17f
            val radius = (this.size.minDimension - strokeWidth) / 2f - margin
            if (total <= 0f) {
                drawCircle(
                    color = if (onField) {
                        colorScheme.colorFor(Role.OnField).copy(alpha = 0.26f)
                    } else {
                        colorScheme.surfaceContainerHighest
                    },
                    radius = radius,
                    center = centre,
                    style = Stroke(width = strokeWidth)
                )
            } else {
                val fractions = listOf(protein / total, carbs / total, fat / total)
                val gap = 14f
                var start = -90f
                fractions.forEachIndexed { index, fraction ->
                    val span = fraction * 360f
                    val sweepStart = start + gap / 2f
                    val sweepSpan = max(span - gap, 0.5f) * sweep.value
                    if (fraction > 0f) {
                        drawArc(
                            color = colours[index],
                            startAngle = sweepStart,
                            sweepAngle = sweepSpan,
                            useCenter = false,
                            topLeft = Offset(centre.x - radius, centre.y - radius),
                            size = Size(radius * 2f, radius * 2f),
                            style = Stroke(width = strokeWidth, cap = StrokeCap.Round)
                        )
                    }
                    start += span
                }
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            HeroNumber(
                value = kilojoules,
                modifier = Modifier.width(size * 0.56f),
                style = HeroNumberStyle.HeroSmall,
                colorRole = textRole,
                startFromZero = startFromZero,
                fit = true,
                formatter = { String.format(java.util.Locale.ROOT, "%,d", it) }
            )
            Text(
                text = unit,
                role = TextRole.TitleMedium,
                colorRole = textRole
            )
        }
    }
}

/** Per-channel 8-bit sRGB multiply, shared by the overlapping circles layout. */
public fun multiplyColours(first: Color, second: Color): Color = Color(
    red = ((first.red * 255f + 0.5f).toInt() * (second.red * 255f + 0.5f).toInt() + 127) / 255,
    green = ((first.green * 255f + 0.5f).toInt() * (second.green * 255f + 0.5f).toInt() + 127) / 255,
    blue = ((first.blue * 255f + 0.5f).toInt() * (second.blue * 255f + 0.5f).toInt() + 127) / 255
)

/** A deterministic piece of recipe cover art: one of three layouts and three resolved colours. */
public data class RecipeCoverArt(public val layout: RecipeCoverLayout, public val colours: List<Color>)

/** The three cover art layouts, in the order the hash chooses them. */
public enum class RecipeCoverLayout {
    StackedArcs,
    OverlappingCircles,
    DiagonalBands
}

/**
 * Recipe cover art rules, shared with the iOS task so both platforms draw the same cover for the
 * same recipe.
 *
 * Hash: 32-bit FNV-1a over the recipe id's Unicode scalar values, with integer maths only:
 * `hash = 2166136261` then for each scalar `c`: `hash = hash XOR c` (unsigned 32-bit), then
 * `hash = (hash * 16777619) mod 2^32`. The layout is `layoutIndex = hash mod 3` in this order:
 * 0 stacked arcs, 1 overlapping circles, 2 diagonal bands.
 *
 * Colours: the aisle colours of the three heaviest ingredients, heaviest first, resolved for the
 * active scheme (light or dark). Fewer than three aisles repeat the last (or use Other when empty).
 *
 * Geometry on a 112 x 112 unit square, scaled to the bounds:
 * - StackedArcs: background colour A; circle centred (56, 124) radius 86 in B; radius 56 in C;
 *   radius 28 in A.
 * - OverlappingCircles: background C; circle centred (36, 44) radius 40 in A; circle centred
 *   (82, 74) radius 40 in B, multiplied over the background as multiply(B, C) and over circle A
 *   as multiply(B, A). `multiply(x, y)` is per channel `(x * y + 127) / 255` using 8-bit sRGB
 *   channels.
 * - DiagonalBands: background A; band 1 polygon (-10,70) (70,-10) (114,-10) (-10,114) in B;
 *   band 2 polygon (30,122) (122,30) (122,74) (74,122) in C.
 */
@Suppress("MagicNumber")
public fun recipeCoverHash(recipeId: String): Long {
    var hash = 2_166_136_261L
    var index = 0
    while (index < recipeId.length) {
        val codePoint = recipeId.codePointAt(index)
        hash = hash xor codePoint.toLong()
        hash = (hash * 16_777_619L) and 0xFFFFFFFFL
        index += Character.charCount(codePoint)
    }
    return hash
}

/** The layout and resolved colours [RecipeCover] uses for [recipeId], deterministically. */
public fun recipeCoverArt(recipeId: String, aisles: List<Aisle>, dark: Boolean): RecipeCoverArt {
    val hash = recipeCoverHash(recipeId)
    val layout = RecipeCoverLayout.entries[(hash % 3L).toInt()]
    val padded = List(3) { index ->
        val aisle = aisles.getOrNull(index) ?: aisles.lastOrNull() ?: Aisle.Other
        aisle.token.colorFor(dark)
    }
    return RecipeCoverArt(layout = layout, colours = padded)
}

/**
 * Generated cover art for a recipe (docs/DESIGN_LANGUAGE.md §8). Same recipe id and aisles give
 * the same art on both platforms. Decorative, so hidden from accessibility; see [recipeCoverHash]
 * for the shared rules.
 */
@Composable
public fun RecipeCover(
    recipeId: String,
    aisles: List<Aisle>,
    modifier: Modifier = Modifier,
    shape: androidx.compose.ui.graphics.Shape = FuelstrideTokens.cardShape
) {
    val dark = LocalDarkTheme.current
    val art = remember(recipeId, aisles, dark) { recipeCoverArt(recipeId, aisles, dark) }
    Canvas(
        modifier = modifier
            .clip(shape)
            .clearAndSetSemantics {}
    ) {
        val sx = size.width / 112f
        val sy = size.height / 112f
        val a = art.colours[0]
        val b = art.colours[1]
        val c = art.colours[2]
        fun x(value: Float): Float = value * sx
        fun y(value: Float): Float = value * sy
        when (art.layout) {
            RecipeCoverLayout.StackedArcs -> {
                drawRect(color = a)
                drawCircle(color = b, radius = 86f * max(sx, sy), center = Offset(x(56f), y(124f)))
                drawCircle(color = c, radius = 56f * max(sx, sy), center = Offset(x(56f), y(124f)))
                drawCircle(color = a, radius = 28f * max(sx, sy), center = Offset(x(56f), y(124f)))
            }

            RecipeCoverLayout.OverlappingCircles -> {
                drawRect(color = c)
                val radius = 40f * max(sx, sy)
                val circleA = Offset(x(36f), y(44f))
                val circleB = Offset(x(82f), y(74f))
                drawCircle(color = a, radius = radius, center = circleA)
                drawCircle(color = multiplyColours(b, c), radius = radius, center = circleB)
                val clip = Path().apply { addOval(Rect(circleA, radius)) }
                clipPath(clip) {
                    drawCircle(color = multiplyColours(b, a), radius = radius, center = circleB)
                }
            }

            RecipeCoverLayout.DiagonalBands -> {
                drawRect(color = a)
                val bandOne = Path().apply {
                    moveTo(x(-10f), y(70f))
                    lineTo(x(70f), y(-10f))
                    lineTo(x(114f), y(-10f))
                    lineTo(x(-10f), y(114f))
                    close()
                }
                val bandTwo = Path().apply {
                    moveTo(x(30f), y(122f))
                    lineTo(x(122f), y(30f))
                    lineTo(x(122f), y(74f))
                    lineTo(x(74f), y(122f))
                    close()
                }
                drawPath(path = bandOne, color = b)
                drawPath(path = bandTwo, color = c)
            }
        }
    }
}

/**
 * The recipe screen's full-bleed hero: the [RecipeCover] with the title sitting on it
 * (docs/DESIGN_LANGUAGE.md §9.3). A dark shade under the title keeps it readable over any cover
 * colour. The hero grows with the title and never clips it.
 */
@Composable
public fun RecipeCoverHero(recipeId: String, aisles: List<Aisle>, title: String, modifier: Modifier = Modifier) {
    val shade = colorFromArgb(GeneratedTokens.Fields.scrim.color)
    Box(modifier = modifier.fillMaxWidth()) {
        RecipeCover(
            recipeId = recipeId,
            aisles = aisles,
            modifier = Modifier.matchParentSize(),
            shape = RectangleShape
        )
        Column(modifier = Modifier.fillMaxWidth()) {
            Spacer(modifier = Modifier.height(COVER_HERO_ART_HEIGHT))
            Spacer(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(COVER_SHADE_RAMP)
                    .background(
                        Brush.verticalGradient(listOf(shade.copy(alpha = 0f), shade.copy(alpha = COVER_SHADE_ALPHA)))
                    )
            )
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(shade.copy(alpha = COVER_SHADE_ALPHA))
                    .padding(start = 20.dp, end = 20.dp, bottom = 20.dp)
            ) {
                Statement(
                    text = title,
                    modifier = Modifier.semantics { heading() },
                    colorRole = Role.OnField
                )
            }
        }
    }
}

private val COVER_HERO_ART_HEIGHT = 168.dp
private val COVER_SHADE_RAMP = 56.dp
private const val COVER_SHADE_ALPHA: Float = 0.68f
private val PLATE_MARGIN = 12.dp

/** The key to a [PlateRing]: a swatch, the macro's name and its grams, wrapping as needed. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
public fun MacroLegend(proteinG: Float, carbsG: Float, fatG: Float, modifier: Modifier = Modifier) {
    val dark = LocalDarkTheme.current
    val entries = listOf(
        Triple("Protein", proteinG, GeneratedTokens.Macros.protein.colorFor(dark)),
        Triple("Carbs", carbsG, GeneratedTokens.Macros.carbs.colorFor(dark)),
        Triple("Fat", fatG, GeneratedTokens.Macros.fat.colorFor(dark))
    )
    FlowRow(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        entries.forEach { (name, grams, color) ->
            Row(
                modifier = Modifier.semantics(mergeDescendants = true) {},
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(modifier = Modifier.size(14.dp).background(color, RoundedCornerShape(4.dp)))
                Text(
                    text = "$name ${max(grams, 0f).roundToInt()} g",
                    role = TextRole.TitleSmall,
                    tabularNumbers = true
                )
            }
        }
    }
}
