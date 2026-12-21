@file:Suppress("LongParameterList")

package nz.fuelstride.app.feature.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.Role
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** Opaque screen surface for Settings screens; the app shell applies the window insets. */
@Composable
internal fun SettingsSurface(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surface),
        content = content
    )
}

/** The back action and title shared by the Settings screens. */
@Composable
internal fun SettingsHeader(title: String, onBack: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        IconButton(
            symbol = FuelstrideSymbols.ArrowBack,
            contentDescription = "Back",
            onClick = onBack
        )
        Text(
            text = title,
            modifier = Modifier.semantics { heading() },
            role = TextRole.TitleLarge
        )
    }
}

/** A scrolling column with the standard 16dp screen gutter. */
@Composable
internal fun SettingsColumn(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        content = content
    )
}

/** A section heading inside a Settings screen. */
@Composable
internal fun SettingsSectionTitle(text: String) {
    Text(
        text = text,
        modifier = Modifier
            .padding(top = 4.dp)
            .semantics { heading() },
        role = TextRole.TitleMedium
    )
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
    onConfirm: () -> Unit
) {
    Sheet(visible = visible, onDismissRequest = onDismiss, title = title) {
        Text(text = message, role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
        if (error != null) {
            Spacer(modifier = Modifier.height(8.dp))
            Banner(
                title = "Couldn't finish that",
                message = error,
                symbol = FuelstrideSymbols.Warning,
                role = Role.ErrorContainer
            )
        }
        Spacer(modifier = Modifier.height(16.dp))
        Button(
            text = if (busy) "Working…" else confirmLabel,
            onClick = onConfirm,
            modifier = Modifier.fillMaxWidth(),
            enabled = !busy,
            role = Role.Error
        )
        Spacer(modifier = Modifier.height(8.dp))
        Button(
            text = "Cancel",
            onClick = onDismiss,
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Outlined,
            enabled = !busy
        )
    }
}

/** A simple result banner for actions taken on a Settings screen. */
@Composable
internal fun SettingsNotice(notice: String?, isError: Boolean) {
    if (notice == null) return
    Banner(
        title = notice,
        symbol = if (isError) FuelstrideSymbols.Warning else FuelstrideSymbols.CheckCircle,
        role = if (isError) Role.ErrorContainer else Role.PrimaryContainer
    )
}

/** Loading placeholders shared by the Settings screens. */
@Composable
internal fun SettingsLoadingRows(rows: Int = 3) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        repeat(rows) {
            Skeleton(modifier = Modifier.fillMaxWidth().height(72.dp))
        }
    }
}
