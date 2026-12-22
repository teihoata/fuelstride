package nz.fuelstride.design

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

/**
 * The top bar of a screen with a full-bleed hero (docs/DESIGN_LANGUAGE.md §7): fully transparent
 * at rest, so the hero runs to the top edge, and glass with its [title] once [glass] is true.
 * Glass never sits on glass, so [actions] drop their own glass then.
 */
@Composable
public fun HeroTopBar(
    title: String,
    glass: Boolean,
    modifier: Modifier = Modifier,
    actions: @Composable RowScope.() -> Unit = {}
) {
    val spacing = LocalSpacing.current
    val height = GlassTopBarDefaults.collapsedHeight()
    val row: @Composable () -> Unit = {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .windowInsetsPadding(WindowInsets.statusBars.only(WindowInsetsSides.Top))
                .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))
                .height(height)
                .padding(horizontal = spacing.screenGutter),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(spacing.sm)
        ) {
            Box(modifier = Modifier.weight(1f)) {
                if (glass) {
                    Text(
                        text = title,
                        modifier = Modifier.semantics { heading() },
                        role = TextRole.TitleLarge,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            actions()
        }
    }
    if (glass) {
        val radius = GeneratedTokens.Shape.lg.dp
        GlassSurface(
            modifier = modifier.fillMaxWidth(),
            shape = RoundedCornerShape(bottomStart = radius, bottomEnd = radius)
        ) { row() }
    } else {
        Column(modifier = modifier.fillMaxWidth()) { row() }
    }
}

/**
 * The person's avatar in a 48 dp circle: their [initials], or a person symbol when there is no
 * name. With [glass] the circle is its own glass; on a glass bar it is a plain tonal circle.
 */
@Composable
public fun AvatarButton(
    initials: String?,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    glass: Boolean = true
) {
    val target = modifier
        .size(48.dp)
        .pressSquash()
        .clip(CircleShape)
        .clickable(role = SemanticsRole.Button, onClick = onClick)
        .clearAndSetSemantics {
            this.contentDescription = contentDescription
            role = SemanticsRole.Button
            onClick {
                onClick()
                true
            }
        }
    val face: @Composable () -> Unit = {
        Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
            if (initials != null) {
                Text(text = initials, role = TextRole.TitleMedium, maxLines = 1)
            } else {
                Icon(symbol = FuelstrideSymbols.AccountCircle, contentDescription = null, tintRole = Role.OnSurface)
            }
        }
    }
    if (glass) {
        GlassSurface(modifier = target, shape = CircleShape) { face() }
    } else {
        Box(modifier = target.background(MaterialTheme.colorScheme.surfaceContainerHighest)) { face() }
    }
}
