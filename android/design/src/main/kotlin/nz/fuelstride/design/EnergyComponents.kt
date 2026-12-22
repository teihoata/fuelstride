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
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlin.math.max

/** The AGSL field shader used on Android 13+ (docs/DESIGN_LANGUAGE.md §8). */
private const val FIELD_AGSL: String = """
uniform float2 uSize;
uniform float uTime;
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
    val token = GeneratedTokens.Fields.token(field)
    val stops = remember(token, dark) { token.stops(dark) }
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
    Box(modifier = modifier.clip(shape)) {
        if (useShader) {
            RuntimeShaderField(
                stops = stops,
                reduceMotion = reduceMotion,
                modifier = Modifier.fillMaxSize()
            )
        } else {
            Canvas(modifier = Modifier.fillMaxSize()) {
                drawStaticField(stops)
            }
        }
        if (pulse != 0) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                drawRect(
                    color = stops[3].copy(alpha = 0.30f * pulseAlpha.value),
                    blendMode = androidx.compose.ui.graphics.BlendMode.Screen
                )
            }
        }
        content()
    }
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
private fun RuntimeShaderField(stops: List<Color>, reduceMotion: Boolean, modifier: Modifier = Modifier) {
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
                applyShaderUniforms(shader, this, stops, if (reduceMotion) 0f else time)
                paint.shader = shader
                canvas.nativeCanvas.drawRect(0f, 0f, size.width, size.height, paint)
            }
        }
    }
}

@androidx.annotation.RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun applyShaderUniforms(shader: RuntimeShader, canvas: DrawScope, stops: List<Color>, time: Float) {
    shader.setFloatUniform("uSize", canvas.size.width, canvas.size.height)
    shader.setFloatUniform("uTime", time)
    shader.setFloatUniform("uDeep", stops[0].red, stops[0].green, stops[0].blue, 1f)
    shader.setFloatUniform("uMid", stops[1].red, stops[1].green, stops[1].blue, 1f)
    shader.setFloatUniform("uVivid", stops[2].red, stops[2].green, stops[2].blue, 1f)
    shader.setFloatUniform("uHighlight", stops[3].red, stops[3].green, stops[3].blue, 1f)
}

private fun DrawScope.drawStaticField(stops: List<Color>) {
    drawRect(color = stops[0])
    val extent = max(size.width, size.height)
    drawRect(
        brush = Brush.radialGradient(
            colors = listOf(stops[3], stops[3].copy(alpha = 0f)),
            center = Offset(size.width, 0f),
            radius = extent * 0.50f
        )
    )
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
                FittedHeroText(text = shown, style = textStyle, color = color, role = role)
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
private fun FittedHeroText(text: String, style: TextStyle, color: Color, role: TextRole) {
    val content: @Composable () -> Unit = {
        BasicText(
            text = text,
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

/** The spoken headline in `statement`, at most three lines (docs/DESIGN_LANGUAGE.md §4 and §8). */
@Composable
public fun Statement(
    text: String,
    modifier: Modifier = Modifier,
    colorRole: Role = Role.OnSurface,
    textAlign: TextAlign? = null
) {
    Text(
        text = text,
        modifier = modifier,
        role = TextRole.Statement,
        colorRole = colorRole,
        textAlign = textAlign,
        maxLines = 3
    )
}

/**
 * A 270-degree arc, 16 dp thick with round caps, sweeping to its value with a [HeroNumber] inside.
 * Replaces the thin ring for readiness (docs/DESIGN_LANGUAGE.md §8).
 */
@Suppress("LongParameterList", "LongMethod")
@Composable
public fun ArcGauge(
    value: Int,
    modifier: Modifier = Modifier,
    maxValue: Int = 100,
    label: String = "Readiness",
    style: HeroNumberStyle = HeroNumberStyle.Hero,
    colorRole: Role = Role.OnField,
    trackRole: Role? = null,
    startFromZero: Boolean = false,
    size: Dp = 240.dp,
    icon: ImageVector? = null,
    iconDescription: String? = null
) {
    val fraction = if (maxValue > 0) (value.toFloat() / maxValue).coerceIn(0f, 1f) else 0f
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
    val description = "$label, $value out of $maxValue."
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
            HeroNumber(
                value = value.toLong(),
                style = style,
                colorRole = colorRole,
                startFromZero = startFromZero
            )
            if (icon != null) {
                Icon(symbol = icon, contentDescription = iconDescription, tintRole = colorRole)
            }
        }
    }
}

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
                modifier = Modifier.size(26.dp)
            )
        }
    }
}

private fun Energy.accentRole(): Role = when (this) {
    Energy.Stride -> Role.Primary
    Energy.Fuel -> Role.Tertiary
    Energy.Dusk -> Role.Secondary
}

private fun Energy.onContainerRole(): Role = when (this) {
    Energy.Stride -> Role.OnPrimaryContainer
    Energy.Fuel -> Role.OnTertiaryContainer
    Energy.Dusk -> Role.OnSecondaryContainer
}

private fun Energy.containerRole(): Role = when (this) {
    Energy.Stride -> Role.PrimaryContainer
    Energy.Fuel -> Role.TertiaryContainer
    Energy.Dusk -> Role.SecondaryContainer
}

/**
 * A square-ish tile filled with an energy's container colour: an `eyebrow`, a big value, one line
 * of text and one action (docs/DESIGN_LANGUAGE.md §8).
 */
@Suppress("LongParameterList", "LongMethod")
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
    actionText: String = actionLabel
) {
    val colorScheme = MaterialTheme.colorScheme
    val container = colorScheme.energyContainer(energy)
    val content = colorScheme.energyOnContainer(energy)
    val shape = FuelstrideTokens.cardShape
    Column(
        modifier = modifier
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
            .padding(16.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text(
            text = eyebrow,
            role = TextRole.Eyebrow,
            colorRole = energy.onContainerRole()
        )
        Row(
            modifier = Modifier.padding(top = 8.dp),
            verticalAlignment = Alignment.Bottom
        ) {
            Text(
                text = value,
                modifier = Modifier
                    .alignByBaseline()
                    .padding(end = 0.dp),
                role = TextRole.DisplaySmall,
                colorRole = energy.onContainerRole(),
                tabularNumbers = true,
                maxLines = 1
            )
            if (unit != null) {
                Text(
                    text = unit,
                    modifier = Modifier
                        .alignByBaseline()
                        .padding(start = 4.dp),
                    role = TextRole.TitleSmall,
                    colorRole = energy.onContainerRole()
                )
            }
        }
        Text(
            text = line,
            modifier = Modifier.padding(top = 6.dp),
            role = TextRole.BodySmall,
            colorRole = energy.onContainerRole()
        )
        Box(modifier = Modifier.padding(top = 12.dp)) {
            Box(
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .pressSquash()
                    .clip(FuelstrideTokens.fullShape)
                    .clickable(
                        role = SemanticsRole.Button,
                        onClickLabel = actionText,
                        onClick = onAction
                    )
                    .semantics { contentDescription = actionText }
                    .padding(horizontal = 14.dp),
                contentAlignment = Alignment.CenterStart
            ) {
                Box(
                    modifier = Modifier
                        .clip(FuelstrideTokens.fullShape)
                        .background(content)
                        .padding(horizontal = 14.dp, vertical = 7.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = actionLabel,
                        role = TextRole.LabelLarge,
                        colorRole = energy.containerRole()
                    )
                }
            }
        }
    }
}
