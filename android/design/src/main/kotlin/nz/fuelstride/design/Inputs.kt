package nz.fuelstride.design

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.DatePicker as M3DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Slider as M3Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch as M3Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text as M3Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * A themed Material 3 outlined text field. Colours follow the roles; no colour props.
 */
@Suppress("LongParameterList")
@Composable
public fun TextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    supportingText: String? = null,
    errorMessage: String? = null,
    leadingSymbol: ImageVector? = null,
    trailingSymbol: ImageVector? = null,
    trailingDescription: String? = null,
    enabled: Boolean = true,
    readOnly: Boolean = false,
    singleLine: Boolean = true,
    minLines: Int = 1
) {
    val colorScheme = MaterialTheme.colorScheme
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier.fillMaxWidth(),
        enabled = enabled,
        readOnly = readOnly,
        label = { M3Text(label) },
        placeholder = placeholder?.let { { M3Text(it) } },
        leadingIcon = leadingSymbol?.let { { Icon(it, contentDescription = null) } },
        trailingIcon = trailingSymbol?.let { symbol ->
            {
                Icon(
                    symbol = symbol,
                    contentDescription = trailingDescription,
                    tintRole = Role.OnSurfaceVariant
                )
            }
        },
        supportingText = (errorMessage ?: supportingText)?.let { message ->
            {
                M3Text(
                    text = message,
                    color = if (errorMessage != null) colorScheme.error else colorScheme.onSurfaceVariant
                )
            }
        },
        isError = errorMessage != null,
        singleLine = singleLine,
        minLines = minLines,
        shape = FuelstrideTokens.fieldShape,
        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors()
    )
}

/**
 * A themed Material 3 switch with a label and optional supporting text. The whole row toggles and
 * carries the Switch role for TalkBack.
 */
@Composable
public fun Switch(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    supportingText: String? = null,
    enabled: Boolean = true
) {
    val haptics = rememberFuelstrideHaptics()
    val colorScheme = MaterialTheme.colorScheme
    val energy = LocalEnergy.current
    val description = if (supportingText != null) "$label. $supportingText" else label
    Row(
        modifier = modifier
            .fillMaxWidth()
            .pressSquash(enabled = enabled)
            .heightIn(min = 48.dp)
            .toggleable(
                value = checked,
                enabled = enabled,
                role = SemanticsRole.Switch,
                onValueChange = {
                    haptics.selection()
                    onCheckedChange(it)
                }
            )
            .semantics { contentDescription = description }
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = label, role = TextRole.BodyLarge, colorRole = Role.OnSurface)
            if (supportingText != null) {
                Text(
                    text = supportingText,
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
        M3Switch(
            checked = checked,
            onCheckedChange = null,
            enabled = enabled,
            colors = SwitchDefaults.colors(
                checkedThumbColor = colorScheme.energyOnContainer(energy),
                checkedTrackColor = colorScheme.energyContainer(energy),
                checkedBorderColor = androidx.compose.ui.graphics.Color.Transparent,
                checkedIconColor = colorScheme.energyContainer(energy)
            )
        )
    }
}

/**
 * A themed Material 3 slider with a label and value readout.
 */
@Suppress("LongParameterList")
@Composable
public fun Slider(
    value: Float,
    onValueChange: (Float) -> Unit,
    modifier: Modifier = Modifier,
    label: String? = null,
    valueText: String? = null,
    valueRange: ClosedFloatingPointRange<Float> = 0f..1f,
    steps: Int = 0,
    enabled: Boolean = true
) {
    val haptics = rememberFuelstrideHaptics()
    val colorScheme = MaterialTheme.colorScheme
    val energy = LocalEnergy.current
    Column(modifier = modifier.fillMaxWidth()) {
        if (label != null || valueText != null) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (label != null) {
                    Text(
                        text = label,
                        modifier = Modifier.weight(1f),
                        role = TextRole.LabelLarge,
                        colorRole = Role.OnSurface
                    )
                }
                if (valueText != null) {
                    Text(
                        text = valueText,
                        role = TextRole.LabelLarge,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                }
            }
        }
        M3Slider(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .semantics {
                    if (label != null) contentDescription = label
                    if (valueText != null) stateDescription = valueText
                },
            enabled = enabled,
            valueRange = valueRange,
            steps = steps,
            colors = SliderDefaults.colors(
                thumbColor = colorScheme.energyContainer(energy),
                activeTrackColor = colorScheme.energyContainer(energy),
                activeTickColor = colorScheme.energyOnContainer(energy),
                inactiveTrackColor = colorScheme.surfaceContainerHighest,
                inactiveTickColor = colorScheme.outlineVariant
            ),
            onValueChangeFinished = { haptics.selection() }
        )
    }
}

/**
 * A themed Material 3 single-choice segmented button row.
 */
@Composable
public fun SegmentedControl(
    options: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
    label: String? = null
) {
    val haptics = rememberFuelstrideHaptics()
    val colorScheme = MaterialTheme.colorScheme
    val energy = LocalEnergy.current
    Column(modifier = modifier.fillMaxWidth()) {
        if (label != null) {
            Text(
                text = label,
                modifier = Modifier.padding(bottom = 4.dp),
                role = TextRole.LabelLarge,
                colorRole = Role.OnSurface
            )
        }
        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
            options.forEachIndexed { index, option ->
                SegmentedButton(
                    selected = index == selectedIndex,
                    modifier = Modifier.heightIn(min = 48.dp).pressSquash(),
                    onClick = {
                        haptics.selection()
                        onSelect(index)
                    },
                    shape = SegmentedButtonDefaults.itemShape(
                        index = index,
                        count = options.size,
                        baseShape = FuelstrideTokens.fullShape
                    ),
                    colors = SegmentedButtonDefaults.colors(
                        activeContainerColor = colorScheme.energyContainer(energy),
                        activeContentColor = colorScheme.energyOnContainer(energy)
                    ),
                    label = { M3Text(option) }
                )
            }
        }
    }
}

