@file:Suppress("MagicNumber", "TooManyFunctions")

package nz.fuelstride.design

import android.graphics.RuntimeShader
import android.os.Build
import android.os.PowerManager
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text as M3Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlin.math.max
import kotlin.math.min

/** The AGSL field shader used on Android 13+ (docs/DESIGN_LANGUAGE.md §8). */
private const val FIELD_AGSL: String = """
uniform float2 uSize;
uniform float uTime;
uniform float uCore;
uniform float4 uDeep;
uniform float4 uMid;
uniform float4 uVivid;
uniform float4 uHighlight;

half4 main(float2 p) {
    float2 uv = p / uSize;
    float drift = uTime * 6.2831853;
    float2 centreVivid = float2(0.62 + 0.08 * cos(drift), 0.44 + 0.08 * sin(drift));
    float2 centreMid = float2(0.22 + 0.08 * cos(drift + 2.1), 0.88 + 0.06 * sin(drift + 1.3));
    float2 centreHighlight = float2(1.0 + 0.06 * cos(drift + 4.2), 0.02 + 0.05 * sin(drift + 3.4));
    half3 colour = half3(uDeep.rgb);
    float midMix = clamp(1.0 - distance(uv, centreMid) / 0.95, 0.0, 1.0);
    colour = mix(colour, half3(uMid.rgb), half(midMix * midMix));
    float vividMix = smoothstep(0.80, 0.0, distance(uv, centreVivid));
    colour = mix(colour, half3(uVivid.rgb), half(vividMix * 0.92));
    float highlightMix = smoothstep(0.52, 0.0, distance(uv, centreHighlight));
    if (uCore > 0.0) {
        float corner = distance(p, centreHighlight * uSize) / min(uSize.x, uSize.y);
        highlightMix = smoothstep(0.7, uCore, corner);
    }
    colour = mix(colour, half3(uHighlight.rgb), half(highlightMix));
    return half4(colour, 1.0);
}
"""

/**
 * The animated energy field of docs/DESIGN_LANGUAGE.md §1.3 and §8.
 *
 * Android 13+ draws a slow-drifting runtime shader; older devices, reduce motion, battery saver,
 * previews and tests draw the same field as layered radial gradients (a frozen frame).
 */
@Composable
public fun EnergyField(
    energy: Energy = Energy.Stride,
    modifier: Modifier = Modifier,
    shape: Shape = RectangleShape,
    pulse: Int = 0,
    content: @Composable BoxScope.() -> Unit = {}
) {
    EnergyField(field = energy.field, modifier = modifier, shape = shape, pulse = pulse, content = content)
}

/**
 * The same field by [FieldName], including [FieldName.Dawn] for onboarding, the app icon and the
 * splash.
 */
@Composable
public fun EnergyField(
    field: FieldName,
    modifier: Modifier = Modifier,
    shape: Shape = RectangleShape,
    pulse: Int = 0,
    content: @Composable BoxScope.() -> Unit = {}
) {
    val dark = LocalDarkTheme.current
    val reduceMotion = LocalReduceMotion.current
    val inspection = LocalInspectionMode.current
    val context = LocalContext.current
    val powerSaving = remember(context) {
        context.getSystemService(PowerManager::class.java)?.isPowerSaveMode == true
    }
    val stops = remember(field, dark) { fieldStops(field, dark) }
    // Dawn's glow has a solid heart, so little of the field sits between its two colours.
    val glowCore = if (field == FieldName.Dawn) DAWN_GLOW_CORE else 0f
    val resumed = rememberLifecycleResumed()
    val useShader = shouldUseRuntimeFieldShader(
        sdkInt = Build.VERSION.SDK_INT,
        reduceMotion = reduceMotion,
        powerSaving = powerSaving,
        inspection = inspection,
        resumed = resumed
    )
    val pulseAlpha = remember { Animatable(0f) }
    LaunchedEffect(pulse, reduceMotion) {
        if (pulse == 0) return@LaunchedEffect
        pulseAlpha.snapTo(0f)
        pulseAlpha.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = if (reduceMotion) 150 else 420)
        )
        pulseAlpha.animateTo(targetValue = 0f, animationSpec = tween(durationMillis = if (reduceMotion) 150 else 520))
    }
    // The field takes its content's size too, such as a hero that grows with text in a scroll.
    Box(modifier = modifier.clip(shape)) {
        if (useShader) {
            RuntimeShaderField(
                stops = stops,
                reduceMotion = reduceMotion,
                glowCore = glowCore,
                modifier = Modifier.matchParentSize()
            )
        } else {
            Canvas(modifier = Modifier.matchParentSize()) {
                drawStaticField(stops, glowCore)
            }
        }
        if (pulse != 0) {
            Canvas(modifier = Modifier.matchParentSize()) {
                drawRect(
                    color = stops[3].copy(alpha = 0.30f * pulseAlpha.value),
                    blendMode = androidx.compose.ui.graphics.BlendMode.Screen
                )
            }
        }
        content()
    }
}

