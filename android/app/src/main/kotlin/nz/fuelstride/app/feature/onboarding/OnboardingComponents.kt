@file:Suppress("LongParameterList")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Banner
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.LocalSpacing
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** Shared layout for every onboarding step: step counter, back action, title and content. */
@Composable
fun OnboardingStepLayout(
    step: OnboardingStep,
    title: String,
    subtitle: String? = null,
    onBack: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val spacing = LocalSpacing.current
    Screen {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = spacing.screenGutter)
                .padding(bottom = spacing.xxl)
        ) {
            Spacer(modifier = Modifier.height(spacing.xs))
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (onBack != null) {
                    IconButton(
                        symbol = FuelstrideSymbols.ArrowBack,
                        contentDescription = "Back",
                        onClick = onBack
                    )
                } else {
                    Spacer(modifier = Modifier.width(48.dp))
                }
                Spacer(modifier = Modifier.width(spacing.xs))
                Text(
                    text = "Step ${step.ordinal + 1} of ${OnboardingStep.entries.size}",
                    role = TextRole.LabelMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
            Spacer(modifier = Modifier.height(spacing.sm))
            Text(text = title, role = TextRole.HeadlineMedium, colorRole = Role.OnSurface)
            if (subtitle != null) {
                Spacer(modifier = Modifier.height(spacing.xs))
                Text(text = subtitle, role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
            }
            Spacer(modifier = Modifier.height(spacing.lg))
            content()
        }
    }
}

/** A plain error banner for a failed call on an onboarding step. */
@Composable
fun OnboardingErrorBanner(message: String?, title: String = "Something went wrong") {
    if (message == null) return
    Banner(
        title = title,
        message = message,
        symbol = FuelstrideSymbols.Warning,
        role = Role.ErrorContainer
    )
    Spacer(modifier = Modifier.height(12.dp))
}

/** A short explanation of why a field helps, in secondary text. */
@Composable
fun SupportingNote(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        modifier = modifier.fillMaxWidth(),
        role = TextRole.BodySmall,
        colorRole = Role.OnSurfaceVariant
    )
}

/** A validation message under a field. */
@Composable
fun FieldError(text: String?) {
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
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        modifier = modifier.padding(top = 8.dp),
        role = TextRole.TitleMedium,
        colorRole = Role.OnSurface
    )
}
