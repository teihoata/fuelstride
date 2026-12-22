@file:Suppress("LongParameterList", "MagicNumber")

package nz.fuelstride.app.feature.onboarding

import android.app.Activity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyField
import nz.fuelstride.design.Eyebrow
import nz.fuelstride.design.FieldName
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.LocalDarkTheme
import nz.fuelstride.design.LocalEnergy
import nz.fuelstride.design.Role
import nz.fuelstride.design.ScallopBadge
import nz.fuelstride.design.ScallopProgress
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Surface
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Toast
import nz.fuelstride.design.fieldScrim

/** The energy a step belongs to; the first two steps are dawn itself (design language §9.6). */
internal fun OnboardingStep.energy(): Energy = when (this) {
    OnboardingStep.WELCOME, OnboardingStep.SIGN_IN, OnboardingStep.GOAL, OnboardingStep.FIRST_PLAN -> Energy.Stride
    OnboardingStep.ABOUT_YOU, OnboardingStep.AI_CONSENT, OnboardingStep.AI_KEY -> Energy.Dusk
    OnboardingStep.CONNECT_SOURCES, OnboardingStep.FIRST_SYNC -> Energy.Fuel
}

/**
 * Welcome and sign in are dawn; each later step has its energy's field whole, because dawn part of
 * the way to another colour turns muddy.
 */
private fun OnboardingStep.field(): FieldName =
    if (this == OnboardingStep.WELCOME || this == OnboardingStep.SIGN_IN) FieldName.Dawn else energy().field

/**
 * One full-bleed page per step: its field, a progress line of scallops, the
 * question as a statement, and the controls on an opaque panel.
 */
@Suppress("LongMethod")
@Composable
internal fun OnboardingStepLayout(
    step: OnboardingStep,
    title: String,
    question: String,
    subtitle: String? = null,
    onBack: (() -> Unit)? = null,
    errorTitle: String = "Something went wrong",
    error: String? = null,
    notice: String? = null,
    hugContent: Boolean = false,
    content: @Composable ColumnScope.() -> Unit
) {
    val energy = step.energy()
    val density = LocalDensity.current
    var toastHeightPx by remember { mutableIntStateOf(0) }
    val toast = error?.let { "$errorTitle. $it" } ?: notice
    val toastSpace = if (toast != null) with(density) { toastHeightPx.toDp() } else 0.dp
    FieldStatusBar()
    CompositionLocalProvider(LocalEnergy provides energy) {
        Box(modifier = Modifier.fillMaxSize()) {
            EnergyField(
                field = step.field(),
                modifier = Modifier.matchParentSize()
            )
            BoxWithConstraints(modifier = Modifier.fillMaxSize().imePadding()) {
                val pageHeight = maxHeight
                val header: @Composable () -> Unit = {
                    OnboardingHeader(
                        step = step,
                        question = question,
                        onBack = onBack,
                        modifier = if (hugContent) Modifier else Modifier.heightIn(min = pageHeight * HEADER_FRACTION)
                    )
                }
                val sheet: @Composable () -> Unit = {
                    Surface(
                        tonalLevel = SurfaceLevel.Base,
                        // Never a weight: in a scroll that would squeeze a long form into one screen.
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = if (hugContent) 0.dp else pageHeight * (1f - HEADER_FRACTION)),
                        shape = RoundedCornerShape(topStart = 40.dp, topEnd = 40.dp)
                    ) {
                        Column(
                            modifier = Modifier
                                .navigationBarsPadding()
                                .padding(horizontal = 20.dp)
                                .padding(top = 24.dp, bottom = 32.dp + toastSpace)
                        ) {
                            Eyebrow(text = title)
                            if (subtitle != null) {
                                Text(
                                    text = subtitle,
                                    modifier = Modifier.padding(top = 8.dp),
                                    role = TextRole.BodyLarge
                                )
                            }
                            Spacer(modifier = Modifier.height(24.dp))
                            content()
                        }
                    }
                }
                val page = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .heightIn(min = pageHeight)
                if (hugContent) {
                    HeaderTakesTheRest(header = header, sheet = sheet, modifier = page)
                } else {
                    Column(modifier = page) {
                        header()
                        sheet()
                    }
                }
            }
            if (toast != null) {
                Toast(
                    message = toast,
                    symbol = if (error != null) FuelstrideSymbols.Warning else FuelstrideSymbols.Info,
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .imePadding()
                        .padding(16.dp)
                        .onSizeChanged { toastHeightPx = it.height }
                )
            }
        }
    }
}