private const val DAWN_GLOW_CORE: Float = 0.25f

/** The reach of dawn's glow, as a share of the field's shorter side, so it stays in its corner. */
private const val DAWN_GLOW_REACH: Float = 0.7f

/** A field's four colours. Dawn is the Stride field with a Fuel glow in place of its highlight. */
internal fun fieldStops(field: FieldName, dark: Boolean): List<Color> {
    val token = GeneratedTokens.Fields.token(field)
    if (field != FieldName.Dawn) return token.stops(dark)
    return GeneratedTokens.Fields.stride.stops(dark).take(3) + token.stops(dark)[3]
}

/** Whether the containing lifecycle is resumed, so field drift pauses in the background. */
@Composable
private fun rememberLifecycleResumed(): Boolean {
    val lifecycleOwner = LocalLifecycleOwner.current
    var resumed by remember(lifecycleOwner) {
        mutableStateOf(lifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED))
    }
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> resumed = true
                Lifecycle.Event.ON_PAUSE -> resumed = false
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    return resumed
}

/** Whether the Android 13+ runtime shader draws the field or the static layered gradients do. */
internal fun shouldUseRuntimeFieldShader(
    sdkInt: Int,
    reduceMotion: Boolean,
    powerSaving: Boolean,
    inspection: Boolean,
    resumed: Boolean = true
): Boolean = !reduceMotion && !inspection && !powerSaving && resumed && sdkInt >= Build.VERSION_CODES.TIRAMISU

@Composable
private fun RuntimeShaderField(
    stops: List<Color>,
    reduceMotion: Boolean,
    glowCore: Float,
    modifier: Modifier = Modifier
) {
    val shader = remember {
        @Suppress("NewApi")
        RuntimeShader(FIELD_AGSL)
    }
    val transition = rememberInfiniteTransition(label = "fieldDrift")
    val time by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = FuelstrideMotionDefaults.FIELD_DRIFT_MILLIS)
        ),
        label = "fieldTime"
    )
    Canvas(modifier = modifier) {
        drawIntoCanvas { canvas ->
            val paint = android.graphics.Paint()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                applyShaderUniforms(shader, this, stops, glowCore, if (reduceMotion) 0f else time)
                paint.shader = shader
                canvas.nativeCanvas.drawRect(0f, 0f, size.width, size.height, paint)
            }
        }
    }
}

@androidx.annotation.RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun applyShaderUniforms(
    shader: RuntimeShader,
    canvas: DrawScope,
    stops: List<Color>,
    glowCore: Float,
    time: Float
) {
    shader.setFloatUniform("uCore", glowCore)
    shader.setFloatUniform("uSize", canvas.size.width, canvas.size.height)
    shader.setFloatUniform("uTime", time)
    shader.setFloatUniform("uDeep", stops[0].red, stops[0].green, stops[0].blue, 1f)
    shader.setFloatUniform("uMid", stops[1].red, stops[1].green, stops[1].blue, 1f)
    shader.setFloatUniform("uVivid", stops[2].red, stops[2].green, stops[2].blue, 1f)
    shader.setFloatUniform("uHighlight", stops[3].red, stops[3].green, stops[3].blue, 1f)
}

private fun DrawScope.drawStaticField(stops: List<Color>, glowCore: Float) {
    drawRect(color = stops[0])
    val extent = max(size.width, size.height)
    // A glow with a solid heart goes on top; a soft highlight stays under the other colours.
    if (glowCore == 0f) drawFieldGlow(stops[3], extent, glowCore)
    drawRect(
        brush = Brush.radialGradient(
            colors = listOf(stops[2], stops[2].copy(alpha = 0f)),
            center = Offset(size.width * 0.62f, size.height * 0.44f),
            radius = extent * 0.58f
        )
    )
    drawRect(
        brush = Brush.radialGradient(
            colors = listOf(stops[1], stops[1].copy(alpha = 0f)),
            center = Offset(size.width * 0.22f, size.height * 0.88f),
            radius = extent * 0.95f
        )
    )
    if (glowCore > 0f) drawFieldGlow(stops[3], extent, glowCore)
}

