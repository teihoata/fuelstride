package nz.fuelstride.design

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Button as M3Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.IconButton as M3IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedIconButton
import androidx.compose.material3.Text as M3Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/** The four Material 3 button styles from docs/DESIGN_LANGUAGE.md §8. */
public enum class ButtonStyle {
    Filled,
    Tonal,
    Outlined,
    Text
}

private fun defaultButtonRole(style: ButtonStyle): Role = when (style) {
    ButtonStyle.Filled, ButtonStyle.Tonal -> Role.PrimaryContainer
    ButtonStyle.Outlined, ButtonStyle.Text -> Role.Primary
}

/**
 * A themed Material 3 button. Fully rounded, at least 48dp tall, with a role name for colour.
 */
@Suppress("LongMethod", "CyclomaticComplexMethod")
@Composable
public fun Button(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    style: ButtonStyle = ButtonStyle.Filled,
    symbol: ImageVector? = null,
    enabled: Boolean = true,
    role: Role = defaultButtonRole(style)
) {
    val colorScheme = MaterialTheme.colorScheme
    val containerColor = when (style) {
        ButtonStyle.Filled -> colorScheme.colorFor(role)
        ButtonStyle.Tonal -> colorScheme.surfaceContainerHighest
        ButtonStyle.Outlined, ButtonStyle.Text -> androidx.compose.ui.graphics.Color.Transparent
    }
    val contentColor = when (style) {
        ButtonStyle.Filled -> colorScheme.colorFor(role.onRole())
        ButtonStyle.Tonal -> colorScheme.onSurface
        ButtonStyle.Outlined, ButtonStyle.Text -> colorScheme.colorFor(role)
    }
    val colors = ButtonDefaults.buttonColors(
        containerColor = containerColor,
        contentColor = contentColor,
        disabledContainerColor = colorScheme.surfaceContainerHighest,
        disabledContentColor = colorScheme.onSurfaceVariant
    )
    val contentPadding = PaddingValues(horizontal = 24.dp, vertical = 12.dp)
    val iconRole = when (style) {
        ButtonStyle.Filled -> role.onRole()
        ButtonStyle.Tonal -> Role.OnSurface
        ButtonStyle.Outlined, ButtonStyle.Text -> role
    }
    val shapedModifier = modifier
        .pressSquash(enabled = enabled)
        .heightIn(min = 48.dp)
        .semantics { contentDescription = text }
    val label: @Composable RowScope.() -> Unit = {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (symbol != null) {
                Icon(symbol = symbol, contentDescription = null, size = 18.dp, tintRole = iconRole)
            }
            M3Text(text = text, style = MaterialTheme.typography.labelLarge)
        }
    }
    when (style) {
        ButtonStyle.Filled -> M3Button(
            onClick = onClick,
            modifier = shapedModifier,
            enabled = enabled,
            shape = FuelstrideTokens.fullShape,
            colors = colors,
            contentPadding = contentPadding,
            content = label
        )

        ButtonStyle.Tonal -> FilledTonalButton(
            onClick = onClick,
            modifier = shapedModifier,
            enabled = enabled,
            shape = FuelstrideTokens.fullShape,
            colors = colors,
            contentPadding = contentPadding,
            content = label
        )

        ButtonStyle.Outlined -> OutlinedButton(
            onClick = onClick,
            modifier = shapedModifier,
            enabled = enabled,
            shape = FuelstrideTokens.fullShape,
            colors = colors,
            contentPadding = contentPadding,
            content = label
        )

        ButtonStyle.Text -> TextButton(
            onClick = onClick,
            modifier = shapedModifier,
            enabled = enabled,
            shape = FuelstrideTokens.fullShape,
            colors = colors,
            contentPadding = contentPadding,
            content = label
        )
    }
}

/** The visual styles for [IconButton]. */
public enum class IconButtonVariant {
    Standard,
    Filled,
    Tonal,
    Outlined
}

private fun defaultIconButtonRole(variant: IconButtonVariant): Role = when (variant) {
    IconButtonVariant.Standard -> Role.OnSurfaceVariant
    IconButtonVariant.Filled, IconButtonVariant.Tonal -> Role.PrimaryContainer
    IconButtonVariant.Outlined -> Role.OnSurfaceVariant
}