/**
 * The sheet is as tall as what is in it, at the bottom of the page, and the header gets the height
 * left over. When the two are taller than the page, both keep their own height and it scrolls.
 */
@Composable
private fun HeaderTakesTheRest(
    header: @Composable () -> Unit,
    sheet: @Composable () -> Unit,
    modifier: Modifier = Modifier
) {
    Layout(contents = listOf(header, sheet), modifier = modifier) { (headers, sheets), constraints ->
        val bottom = sheets.single().measure(constraints.copy(minHeight = 0))
        val rest = (constraints.minHeight - bottom.height).coerceAtLeast(0)
        val top = headers.single().measure(constraints.copy(minHeight = rest))
        layout(constraints.maxWidth, top.height + bottom.height) {
            top.place(0, 0)
            bottom.place(0, top.height)
        }
    }
}

@Composable
private fun OnboardingHeader(
    step: OnboardingStep,
    question: String,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .windowInsetsPadding(
                WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)
            )
            .padding(top = 8.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 20.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (onBack != null) {
                IconButton(
                    symbol = FuelstrideSymbols.ArrowBack,
                    contentDescription = "Back",
                    onClick = onBack,
                    role = Role.OnField
                )
                Spacer(modifier = Modifier.width(8.dp))
            }
            ScallopProgress(
                current = step.ordinal + 1,
                total = OnboardingStep.entries.size,
                modifier = Modifier.heightIn(min = 48.dp)
            )
        }
        // The scrim belongs to the text block only, so it never dulls the whole field.
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .fieldScrim()
                .padding(horizontal = 20.dp)
                .padding(top = 24.dp, bottom = 24.dp)
        ) {
            Statement(
                text = question,
                colorRole = Role.OnField,
                modifier = Modifier.semantics {
                    heading()
                    isTraversalGroup = true
                    traversalIndex = -1f
                }
            )
        }
    }
}

/** White status bar icons while a field runs under the status bar, restored on leaving. */
@Composable
private fun FieldStatusBar() {
    val view = LocalView.current
    val dark = LocalDarkTheme.current
    DisposableEffect(view, dark) {
        val window = (view.context as? Activity)?.window
        val controller = window?.let { WindowCompat.getInsetsController(it, view) }
        controller?.isAppearanceLightStatusBars = false
        onDispose { controller?.isAppearanceLightStatusBars = !dark }
    }
}

/** A short explanation of why a field helps, in secondary text. */
@Composable
internal fun SupportingNote(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        modifier = modifier.fillMaxWidth(),
        role = TextRole.BodySmall,
        colorRole = Role.OnSurfaceVariant
    )
}

/** A validation message under a field. */
@Composable
internal fun FieldError(text: String?) {
    if (text == null) return
    Text(
        text = text,
        modifier = Modifier.padding(top = 4.dp),
        role = TextRole.BodySmall,
        colorRole = Role.Error
    )
}

/** A section heading inside an onboarding step. */
@Composable
internal fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Eyebrow(
        text = text,
        modifier = modifier
            .padding(top = 24.dp, bottom = 8.dp)
            .semantics { heading() },
        colorRole = Role.OnSurface
    )
}

/** A point or a status: a scallop in the step's energy beside a title and a sentence. */
@Composable
internal fun ScallopRow(
    symbol: ImageVector,
    title: String,
    body: String? = null,
    energy: Energy = LocalEnergy.current,
    filled: Boolean = true
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ScallopBadge(
            contentDescription = "",
            symbol = symbol,
            filled = filled,
            energy = energy,
            size = 56.dp,
            modifier = Modifier.size(56.dp)
        )
        Column(modifier = Modifier.weight(1f)) {
            Text(text = title, role = TextRole.TitleMedium)
            if (body != null) {
                Text(
                    text = body,
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
    }
}

private const val HEADER_FRACTION: Float = 0.34f