private fun DrawScope.drawFieldGlow(colour: Color, extent: Float, core: Float) {
    drawRect(
        brush = Brush.radialGradient(
            0f to colour,
            core to colour,
            1f to colour.copy(alpha = 0f),
            center = Offset(size.width, 0f),
            radius = if (core > 0f) min(size.width, size.height) * DAWN_GLOW_REACH else extent * 0.50f
        )
    )
}

/** The smooth vertical field scrim of docs/DESIGN_LANGUAGE.md §1.3, behind large text blocks. */
public fun Modifier.fieldScrim(): Modifier = drawBehind {
    val scrim = GeneratedTokens.Fields.scrim
    val color = colorFromArgb(scrim.color)
    drawRect(
        brush = Brush.verticalGradient(
            colors = listOf(
                color.copy(alpha = scrim.topOpacity),
                color.copy(alpha = scrim.bottomOpacity)
            )
        )
    )
}

/** A field's deep colour in the active scheme: the one that always carries [Role.OnField] text. */
@Composable
internal fun FieldName.deep(): Color = GeneratedTokens.Fields.token(this).stops(LocalDarkTheme.current)[0]

/**
 * Shades the top of a field with its own deep colour, fading to nothing over [height], so small
 * text such as a week strip can sit at the top of a hero without meeting the field's highlight
 * (docs/DESIGN_LANGUAGE.md §1.3).
 */
@Composable
public fun Modifier.fieldHeaderShade(field: FieldName, height: Dp = 200.dp): Modifier {
    val deep = field.deep()
    return drawBehind {
        val end = height.toPx()
        drawRect(
            brush = Brush.verticalGradient(
                0f to deep,
                HEADER_SHADE_SOLID to deep,
                1f to deep.copy(alpha = 0f),
                endY = end
            ),
            size = Size(size.width, end)
        )
    }
}

private const val HEADER_SHADE_SOLID: Float = 0.6f

/** The two hero type sizes for [HeroNumber]. */
public enum class HeroNumberStyle {
    Hero,
    HeroSmall
}

/**
 * A number in `hero` or `heroSmall` with its unit on the same baseline and an optional `eyebrow`.
 * Rolls up from zero on arrive when [startFromZero] is on.
 */
@Suppress("LongParameterList")
@Composable
public fun HeroNumber(
    value: Long,
    modifier: Modifier = Modifier,
    eyebrow: String? = null,
    unit: String? = null,
    style: HeroNumberStyle = HeroNumberStyle.Hero,
    colorRole: Role = Role.OnSurface,
    eyebrowRole: Role = Role.OnSurfaceVariant,
    startFromZero: Boolean = false,
    fit: Boolean = false,
    formatter: (Long) -> String = { it.toString() }
) {
    val role = if (style == HeroNumberStyle.Hero) TextRole.Hero else TextRole.HeroSmall
    val textStyle = role.style(MaterialTheme.typography)
    val color = MaterialTheme.colorScheme.colorFor(colorRole)
    val shown = formatter(value)
    Column(modifier = modifier) {
        if (eyebrow != null) {
            Text(text = eyebrow, role = TextRole.Eyebrow, colorRole = eyebrowRole)
        }
        Row(verticalAlignment = Alignment.Bottom) {
            if (fit) {
                FittedHeroText(
                    text = shown,
                    style = textStyle,
                    color = color,
                    role = role,
                    // Weighted, so the unit is measured first and keeps its room.
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .alignByBaseline()
                )
            } else {
                RollingNumber(
                    value = value,
                    modifier = Modifier.alignByBaseline(),
                    role = role,
                    colorRole = colorRole,
                    startFromZero = startFromZero,
                    formatter = formatter
                )
            }
            if (unit != null) {
                Text(
                    text = unit,
                    modifier = Modifier
                        .alignByBaseline()
                        .padding(start = 4.dp),
                    role = TextRole.TitleMedium,
                    colorRole = colorRole
                )
            }
        }
    }
}