/**
 * A themed 48dp Material 3 icon button. [contentDescription] is required for TalkBack.
 */
@Suppress("LongMethod")
@Composable
public fun IconButton(
    symbol: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    variant: IconButtonVariant = IconButtonVariant.Standard,
    role: Role = defaultIconButtonRole(variant)
) {
    val colorScheme = MaterialTheme.colorScheme
    val containerColor = when (variant) {
        IconButtonVariant.Filled -> colorScheme.colorFor(role)
        IconButtonVariant.Tonal -> colorScheme.surfaceContainerHighest
        else -> androidx.compose.ui.graphics.Color.Transparent
    }
    val contentColor = when (variant) {
        IconButtonVariant.Filled -> colorScheme.colorFor(role.onRole())
        IconButtonVariant.Tonal -> colorScheme.onSurface
        else -> colorScheme.colorFor(role)
    }
    val iconRole = when (variant) {
        IconButtonVariant.Filled -> role.onRole()
        IconButtonVariant.Tonal -> Role.OnSurface
        IconButtonVariant.Standard, IconButtonVariant.Outlined -> role
    }
    val iconModifier = modifier
        .size(48.dp)
        .pressSquash(enabled = enabled)
    val icon: @Composable () -> Unit = {
        Icon(symbol = symbol, contentDescription = contentDescription, size = 24.dp, tintRole = iconRole)
    }
    when (variant) {
        IconButtonVariant.Standard -> M3IconButton(
            onClick = onClick,
            modifier = iconModifier,
            enabled = enabled,
            content = icon
        )

        IconButtonVariant.Filled -> FilledIconButton(
            onClick = onClick,
            modifier = iconModifier,
            enabled = enabled,
            shape = FuelstrideTokens.fullShape,
            colors = androidx.compose.material3.IconButtonDefaults.filledIconButtonColors(
                containerColor = containerColor,
                contentColor = contentColor
            ),
            content = icon
        )

        IconButtonVariant.Tonal -> androidx.compose.material3.FilledTonalIconButton(
            onClick = onClick,
            modifier = iconModifier,
            enabled = enabled,
            shape = FuelstrideTokens.fullShape,
            colors = androidx.compose.material3.IconButtonDefaults.filledTonalIconButtonColors(
                containerColor = containerColor,
                contentColor = contentColor
            ),
            content = icon
        )

        IconButtonVariant.Outlined -> OutlinedIconButton(
            onClick = onClick,
            modifier = iconModifier,
            enabled = enabled,
            shape = FuelstrideTokens.fullShape,
            content = icon
        )
    }
}

/**
 * A fully rounded Material 3 floating action button, with an optional label for the extended form.
 */
@Composable
public fun Fab(
    symbol: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    extendedText: String? = null,
    role: Role = Role.PrimaryContainer
) {
    val colorScheme = MaterialTheme.colorScheme
    val containerColor = colorScheme.colorFor(role)
    val contentColor = colorScheme.colorFor(role.onRole())
    val squashed = modifier.pressSquash()
    if (extendedText != null) {
        ExtendedFloatingActionButton(
            onClick = onClick,
            modifier = squashed.heightIn(min = 56.dp),
            shape = FuelstrideTokens.fullShape,
            containerColor = containerColor,
            contentColor = contentColor,
            icon = { Icon(symbol, contentDescription = null, tintRole = role.onRole()) },
            text = { M3Text(extendedText, style = MaterialTheme.typography.labelLarge) }
        )
    } else {
        FloatingActionButton(
            onClick = onClick,
            modifier = squashed.size(56.dp),
            shape = FuelstrideTokens.fullShape,
            containerColor = containerColor,
            contentColor = contentColor,
            elevation = androidx.compose.material3.FloatingActionButtonDefaults.elevation(
                defaultElevation = 0.dp,
                pressedElevation = 0.dp,
                focusedElevation = 0.dp,
                hoveredElevation = 0.dp
            )
        ) {
            Icon(symbol, contentDescription = contentDescription, tintRole = role.onRole())
        }
    }
}

/** One action inside a glass [ActionCluster]. */
public data class ClusterAction(
    public val symbol: ImageVector,
    public val contentDescription: String,
    public val onClick: () -> Unit,
    public val isPrimary: Boolean = false,
    /** Words shown in place of the icon. */
    public val label: String? = null
)

