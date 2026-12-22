@file:Suppress("MagicNumber", "TooManyFunctions")

package nz.fuelstride.design

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

/**
 * A section label in the `eyebrow` style. It is drawn in capitals but read in sentence case, so
 * TalkBack never spells the letters out.
 */
@Composable
public fun Eyebrow(
    text: String,
    modifier: Modifier = Modifier,
    colorRole: Role = Role.OnSurfaceVariant,
    textAlign: TextAlign? = null
) {
    Text(
        text = text,
        modifier = modifier.clearAndSetSemantics { this.text = AnnotatedString(text) },
        role = TextRole.Eyebrow,
        colorRole = colorRole,
        textAlign = textAlign
    )
}

/**
 * A quiet one-line note of something happening, such as the coach reading data: a small glyph and
 * an eyebrow, read as one item with [description].
 */
@Composable
public fun ActivityLine(
    label: String,
    symbol: ImageVector,
    modifier: Modifier = Modifier,
    description: String = label,
    colorRole: Role = Role.OnSurfaceVariant
) {
    Row(
        modifier = modifier.clearAndSetSemantics { contentDescription = description },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(symbol = symbol, contentDescription = null, size = 16.dp, tintRole = colorRole)
        Text(text = label, role = TextRole.Eyebrow, colorRole = colorRole)
    }
}

/**
 * The chat input bar on glass (docs/DESIGN_LANGUAGE.md §9.5): an optional [header] (a disclaimer or
 * an error), then a borderless field and one filled send button in the screen's energy.
 */
@Suppress("LongParameterList", "LongMethod")
@Composable
public fun ComposerBar(
    value: String,
    onValueChange: (String) -> Unit,
    onSend: () -> Unit,
    canSend: Boolean,
    label: String,
    sendDescription: String,
    modifier: Modifier = Modifier,
    energy: Energy = LocalEnergy.current,
    header: (@Composable ColumnScope.() -> Unit)? = null
) {
    val colorScheme = MaterialTheme.colorScheme
    val style = MaterialTheme.typography.bodyLarge
    GlassSurface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(GeneratedTokens.Shape.xl.dp)
    ) {
        Column(modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp)) {
            if (header != null) {
                Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp)) {
                    header()
                }
            }
            Row(
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .semantics { contentDescription = label },
                    textStyle = style.copy(color = colorScheme.onSurface),
                    cursorBrush = SolidColor(colorScheme.energyAccent(energy)),
                    maxLines = 5,
                    decorationBox = { field ->
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(colorScheme.surfaceContainerLowest, FuelstrideTokens.fieldShape)
                                .border(BorderStroke(1.dp, colorScheme.outline), FuelstrideTokens.fieldShape)
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                            contentAlignment = Alignment.CenterStart
                        ) {
                            if (value.isEmpty()) {
                                Text(
                                    text = label,
                                    modifier = Modifier.clearAndSetSemantics {},
                                    role = TextRole.BodyLarge,
                                    colorRole = Role.OnSurfaceVariant
                                )
                            }
                            field()
                        }
                    }
                )
                IconButton(
                    symbol = FuelstrideSymbols.ArrowForward,
                    contentDescription = sendDescription,
                    onClick = onSend,
                    enabled = canSend,
                    variant = IconButtonVariant.Filled,
                    role = energy.containerRole()
                )
            }
        }
    }
}

/**
 * A progress line of scallops (docs/DESIGN_LANGUAGE.md §9.6): steps done and the current one are
 * filled, the current one larger. [colorRole] must contrast with what is behind it.
 */
@Composable
public fun ScallopProgress(current: Int, total: Int, modifier: Modifier = Modifier, colorRole: Role = Role.OnField) {
    val colour = MaterialTheme.colorScheme.colorFor(colorRole)
    Row(
        modifier = modifier.clearAndSetSemantics { contentDescription = "Step $current of $total" },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        repeat(total) { index ->
            val step = index + 1
            val size = if (step == current) 22.dp else 14.dp
            Box(
                modifier = Modifier
                    .size(size)
                    .then(
                        if (step <= current) {
                            Modifier.background(colour, FuelstrideShapes.scallop)
                        } else {
                            Modifier.border(1.5.dp, colour, FuelstrideShapes.scallop)
                        }
                    )
            )
        }
    }
}

/**
 * A live swatch of one seed as a scallop (docs/DESIGN_LANGUAGE.md §9.6). It shows the seed's own
 * filled colour in the current light or dark scheme, whichever seed is applied.
 */
@Composable
public fun SeedSwatch(
    seed: GeneratedTokens.Seed,
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val schemes = if (LocalDarkTheme.current) GeneratedTokens.darkSchemes else GeneratedTokens.lightSchemes
    val scheme = schemes.getValue(seed)
    val haptics = rememberFuelstrideHaptics()
    val colorScheme = MaterialTheme.colorScheme
    Column(
        modifier = modifier
            .pressSquash()
            .heightIn(min = 48.dp)
            .selectable(
                selected = selected,
                role = SemanticsRole.RadioButton,
                onClick = {
                    haptics.selection()
                    onClick()
                }
            )
            .padding(4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Box(
            modifier = Modifier
                .size(64.dp)
                .then(
                    if (selected) {
                        Modifier.border(3.dp, colorScheme.onSurface, FuelstrideShapes.scallop)
                    } else {
                        Modifier
                    }
                )
                .padding(6.dp)
                .background(colorFromArgb(scheme.primaryContainer), FuelstrideShapes.scallop),
            contentAlignment = Alignment.Center
        ) {
            if (selected) {
                androidx.compose.material3.Icon(
                    imageVector = FuelstrideSymbols.CheckCircle,
                    contentDescription = null,
                    modifier = Modifier.size(24.dp),
                    tint = colorFromArgb(scheme.onPrimaryContainer)
                )
            }
        }
        Text(text = label, role = TextRole.LabelLarge, colorRole = Role.OnSurface)
    }
}