@Composable
private fun FittedHeroText(
    text: String,
    style: TextStyle,
    color: Color,
    role: TextRole,
    modifier: Modifier = Modifier
) {
    val content: @Composable () -> Unit = {
        BasicText(
            text = text,
            modifier = modifier,
            style = style.copy(fontFeatureSettings = "tnum", textAlign = TextAlign.Center),
            color = { color },
            maxLines = 1,
            autoSize = TextAutoSize.StepBased(minFontSize = 20.sp, maxFontSize = style.fontSize, stepSize = 2.sp)
        )
    }
    if (role == TextRole.Hero) {
        val density = LocalDensity.current
        CompositionLocalProvider(
            LocalDensity provides Density(density.density, minOf(density.fontScale, MAX_HERO_FONT_SCALE)),
            content = content
        )
    } else {
        content()
    }
}

/** Splits a statement into its sentences, breaking only after `.`, `!` or `?`. */
internal fun splitStatementSentences(text: String): List<String> =
    text.trim().split(Regex("(?<=[.!?])\\s+")).map { it.trim() }.filter { it.isNotEmpty() }

/** The lines and chosen font size for a [Statement]. */
internal data class StatementLayout(val lines: List<String>, val fontSizeSp: Float)

private const val STATEMENT_MIN_SIZE_SP: Float = 16f
private const val STATEMENT_SIZE_STEP_SP: Float = 2f

/**
 * A statement of several sentences breaks only between them, stepping down in size until each fits.
 * A single sentence that does not fit on one line breaks into two balanced lines at the same size,
 * and steps down only if those do not fit either. No wrap leaves one word alone on a line.
 */
@Suppress("ReturnCount")
internal fun breakStatementLines(
    text: String,
    maxWidthPx: Int,
    baseSizeSp: Float,
    measure: (String, Float) -> Int
): StatementLayout {
    val sentences = splitStatementSentences(text)
    if (sentences.isEmpty()) return StatementLayout(listOf(text), baseSizeSp)
    val unbounded = maxWidthPx <= 0 || maxWidthPx == Int.MAX_VALUE
    if (unbounded) return StatementLayout(sentences, baseSizeSp)
    var size = baseSizeSp
    while (size >= STATEMENT_MIN_SIZE_SP) {
        if (sentences.size == 1 && measure(sentences[0], size) > maxWidthPx) {
            balancedLines(sentences[0], size, maxWidthPx, measure)?.let { return StatementLayout(it, size) }
        }
        if (sentences.all { measure(it, size) <= maxWidthPx }) {
            return StatementLayout(sentences, size)
        }
        size -= STATEMENT_SIZE_STEP_SP
    }
    val floor = STATEMENT_MIN_SIZE_SP
    val lines = sentences.flatMap { sentence -> wrapSentence(sentence, floor, maxWidthPx, measure) }
    return StatementLayout(lines, floor)
}

/**
 * The two most even lines a sentence breaks into at [sizeSp], with at least two words on each, or
 * null when no such pair fits.
 */
private fun balancedLines(
    sentence: String,
    sizeSp: Float,
    maxWidthPx: Int,
    measure: (String, Float) -> Int
): List<String>? {
    val words = sentence.split(Regex("\\s+")).filter { it.isNotEmpty() }
    return (2..words.size - 2)
        .map { listOf(words.take(it).joinToString(" "), words.drop(it).joinToString(" ")) }
        .map { lines -> lines to lines.maxOf { measure(it, sizeSp) } }
        .filter { (_, widest) -> widest <= maxWidthPx }
        .minByOrNull { (_, widest) -> widest }
        ?.first
}

@Suppress("CyclomaticComplexMethod", "ReturnCount")
private fun wrapSentence(
    sentence: String,
    sizeSp: Float,
    maxWidthPx: Int,
    measure: (String, Float) -> Int
): List<String> {
    if (measure(sentence, sizeSp) <= maxWidthPx) return listOf(sentence)
    val words = sentence.split(Regex("\\s+")).filter { it.isNotEmpty() }
    if (words.size <= 1) return listOf(sentence)
    val lines = mutableListOf<MutableList<String>>()
    var current = mutableListOf<String>()
    words.forEach { word ->
        val candidate = if (current.isEmpty()) word else current.joinToString(" ") + " " + word
        if (current.isNotEmpty() && measure(candidate, sizeSp) > maxWidthPx) {
            lines.add(current)
            current = mutableListOf(word)
        } else {
            current.add(word)
        }
    }
    if (current.isNotEmpty()) lines.add(current)
    var changed = true
    while (changed && lines.size > 1) {
        changed = false
        for (index in lines.indices) {
            if (lines[index].size != 1) continue
            when {
                index > 0 && lines[index - 1].size > 1 -> {
                    lines[index].add(0, lines[index - 1].removeAt(lines[index - 1].size - 1))
                    changed = true
                }

                index < lines.size - 1 && lines[index + 1].size > 1 -> {
                    lines[index].add(lines[index + 1].removeAt(0))
                    changed = true
                }
            }
        }
    }
    return lines.map { it.joinToString(" ") }
}

