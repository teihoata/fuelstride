package nz.fuelstride.app

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.ComposeContentTestRule

internal fun ComposeContentTestRule.visibleTextSummary(): String {
    val nodes = onAllNodes(SemanticsMatcher("any") { true }, useUnmergedTree = true).fetchSemanticsNodes()
    val texts = nodes.flatMap { node ->
        val text = node.config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }
        val desc = node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()
        text + desc
    }.filter { it.isNotBlank() }.distinct()
    return texts.joinToString(" | ")
}
