@file:Suppress("LongParameterList")

package nz.fuelstride.app.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Eyebrow
import nz.fuelstride.design.FuelstrideShapes
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.FuelstrideTokens
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Toast
import nz.fuelstride.design.rememberFuelstrideHaptics

/**
 * One toast carries every message that applies, so an action's result never hides that the screen
 * is showing saved data, or the other way round.
 */
internal fun joinNotices(vararg notices: String?): String? = notices.filterNotNull().joinToString(" ").ifEmpty { null }

/** The space a toast takes at the foot of a Settings screen, so content can scroll clear of it. */
private val LocalToastSpace = compositionLocalOf { 0.dp }

/**
 * The shared screen base for Settings screens. A [notice] (offline, stale or the result of an
 * action) is a glass toast over the content, so nothing is pushed down.
 */
@Composable
internal fun SettingsSurface(
    modifier: Modifier = Modifier,
    notice: String? = null,
    noticeIsError: Boolean = false,
    content: @Composable BoxScope.() -> Unit
) {
    var toastHeightPx by remember { mutableIntStateOf(0) }
    val toastSpace = if (notice != null) with(LocalDensity.current) { toastHeightPx.toDp() } else 0.dp
    Screen(
        modifier = modifier,
        chrome = {
            if (notice != null) {
                Toast(
                    message = notice,
                    symbol = if (noticeIsError) FuelstrideSymbols.Warning else FuelstrideSymbols.Info,
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .padding(16.dp)
                        .onSizeChanged { toastHeightPx = it.height }
                )
            }
        }
    ) {
        CompositionLocalProvider(LocalToastSpace provides toastSpace) { content() }
    }
}

/** The back action and the large title shared by the Settings screens. */
@Composable
internal fun SettingsHeader(title: String, onBack: () -> Unit) {
    Column(modifier = Modifier.fillMaxWidth()) {
        IconButton(
            symbol = FuelstrideSymbols.ArrowBack,
            contentDescription = "Back",
            onClick = onBack
        )
        Text(
            text = title,
            modifier = Modifier
                .padding(horizontal = 4.dp)
                .semantics {
                    heading()
                    isTraversalGroup = true
                    traversalIndex = -1f
                },
            role = TextRole.DisplaySmall
        )
    }
}

/** A scrolling column with the standard 20dp screen gutter. */
@Composable
internal fun SettingsColumn(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp)
            .padding(top = 8.dp, bottom = 32.dp + LocalToastSpace.current),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        content = content
    )
}

/** A section heading inside a Settings screen. */
@Composable
internal fun SettingsSectionTitle(text: String) {
    Eyebrow(
        text = text,
        modifier = Modifier
            .padding(start = 4.dp, top = 12.dp)
            .semantics { heading() }
    )
}

/** A card whose lines and buttons have room between them. */
@Composable
internal fun SettingsCard(tonalLevel: SurfaceLevel = SurfaceLevel.Low, content: @Composable ColumnScope.() -> Unit) {
    Card(tonalLevel = tonalLevel) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
}

/** A short supporting note under a title or control. */
@Composable
internal fun SettingsNote(text: String) {
    Text(
        text = text,
        role = TextRole.BodySmall,
        colorRole = Role.OnSurfaceVariant
    )
}

/** A plain confirmation sheet for destructive actions. */
@Composable
internal fun SettingsConfirmSheet(
    visible: Boolean,
    title: String,
    message: String,
    confirmLabel: String,
    busy: Boolean = false,
    error: String? = null,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit,
    dismissLabel: String = "Cancel"
) {
    val haptics = rememberFuelstrideHaptics()
    Sheet(visible = visible, onDismissRequest = onDismiss, title = title) {
        Text(text = message, role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
        if (error != null) {
            Text(
                text = "Couldn't finish that. $error",
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.Error
            )
        }
        Spacer(modifier = Modifier.height(16.dp))
        Button(
            text = if (busy) "Working…" else confirmLabel,
            onClick = {
                haptics.warning()
                onConfirm()
            },
            modifier = Modifier.fillMaxWidth(),
            enabled = !busy,
            role = Role.Error
        )
        Spacer(modifier = Modifier.height(8.dp))
        Button(
            text = dismissLabel,
            onClick = onDismiss,
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Outlined,
            enabled = !busy
        )
    }
}

/** Loading placeholders in the shape of a heading card and grouped rows. */
@Composable
internal fun SettingsLoadingRows(rows: Int = 3) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Skeleton(modifier = Modifier.fillMaxWidth().height(112.dp), shape = FuelstrideShapes.heroCard)
        repeat(rows) {
            Skeleton(modifier = Modifier.fillMaxWidth().height(72.dp), shape = FuelstrideTokens.cardShape)
        }
    }
}