/**
 * The spoken headline in `statement`, at most three lines (docs/DESIGN_LANGUAGE.md §4 and §8).
 * Several sentences break only between them; one long sentence takes two balanced lines. It steps
 * down in size only when that does not fit, and never leaves one word alone on a line.
 */
@Composable
public fun Statement(
    text: String,
    modifier: Modifier = Modifier,
    colorRole: Role = Role.OnSurface,
    textAlign: TextAlign? = null
) {
    val style = TextRole.Statement.style(MaterialTheme.typography)
    val color = MaterialTheme.colorScheme.colorFor(colorRole)
    val density = LocalDensity.current
    val cappedScale = minOf(density.fontScale, MAX_HERO_FONT_SCALE)
    val renderDensity = Density(density.density, fontScale = 1f)
    CompositionLocalProvider(LocalDensity provides renderDensity) {
        val measurer = rememberTextMeasurer()
        var maxWidthPx by remember { mutableIntStateOf(0) }
        Box(
            modifier = modifier
                .fillMaxWidth()
                .onSizeChanged { maxWidthPx = it.width }
        ) {
            val baseSize = style.fontSize.value * cappedScale
            val lineRatio = if (style.fontSize.value > 0f) {
                style.lineHeight.value / style.fontSize.value
            } else {
                1.05f
            }
            val layout = remember(text, maxWidthPx, baseSize, lineRatio, measurer) {
                breakStatementLines(text, maxWidthPx, baseSize) { sentence, size ->
                    measurer.measure(
                        text = AnnotatedString(sentence),
                        style = style.copy(
                            fontSize = size.sp,
                            lineHeight = (size * lineRatio).sp
                        ),
                        softWrap = false,
                        maxLines = 1
                    ).size.width
                }
            }
            M3Text(
                text = layout.lines.joinToString("\n"),
                modifier = Modifier
                    // An aligned statement needs the full width to align within.
                    .then(if (textAlign != null) Modifier.fillMaxWidth() else Modifier)
                    .clearAndSetSemantics { this.text = AnnotatedString(text) },
                style = style.copy(
                    fontSize = layout.fontSizeSp.sp,
                    lineHeight = (layout.fontSizeSp * lineRatio).sp
                ),
                color = color,
                textAlign = textAlign,
                maxLines = 3
            )
        }
    }
}

/**
 * A 270-degree arc, 16 dp thick with round caps, sweeping to its value with a [HeroNumber] inside.
 * Replaces the thin ring for readiness (docs/DESIGN_LANGUAGE.md §8).
 */
@Suppress("LongParameterList", "LongMethod")
@Composable
public fun ArcGauge(
    value: Int?,
    modifier: Modifier = Modifier,
    maxValue: Int = 100,
    label: String = "Readiness",
    style: HeroNumberStyle = HeroNumberStyle.Hero,
    colorRole: Role = Role.OnField,
    trackRole: Role? = null,
    startFromZero: Boolean = false,
    size: Dp = 240.dp,
    icon: ImageVector? = null,
    iconDescription: String? = null,
    caption: String? = null
) {
    val fraction = if (maxValue > 0 && value != null) (value.toFloat() / maxValue).coerceIn(0f, 1f) else 0f
    val reduceMotion = LocalReduceMotion.current
    val sweep = remember { Animatable(if (reduceMotion) 1f else 0f) }
    LaunchedEffect(reduceMotion, maxValue) {
        if (reduceMotion) {
            sweep.snapTo(1f)
        } else {
            sweep.snapTo(0f)
            sweep.animateTo(1f, animationSpec = FuelstrideMotion.spatialDefault(reduceMotion = false))
        }
    }
    val colorScheme = MaterialTheme.colorScheme
    val arcColor = colorScheme.colorFor(colorRole)
    val trackColor = if (trackRole != null) {
        colorScheme.colorFor(trackRole)
    } else if (colorRole == Role.OnField) {
        arcColor.copy(alpha = 0.26f)
    } else {
        colorScheme.surfaceContainerHighest
    }
    val description = if (value != null) "$label, $value out of $maxValue." else "$label, not available."
    Box(
        modifier = modifier
            .size(size)
            .clearAndSetSemantics {
                contentDescription = description
                progressBarRangeInfo = ProgressBarRangeInfo(fraction, 0f..1f)
            },
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val stroke = 16.dp.toPx()
            val inset = stroke / 2f + 2.dp.toPx()
            val arcSize = Size(this.size.width - inset * 2f, this.size.height - inset * 2f)
            val topLeft = Offset(inset, inset)
            drawArc(
                color = trackColor,
                startAngle = ARC_START,
                sweepAngle = ARC_SWEEP,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = stroke, cap = StrokeCap.Round)
            )
            if (fraction > 0f) {
                drawArc(
                    color = arcColor,
                    startAngle = ARC_START,
                    sweepAngle = ARC_SWEEP * fraction * sweep.value,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = stroke, cap = StrokeCap.Round)
                )
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            if (value != null) {
                HeroNumber(
                    value = value.toLong(),
                    style = style,
                    colorRole = colorRole,
                    startFromZero = startFromZero
                )
            } else {
                Text(text = NO_VALUE, role = TextRole.Hero, colorRole = colorRole)
            }
            if (caption != null) {
                // The caption shares the arc's fixed circle, so it stops growing with the number.
                val density = LocalDensity.current
                CompositionLocalProvider(
                    LocalDensity provides Density(density.density, minOf(density.fontScale, MAX_HERO_FONT_SCALE))
                ) {
                    Text(text = caption, role = TextRole.Eyebrow, colorRole = colorRole)
                }
            }
            if (icon != null) {
                Icon(symbol = icon, contentDescription = iconDescription, tintRole = colorRole)
            }
        }
    }
}

