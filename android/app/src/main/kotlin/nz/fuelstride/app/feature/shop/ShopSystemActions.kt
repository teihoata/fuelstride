package nz.fuelstride.app.feature.shop

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext

/** The platform actions the Shop screens use: opening a browser link, sharing and copying. */
interface ShopSystemActions {
    fun openUrl(url: String)

    fun share(text: String)

    fun copy(label: String, text: String)
}

@Suppress("SwallowedException")
private class AndroidShopSystemActions(private val context: Context) : ShopSystemActions {
    override fun openUrl(url: String) {
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: ActivityNotFoundException) {
            // No browser is installed; the list can still be shared or copied.
        }
    }

    override fun share(text: String) {
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
        }
        context.startActivity(Intent.createChooser(send, "Share shopping list"))
    }

    override fun copy(label: String, text: String) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
        clipboard.setPrimaryClip(ClipData.newPlainText(label, text))
    }
}

/** Returns the platform actions bound to the current context for non-composable callers. */
@Composable
fun rememberShopSystemActions(): ShopSystemActions {
    val context = LocalContext.current
    return remember(context) { AndroidShopSystemActions(context) }
}
