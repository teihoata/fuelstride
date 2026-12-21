package nz.fuelstride.app.feature.settings

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext

/** The platform actions the Settings screens use: Custom Tabs and the clipboard. */
internal interface SettingsSystemActions {
    fun openCustomTab(url: String): Boolean

    fun copy(label: String, text: String)
}

@Suppress("SwallowedException")
private class AndroidSettingsSystemActions(private val context: Context) : SettingsSystemActions {
    override fun openCustomTab(url: String): Boolean {
        val uri = Uri.parse(url)
        return try {
            CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(context, uri)
            true
        } catch (e: ActivityNotFoundException) {
            openInAnyBrowser(uri)
        }
    }

    private fun openInAnyBrowser(uri: Uri): Boolean = try {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri))
        true
    } catch (e: ActivityNotFoundException) {
        false
    }

    override fun copy(label: String, text: String) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
        clipboard.setPrimaryClip(ClipData.newPlainText(label, text))
    }
}

@Composable
internal fun rememberSettingsSystemActions(): SettingsSystemActions {
    val context = LocalContext.current
    return remember(context) { AndroidSettingsSystemActions(context) }
}