/** Shown in place of a gauge or tile value there is not enough data for. */
private const val NO_VALUE: String = "\u2013"

private const val SCALLOP_GLYPH_FRACTION: Float = 0.4f
private const val ARC_START: Float = 135f
private const val ARC_SWEEP: Float = 270f

/**
 * The 12-lobed scallop shape holding a short value or a glyph; fills with the energy's container
 * colour on completion (docs/DESIGN_LANGUAGE.md §3 and §8).
 */
@Suppress("LongParameterList", "LongMethod")
@Composable
public fun ScallopBadge(
    contentDescription: String,
    modifier: Modifier = Modifier,
    value: String? = null,
    symbol: ImageVector? = null,
    filled: Boolean = false,
    energy: Energy = LocalEnergy.current,
    size: Dp = 64.dp,
    onClick: (() -> Unit)? = null
) {
    val colorScheme = MaterialTheme.colorScheme
    val reduceMotion = LocalReduceMotion.current
    val container by animateColorAsState(
        targetValue = if (filled) colorScheme.energyContainer(energy) else colorScheme.surfaceContainerHigh,
        animationSpec = if (reduceMotion) {
            reducedMotionTween<Color>()
        } else {
            motionSpec<Color>(GeneratedTokens.Motion.effectsDefault)
        },
        label = "scallopFill"
    )
    val contentColor by animateColorAsState(
        targetValue = if (filled) colorScheme.energyOnContainer(energy) else colorScheme.energyAccent(energy),
        animationSpec = if (reduceMotion) {
            reducedMotionTween<Color>()
        } else {
            motionSpec<Color>(GeneratedTokens.Motion.effectsDefault)
        },
        label = "scallopContent"
    )
    val scale by animateFloatAsState(
        targetValue = if (filled) 1f else 0.94f,
        animationSpec = if (reduceMotion) reducedMotionTween() else motionSpec(GeneratedTokens.Motion.spatialBouncy),
        label = "scallopScale"
    )
    val shape = FuelstrideShapes.scallop
    val clickModifier = if (onClick != null) {
        Modifier
            .pressSquash()
            .clickable(role = SemanticsRole.Button, onClick = onClick)
    } else {
        Modifier
    }
    Box(
        modifier = modifier
            .size(size)
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .clip(shape)
            .background(container)
            .then(clickModifier)
            .clearAndSetSemantics { this.contentDescription = contentDescription },
        contentAlignment = Alignment.Center
    ) {
        if (value != null) {
            Text(
                text = value,
                role = TextRole.TitleLarge,
                colorRole = if (filled) energy.onContainerRole() else energy.accentRole(),
                textAlign = TextAlign.Center,
                tabularNumbers = true
            )
        } else if (symbol != null) {
            Image(
                imageVector = symbol,
                contentDescription = null,
                colorFilter = ColorFilter.tint(contentColor),
                modifier = Modifier.size(size * SCALLOP_GLYPH_FRACTION)
            )
        }
    }
}

