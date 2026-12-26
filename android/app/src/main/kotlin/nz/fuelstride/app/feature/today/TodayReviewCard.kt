package nz.fuelstride.app.feature.today

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import nz.fuelstride.app.feature.review.energy
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.accentRole

@Composable
internal fun TodayReviewCard(review: TodayReviewUi, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    Card(modifier = modifier.fillMaxWidth().testTag(TODAY_REVIEW_TAG)) {
        Text(text = review.eyebrow, role = TextRole.Eyebrow, colorRole = review.energy.accentRole())
        Text(text = review.headline, modifier = Modifier.padding(top = 4.dp), role = TextRole.HeadlineSmall)
        Text(
            text = review.detail,
            modifier = Modifier.padding(top = 4.dp, bottom = 12.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        Button(text = "See your week", onClick = onOpen, style = ButtonStyle.Tonal)
    }
}

/** Test tag for the weekly review card. */
internal const val TODAY_REVIEW_TAG: String = "today-review"