/**
 * A glass floating action cluster. All actions sit in one [GlassSurface] so they blend together.
 * Labelled actions wrap onto more lines when they do not fit.
 */
@Composable
public fun ActionCluster(
    actions: List<ClusterAction>,
    modifier: Modifier = Modifier,
    glassState: GlassState? = LocalGlassState.current,
    description: String = "Quick actions"
) {
    GlassSurface(
        modifier = modifier.semantics { contentDescription = description },
        shape = FuelstrideTokens.cardShape,
        glassState = glassState
    ) {
        FlowRow(
            modifier = Modifier.padding(6.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            actions.forEach { action -> ClusterItem(action) }
        }
    }
}

@Composable
private fun ClusterItem(action: ClusterAction) {
    if (action.label == null) {
        IconButton(
            symbol = action.symbol,
            contentDescription = action.contentDescription,
            onClick = action.onClick,
            variant = if (action.isPrimary) IconButtonVariant.Filled else IconButtonVariant.Standard
        )
        return
    }
    val colorScheme = MaterialTheme.colorScheme
    val energy = LocalEnergy.current
    Box(
        modifier = Modifier
            .pressSquash()
            .heightIn(min = 48.dp)
            .clip(FuelstrideTokens.fullShape)
            .background(if (action.isPrimary) colorScheme.energyContainer(energy) else Color.Transparent)
            .clickable(role = SemanticsRole.Button, onClick = action.onClick)
            .semantics { contentDescription = action.contentDescription }
            .padding(horizontal = 18.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center
    ) {
        M3Text(
            text = action.label,
            style = MaterialTheme.typography.labelLarge,
            color = if (action.isPrimary) colorScheme.energyOnContainer(energy) else colorScheme.onSurface
        )
    }
}

/**
 * A themed Material 3 chip. Pass [selected] for a filter chip, or leave it null for an assist chip.
 */
@Composable
public fun Chip(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    selected: Boolean? = null,
    symbol: ImageVector? = null,
    enabled: Boolean = true
) {
    val haptics = rememberFuelstrideHaptics()
    val energy = LocalEnergy.current
    val colorScheme = MaterialTheme.colorScheme
    val handleClick = {
        if (selected != null) haptics.selection()
        onClick()
    }
    val leadingIcon: (@Composable () -> Unit)? = symbol?.let {
        {
            Icon(
                symbol = it,
                contentDescription = null,
                size = 18.dp,
                tintRole = if (selected == true) energy.onContainerRole() else Role.OnSurfaceVariant
            )
        }
    }
    val chipModifier = modifier.pressSquash(enabled = enabled)
    if (selected != null) {
        FilterChip(
            selected = selected,
            onClick = handleClick,
            modifier = chipModifier.heightIn(min = 48.dp),
            enabled = enabled,
            label = {
                // A long label wraps at large text; the padding keeps it off the chip's edge.
                M3Text(
                    text = label,
                    modifier = Modifier.padding(vertical = 8.dp),
                    style = MaterialTheme.typography.labelLarge
                )
            },
            leadingIcon = leadingIcon,
            shape = FuelstrideTokens.fullShape,
            colors = FilterChipDefaults.filterChipColors(
                selectedContainerColor = colorScheme.energyContainer(energy),
                selectedLabelColor = colorScheme.energyOnContainer(energy),
                selectedLeadingIconColor = colorScheme.energyOnContainer(energy)
            )
        )
    } else {
        AssistChip(
            onClick = handleClick,
            modifier = chipModifier.heightIn(min = 48.dp),
            enabled = enabled,
            label = {
                // A long label wraps at large text; the padding keeps it off the chip's edge.
                M3Text(
                    text = label,
                    modifier = Modifier.padding(vertical = 8.dp),
                    style = MaterialTheme.typography.labelLarge
                )
            },
            leadingIcon = leadingIcon,
            shape = FuelstrideTokens.fullShape,
            colors = AssistChipDefaults.assistChipColors()
        )
    }
}

/** A row of actions inside a [RowScope], for callers composing their own clusters. */
@Composable
public fun ActionRow(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        content = content
    )
}
