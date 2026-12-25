package nz.fuelstride.app.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.ArcGauge
import nz.fuelstride.design.Energy
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.ScallopBadge
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

private val GAUGE_SIZE = 240.dp
private val GAUGE_MIN_SIZE = 180.dp
private val GAUGE_ROW_MAX_WIDTH = 480.dp

/** The room the side stats take beside the gauge. */
private val STATS_WIDTH = 112.dp

/** Above this text size the side stats are left out; the tiles below still show the drivers. */
private const val STATS_MAX_FONT_SCALE: Float = 1.3f

/** The gauge at the leading edge with its side stats, which give way to large text. */
@Composable
internal fun GaugeRow(content: TodayContent, done: Boolean) {
    val largeText = LocalDensity.current.fontScale > STATS_MAX_FONT_SCALE
    val stats = content.heroStats.takeUnless { largeText }.orEmpty()
    BoxWithConstraints(
        modifier = Modifier
            .widthIn(max = GAUGE_ROW_MAX_WIDTH)
            .fillMaxWidth()
            .padding(horizontal = HERO_GUTTER)
    ) {
        val room = if (stats.isEmpty()) maxWidth else maxWidth - STATS_WIDTH
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            ReadinessGauge(content.readiness, done, room.coerceIn(GAUGE_MIN_SIZE, GAUGE_SIZE))
            if (stats.isNotEmpty()) SideStats(stats)
        }
    }
}

/** Readiness with sleep and HRV in one row: the hero's smaller form above the refuel card. */
@Composable
internal fun HeroStatsRow(content: TodayContent) {
    if (LocalDensity.current.fontScale > STATS_MAX_FONT_SCALE) return
    val score = (content.readiness as? ReadinessUi.Ready)?.score
    val readiness = score?.let { HeroStat("Readiness", it.toString(), "") }
    Row(
        modifier = Modifier.padding(horizontal = HERO_GUTTER, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(24.dp)
    ) {
        (listOfNotNull(readiness) + content.heroStats).forEach { HeroStatText(it, Alignment.Start) }
    }
}

@Composable
private fun HeroStatText(stat: HeroStat, alignment: Alignment.Horizontal) {
    Column(horizontalAlignment = alignment) {
        Text(text = stat.label, role = TextRole.Eyebrow, colorRole = Role.OnField)
        Text(text = stat.value, role = TextRole.HeadlineMedium, colorRole = Role.OnField)
    }
}

@Composable
private fun SideStats(stats: List<HeroStat>) {
    Column(
        modifier = Modifier.padding(top = 32.dp),
        horizontalAlignment = Alignment.End,
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        stats.forEach { HeroStatText(it, Alignment.End) }
    }
}

@Composable
private fun ReadinessGauge(readiness: ReadinessUi, done: Boolean, size: Dp) {
    Box(modifier = Modifier.padding(top = 8.dp), contentAlignment = Alignment.BottomCenter) {
        ArcGauge(
            value = (readiness as? ReadinessUi.Ready)?.score,
            label = "Readiness",
            caption = "Readiness",
            startFromZero = true,
            size = size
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
