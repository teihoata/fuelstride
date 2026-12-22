package nz.fuelstride.app.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.time.format.TextStyle
import java.util.Locale
import nz.fuelstride.app.feature.train.formatDateLabel
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.design.ArcGauge
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyField
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.GlassTopBarDefaults
import nz.fuelstride.design.Role
import nz.fuelstride.design.ScallopBadge
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.fieldScrim

/** The hero fills about this much of the first screen. */
private const val HERO_SHARE: Float = 0.55f

/** A tall window does not stretch the hero past this. */
private val HERO_MAX_HEIGHT = 520.dp
private val GAUGE_SIZE = 240.dp
private val GUTTER = 20.dp

/** Training days are Stride, hard and long days Fuel, rest days Dusk. */
internal fun dayEnergy(dayType: DayType?): Energy = when (dayType) {
    DayType.HARD, DayType.LONG -> Energy.Fuel
    DayType.REST -> Energy.Dusk
    DayType.EASY, null -> Energy.Stride
}

/** What TalkBack reads for the whole hero, the first thing on the screen. */
internal fun heroSummary(content: TodayContent): String {
    val readiness = when (val value = content.readiness) {
        is ReadinessUi.Ready -> "Readiness ${value.score} out of 100."
        is ReadinessUi.NotEnough -> "Readiness: ${notEnoughText(value)}"
    }
    val done = if (content.workout.planned?.status == PlannedWorkoutStatus.DONE) " Workout done." else ""
    return "$readiness ${content.statement}$done ${dateLine(content)}."
}

private fun dateLine(content: TodayContent): String {
    val day = content.date.dayOfWeek.getDisplayName(TextStyle.FULL, Locale.forLanguageTag("en-NZ"))
    return "$day ${formatDateLabel(content.date)}"
}

private fun notEnoughText(readiness: ReadinessUi.NotEnough): String = if (readiness.missing.isNotEmpty()) {
    "Not enough data yet. Still needed: ${readiness.missing.joinToString(", ")}."
} else {
    "Not enough data yet. It needs at least 7 days of sleep, heart rate and training data."
}

/** Counts the times today's workout turns done while the screen is shown. */
@Composable
private fun donePulse(done: Boolean): Int {
    var wasDone by remember { mutableStateOf(done) }
    var pulse by remember { mutableIntStateOf(0) }
    LaunchedEffect(done) {
        if (done && !wasDone) pulse++
        wasDone = done
    }
    return pulse
}

/** The top of the hero: the status bar plus the height of the transparent top bar. */
@Composable
internal fun HeroFrame(
    energy: Energy,
    screenHeight: Dp,
    modifier: Modifier = Modifier,
    pulse: Int = 0,
    content: @Composable () -> Unit
) {
    Box(modifier = modifier.fillMaxWidth()) {
        EnergyField(energy = energy, modifier = Modifier.matchParentSize(), pulse = pulse)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = (screenHeight * HERO_SHARE).coerceAtMost(HERO_MAX_HEIGHT))
                .padding(top = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()),
            verticalArrangement = Arrangement.SpaceBetween
        ) { content() }
    }
}

/** The full-bleed hero: date, readiness arc and the day's statement. */
@Composable
internal fun TodayHero(content: TodayContent, screenHeight: Dp) {
    val done = content.workout.planned?.status == PlannedWorkoutStatus.DONE
    val summary = heroSummary(content)
    HeroFrame(
        energy = dayEnergy(content.dayType),
        screenHeight = screenHeight,
        pulse = donePulse(done),
        modifier = Modifier
            .testTag(TODAY_HERO_TAG)
            .clearAndSetSemantics {
                contentDescription = summary
                heading()
            }
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .height(GlassTopBarDefaults.collapsedHeight())
                    .padding(start = GUTTER, end = 80.dp),
                contentAlignment = Alignment.CenterStart
            ) {
                Text(text = dateLine(content), role = TextRole.Eyebrow, colorRole = Role.OnField)
            }
            ReadinessGauge(content.readiness, done, Modifier.align(Alignment.CenterHorizontally))
        }
        HeroStatement(content)
    }
}

@Composable
private fun ReadinessGauge(readiness: ReadinessUi, done: Boolean, modifier: Modifier = Modifier) {
    Box(modifier = modifier.padding(top = 8.dp), contentAlignment = Alignment.BottomCenter) {
        ArcGauge(
            value = (readiness as? ReadinessUi.Ready)?.score,
            label = "Readiness",
            caption = "Readiness",
            startFromZero = true,
            size = GAUGE_SIZE
        )
        if (done) DoneBadge()
    }
}

/** The scallop that fills when the workout is done. */
@Composable
private fun DoneBadge() {
    var filled by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { filled = true }
    ScallopBadge(
        contentDescription = "Workout done",
        symbol = FuelstrideSymbols.CheckCircle,
        filled = filled,
        energy = Energy.Stride,
        size = 56.dp
    )
}

@Composable
private fun HeroStatement(content: TodayContent) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .fieldScrim()
            .padding(start = GUTTER, end = GUTTER, top = 16.dp, bottom = HERO_OVERLAP + 20.dp)
    ) {
        Statement(text = content.statement, colorRole = Role.OnField, textAlign = TextAlign.Start)
        val readiness = content.readiness
        if (readiness is ReadinessUi.NotEnough) {
            Text(
                text = notEnoughText(readiness),
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.OnField
            )
        }
    }
}

/** Test tag for the Today hero. */
internal const val TODAY_HERO_TAG: String = "today-hero"
