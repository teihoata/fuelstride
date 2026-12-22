@file:OptIn(ExperimentalSharedTransitionApi::class)
@file:Suppress("MatchingDeclarationName")

package nz.fuelstride.app.feature.train

import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier

/** The scopes a card and its detail share, so one opens into the other as one shape (§6). */
internal data class OpenScopes(val transition: SharedTransitionScope, val visibility: AnimatedVisibilityScope)

internal val LocalOpenScopes = compositionLocalOf<OpenScopes?> { null }

/** Marks the card, row or detail hero that are the same shape. Does nothing outside the Train route. */
@Composable
internal fun Modifier.openAsShape(key: String?): Modifier {
    val scopes = LocalOpenScopes.current
    if (scopes == null || key == null) return this
    return with(scopes.transition) {
        this@openAsShape.sharedBounds(
            sharedContentState = rememberSharedContentState(key),
            animatedVisibilityScope = scopes.visibility
        )
    }
}

internal fun cardKey(plannedId: String): String = "card:$plannedId"

internal fun rowKey(plannedId: String): String = "row:$plannedId"

internal fun historyKey(workoutId: String): String = "history:$workoutId"