/**
 * A square-ish tile filled with an energy's container colour: an `eyebrow`, a big value, one line
 * of text and one action (docs/DESIGN_LANGUAGE.md §8). The number shrinks to fit its tile beside
 * its unit, down to a floor, and then the tile grows so a number and unit never break or wrap.
 */
@Suppress("LongParameterList", "LongMethod", "CyclomaticComplexMethod")
@Composable
public fun EnergyTile(
    eyebrow: String,
    value: String,
    line: String,
    actionLabel: String,
    onAction: () -> Unit,
    modifier: Modifier = Modifier,
    unit: String? = null,
    energy: Energy = LocalEnergy.current,
    onClick: (() -> Unit)? = null,
    actionText: String = actionLabel,
    paper: Boolean = false,
    enabled: Boolean = true,
    secondaryLabel: String? = null,
    onSecondary: (() -> Unit)? = null,
    secondaryText: String? = secondaryLabel,
    numberDescription: String? = null
) {
    val dark = LocalDarkTheme.current
    val colorScheme = MaterialTheme.colorScheme
    val lightScheme = GeneratedTokens.lightSchemes.getValue(GeneratedTokens.Seed.BRAND).toColorScheme()
    val container: Color
    val content: Color
    val buttonContainer: Color
    val buttonContent: Color
    if (paper) {
        if (dark) {
            container = lightScheme.surface
            content = lightScheme.onSurface
            buttonContainer = lightScheme.onSurface
            buttonContent = lightScheme.surface
        } else {
            container = colorScheme.inverseSurface
            content = colorScheme.inverseOnSurface
            buttonContainer = colorScheme.surface
            buttonContent = colorScheme.onSurface
        }
    } else {
        container = colorScheme.energyContainer(energy)
        content = colorScheme.energyOnContainer(energy)
        buttonContainer = content
        buttonContent = colorScheme.energyContainer(energy)
    }
    val shape = FuelstrideTokens.cardShape
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    val numberStyle = TextRole.DisplaySmall.style(MaterialTheme.typography)
    val unitStyle = TextRole.TitleSmall.style(MaterialTheme.typography)
    val paddingPx = with(density) { 16.dp.toPx() }
    val gapPx = with(density) { 4.dp.toPx() }
    val unitWidthPx = if (unit != null) {
        measurer.measure(
            text = unit,
            style = unitStyle,
            softWrap = false,
            maxLines = 1
        ).size.width
    } else {
        0
    }
    val floorWidthPx = measureTileNumber(measurer, value, numberStyle, ENERGY_TILE_MIN_NUMBER_SP.toFloat())
    val requiredWidthDp = with(density) {
        (paddingPx * 2f + floorWidthPx + (if (unit != null) gapPx + unitWidthPx else 0f)).toDp()
    }
    // Two actions sit side by side, so a tile with both starts wider.
    val floorWidth = if (secondaryLabel != null) ENERGY_TILE_TWO_ACTION_WIDTH else ENERGY_TILE_MIN_WIDTH
    val minWidth = maxOf(floorWidth, requiredWidthDp)
    val outerModifier = modifier
        .width(minWidth)
        .then(
            if (onClick != null) {
                Modifier
                    .pressSquash()
                    .clip(shape)
                    .background(container)
                    .clickable(role = SemanticsRole.Button, onClick = onClick)
            } else {
                Modifier
                    .clip(shape)
                    .background(container)
            }
        )
    BoxWithConstraints(modifier = outerModifier.testTag(ENERGY_TILE_TAG)) {
        val availablePx = if (constraints.hasBoundedWidth) {
            (constraints.maxWidth - paddingPx * 2f - (if (unit != null) gapPx + unitWidthPx else 0f)).toInt()
        } else {
            Int.MAX_VALUE
        }
        val chosenSize = chooseTileNumberSize(measurer, value, numberStyle, availablePx)
        val lineRatio = if (numberStyle.fontSize.value > 0f) {
            numberStyle.lineHeight.value / numberStyle.fontSize.value
        } else {
            1.2f
        }
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.Center
        ) {
            M3Text(
                text = eyebrow.uppercase(java.util.Locale.ROOT),
                style = TextRole.Eyebrow.style(MaterialTheme.typography),
                color = content
            )
            Row(
                modifier = Modifier.padding(top = 8.dp).then(
                    if (numberDescription != null) {
                        Modifier.clearAndSetSemantics { contentDescription = numberDescription }
                    } else {
                        Modifier
                    }
                ),
                verticalAlignment = Alignment.Bottom
            ) {
                M3Text(
                    text = value,
                    modifier = Modifier.alignByBaseline(),
                    style = numberStyle.copy(
                        fontSize = chosenSize.sp,
                        lineHeight = (chosenSize * lineRatio).sp,
                        fontFeatureSettings = "tnum"
                    ),
                    color = content,
                    maxLines = 1,
                    softWrap = false
                )
                if (unit != null) {
                    M3Text(
                        text = unit,
                        modifier = Modifier
                            .alignByBaseline()
                            .padding(start = 4.dp),
                        style = unitStyle,
                        color = content,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
            M3Text(
                text = line,
                modifier = Modifier.padding(top = 6.dp),
                style = TextRole.BodySmall.style(MaterialTheme.typography),
                color = content
            )
            FlowRow(modifier = Modifier.padding(top = 12.dp)) {
                TileAction(
                    label = actionLabel,
                    description = actionText,
                    onClick = onAction,
                    enabled = enabled,
                    container = buttonContainer,
                    content = buttonContent
                )
                if (secondaryLabel != null && onSecondary != null) {
                    TileAction(
                        label = secondaryLabel,
                        description = secondaryText ?: secondaryLabel,
                        onClick = onSecondary,
                        enabled = enabled,
                        container = Color.Transparent,
                        content = content
                    )
                }
            }
        }
    }
}

/** One pill action on an [EnergyTile], inside a 48 dp touch target. */
@Suppress("LongParameterList")
@Composable
private fun TileAction(
    label: String,
    description: String,
    onClick: () -> Unit,
    enabled: Boolean,
    container: Color,
    content: Color
) {
    Box(
        modifier = Modifier
            .heightIn(min = 48.dp)
            .widthIn(min = 48.dp)
            .pressSquash(enabled = enabled)
            .clip(FuelstrideTokens.fullShape)
            .clickable(
                enabled = enabled,
                role = SemanticsRole.Button,
                onClickLabel = description,
                onClick = onClick
            )
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .clip(FuelstrideTokens.fullShape)
                .background(container)
                .padding(horizontal = 16.dp, vertical = 8.dp),
            contentAlignment = Alignment.Center
        ) {
            M3Text(text = label, style = TextRole.LabelLarge.style(MaterialTheme.typography), color = content)
        }
    }
}

private fun measureTileNumber(measurer: TextMeasurer, value: String, style: TextStyle, sizeSp: Float): Int {
    val ratio = if (style.fontSize.value > 0f) style.lineHeight.value / style.fontSize.value else 1.2f
    return measurer.measure(
        text = value,
        style = style.copy(fontSize = sizeSp.sp, lineHeight = (sizeSp * ratio).sp),
        softWrap = false,
        maxLines = 1
    ).size.width
}

private fun chooseTileNumberSize(measurer: TextMeasurer, value: String, style: TextStyle, availablePx: Int): Float {
    var size = style.fontSize.value
    while (size > ENERGY_TILE_MIN_NUMBER_SP) {
        if (measureTileNumber(measurer, value, style, size) <= availablePx) return size
        size -= 2f
    }
    return ENERGY_TILE_MIN_NUMBER_SP.toFloat()
}

/** Test tag for the energy tile root. */
public const val ENERGY_TILE_TAG: String = "energy-tile"

private val ENERGY_TILE_MIN_WIDTH = 156.dp
private val ENERGY_TILE_TWO_ACTION_WIDTH = 188.dp
private const val ENERGY_TILE_MIN_NUMBER_SP: Int = 20

/**
 * A soft glow of the energy's colour from the top-trailing corner, behind a hero that sits on the
 * bare surface rather than on a full field (the Shop total).
 */
@Composable
public fun Modifier.energyGlow(energy: Energy = LocalEnergy.current): Modifier {
    val color = MaterialTheme.colorScheme.energyContainer(energy)
    val strength = if (LocalDarkTheme.current) DARK_GLOW else LIGHT_GLOW
    return drawBehind {
        drawRect(
            Brush.radialGradient(
                colors = listOf(color.copy(alpha = strength), Color.Transparent),
                center = Offset(size.width * GLOW_CENTRE_X, size.height * GLOW_CENTRE_Y),
                radius = size.width
            )
        )
    }
}

private const val DARK_GLOW: Float = 0.42f
private const val LIGHT_GLOW: Float = 0.16f
private const val GLOW_CENTRE_X: Float = 0.85f
private const val GLOW_CENTRE_Y: Float = 0.1f