/**
 * A themed Material 3 date field that opens the platform date picker dialog. Dates display as
 * dd/MM/yyyy in en-NZ, matching the rest of the app.
 */
@Suppress("LongMethod")
@OptIn(ExperimentalMaterial3Api::class)
@Composable
public fun DatePicker(
    selectedDateMillis: Long?,
    onDateSelected: (Long?) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    val haptics = rememberFuelstrideHaptics()
    val colorScheme = MaterialTheme.colorScheme
    val formatted = formatNzDate(selectedDateMillis)
    var showDialog by rememberSaveable { mutableStateOf(false) }
    OutlinedButton(
        onClick = { showDialog = true },
        modifier = modifier
            .fillMaxWidth()
            .pressSquash(enabled = enabled)
            .heightIn(min = 56.dp)
            .semantics { contentDescription = "$label, $formatted" },
        enabled = enabled,
        shape = FuelstrideTokens.fieldShape,
        border = BorderStroke(1.dp, colorScheme.colorFor(Role.Outline)),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            M3Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = colorScheme.colorFor(Role.OnSurfaceVariant)
            )
            M3Text(
                text = formatted,
                style = MaterialTheme.typography.bodyLarge,
                color = colorScheme.colorFor(Role.OnSurface)
            )
        }
        Icon(
            symbol = FuelstrideSymbols.CalendarMonth,
            contentDescription = null,
            tintRole = Role.OnSurfaceVariant
        )
    }
    if (showDialog) {
        val state = rememberDatePickerState(initialSelectedDateMillis = selectedDateMillis)
        DatePickerDialog(
            onDismissRequest = { showDialog = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        haptics.selection()
                        onDateSelected(state.selectedDateMillis)
                        showDialog = false
                    }
                ) {
                    M3Text("OK")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDialog = false }) {
                    M3Text("Cancel")
                }
            },
            shape = FuelstrideTokens.cardShape
        ) {
            M3DatePicker(state = state)
        }
    }
}

private fun formatNzDate(millis: Long?): String {
    if (millis == null) return "dd/MM/yyyy"
    val formatter = SimpleDateFormat("dd/MM/yyyy", Locale.forLanguageTag("en-NZ"))
    formatter.timeZone = TimeZone.getTimeZone("UTC")
    return formatter.format(Date(millis))
}

/**
 * A themed Material 3 exposed dropdown menu.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
public fun Picker(
    options: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    val haptics = rememberFuelstrideHaptics()
    var expanded by rememberSaveable { mutableStateOf(false) }
    val selectedText = options.getOrElse(selectedIndex) { "" }
    ExposedDropdownMenuBox(
        expanded = expanded,
        onExpandedChange = { if (enabled) expanded = it },
        modifier = modifier.fillMaxWidth()
    ) {
        OutlinedTextField(
            value = selectedText,
            onValueChange = {},
            modifier = Modifier
                .menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable, enabled)
                .fillMaxWidth()
                .pressSquash(enabled = enabled)
                .semantics { contentDescription = "$label, $selectedText" },
            enabled = enabled,
            readOnly = true,
            label = { M3Text(label) },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            shape = FuelstrideTokens.fieldShape,
            colors = ExposedDropdownMenuDefaults.outlinedTextFieldColors()
        )
        ExposedDropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false }
        ) {
            options.forEachIndexed { index, option ->
                DropdownMenuItem(
                    text = { M3Text(option) },
                    onClick = {
                        haptics.selection()
                        onSelect(index)
                        expanded = false
                    },
                    contentPadding = ExposedDropdownMenuDefaults.ItemContentPadding
                )
            }
        }
    }
}

/**
 * A numeric stepper with minus and plus buttons, at least 48dp touch targets.
 */
@Composable
public fun Stepper(
    value: Int,
    onValueChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
    label: String = "Quantity",
    valueRange: IntRange = 0..99,
    step: Int = 1,
    valueSuffix: String = ""
) {
    val haptics = rememberFuelstrideHaptics()
    val canDecrease = value - step >= valueRange.first
    val canIncrease = value + step <= valueRange.last
    Row(
        modifier = modifier
            .heightIn(min = 48.dp)
            .semantics { contentDescription = label },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        IconButton(
            symbol = FuelstrideSymbols.Remove,
            contentDescription = "Decrease $label",
            onClick = {
                if (canDecrease) {
                    haptics.selection()
                    onValueChange(value - step)
                }
            },
            enabled = canDecrease,
            variant = IconButtonVariant.Outlined
        )
        Text(
            text = "$value$valueSuffix",
            modifier = Modifier
                .heightIn(min = 48.dp)
                .wrapContentHeight()
                .padding(horizontal = 8.dp)
                .semantics { contentDescription = "$label, $value$valueSuffix" },
            role = TextRole.TitleMedium,
            colorRole = Role.OnSurface,
            tabularNumbers = true
        )
        IconButton(
            symbol = FuelstrideSymbols.Add,
            contentDescription = "Increase $label",
            onClick = {
                if (canIncrease) {
                    haptics.selection()
                    onValueChange(value + step)
                }
            },
            enabled = canIncrease,
            variant = IconButtonVariant.Outlined
        )
    }
}
