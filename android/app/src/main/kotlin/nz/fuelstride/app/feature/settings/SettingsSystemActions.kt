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

    /** Reads the clipboard text only when the person taps Paste key. */
    fun readClipboardText(): String?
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

    @Suppress("SwallowedException")
    override fun readClipboardText(): String? {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        val clip = clipboard?.primaryClip
        val raw = if (clip == null || clip.itemCount == 0) {
            null
        } else {
            try {
                clip.getItemAt(0).coerceToText(context)?.toString()
            } catch (e: SecurityException) {
                null
            }
        }
        return raw?.trim()?.takeIf { it.isNotEmpty() }
    }
}

@Composable
internal fun rememberSettingsSystemActions(): SettingsSystemActions {
    val context = LocalContext.current
    return remember(context) { AndroidSettingsSystemActions(context) }
}
