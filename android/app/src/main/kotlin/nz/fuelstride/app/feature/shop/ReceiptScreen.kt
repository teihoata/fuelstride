@file:Suppress("TooManyFunctions", "SwallowedException", "LongParameterList")

package nz.fuelstride.app.feature.shop

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import java.io.ByteArrayOutputStream
import java.io.IOException
import nz.fuelstride.core.formatMoney
import nz.fuelstride.core.model.ReceiptMediaType
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Energy
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.ReceiptList
import nz.fuelstride.design.ReceiptRow
import nz.fuelstride.design.ReceiptRowAction
import nz.fuelstride.design.Role
import nz.fuelstride.design.ScallopBadge
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.chromeInsets

private const val MAX_RECEIPT_BYTES: Int = 8 * 1024 * 1024
private const val JPEG_QUALITY: Int = 90

/** Encodes a camera bitmap as base64 JPEG for the receipt scan request. */
@Suppress("ReturnCount")
fun encodeReceiptBitmap(bitmap: Bitmap): Pair<String, ReceiptMediaType>? {
    val output = ByteArrayOutputStream()
    if (!bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, output)) return null
    val bytes = output.toByteArray()
    if (bytes.size > MAX_RECEIPT_BYTES) return null
    return Base64.encodeToString(bytes, Base64.NO_WRAP) to ReceiptMediaType.JPEG
}

/** Reads a gallery image as base64 and its media type, converting unsupported formats to JPEG. */
@Suppress("ReturnCount")
fun encodeReceiptUri(resolver: ContentResolver, uri: Uri): Pair<String, ReceiptMediaType>? {
    val mime = resolver.getType(uri)
    val directType = when (mime) {
        "image/jpeg" -> ReceiptMediaType.JPEG
        "image/png" -> ReceiptMediaType.PNG
        "image/webp" -> ReceiptMediaType.WEBP
        else -> null
    }
    if (directType != null) {
        val bytes = readBytes(resolver, uri) ?: return null
        if (bytes.size > MAX_RECEIPT_BYTES) return null
        return Base64.encodeToString(bytes, Base64.NO_WRAP) to directType
    }
    val bitmap = readBitmap(resolver, uri) ?: return null
    return encodeReceiptBitmap(bitmap)
}

private fun readBytes(resolver: ContentResolver, uri: Uri): ByteArray? = try {
    resolver.openInputStream(uri)?.use { it.readBytes() }
} catch (e: IOException) {
    null
} catch (e: SecurityException) {
    null
}

private fun readBitmap(resolver: ContentResolver, uri: Uri): Bitmap? = try {
    resolver.openInputStream(uri)?.use { stream -> BitmapFactory.decodeStream(stream) }
} catch (e: IOException) {
    null
} catch (e: SecurityException) {
    null
}

@Composable
internal fun ReceiptRoute(onBack: () -> Unit, onDone: () -> Unit, onConnectAi: () -> Unit = {}) {
    val gateway = rememberShopGateway()
    val viewModel: ReceiptViewModel = viewModel(
        factory = viewModelFactory { initializer { ReceiptViewModel(gateway) } }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val editor by viewModel.editor.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicturePreview()) { bitmap ->
        if (bitmap != null) {
            val encoded = encodeReceiptBitmap(bitmap)
            if (encoded == null) {
                viewModel.onImageInvalid("That photo is too large or couldn't be read. Try another.")
            } else {
                viewModel.onImageChosen(encoded.first, encoded.second)
            }
        }
    }
    val galleryLauncher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            val encoded = encodeReceiptUri(context.contentResolver, uri)
            if (encoded == null) {
                viewModel.onImageInvalid("That photo is too large or couldn't be read. Try another.")
            } else {
                viewModel.onImageChosen(encoded.first, encoded.second)
            }
        }
    }
    val callbacks = ReceiptCallbacks(
        back = onBack,
        done = onDone,
        takePhoto = { cameraLauncher.launch(null) },
        chooseFromGallery = {
            galleryLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
        },
        retry = viewModel::retry,
        reset = viewModel::reset,
        toggleLine = viewModel::toggleLine,
        openEditor = viewModel::openEditor,
        dismissEditor = viewModel::dismissEditor,
        updateEditorName = viewModel::updateEditorName,
        updateEditorPrice = viewModel::updateEditorPrice,
        updateEditorPackSize = viewModel::updateEditorPackSize,
        updateEditorPackUnit = viewModel::updateEditorPackUnit,
        saveEditor = viewModel::saveEditor,
        save = viewModel::save,
        connectAi = onConnectAi
    )
    ReceiptContent(state = state, editor = editor, callbacks = callbacks)
}

/** Callbacks for the receipt scan and review screen. */
data class ReceiptCallbacks(
    val back: () -> Unit = {},
    val done: () -> Unit = {},
    val takePhoto: () -> Unit = {},
    val chooseFromGallery: () -> Unit = {},
    val retry: () -> Unit = {},
    val reset: () -> Unit = {},
    val toggleLine: (String) -> Unit = {},
    val openEditor: (String) -> Unit = {},
    val dismissEditor: () -> Unit = {},
    val updateEditorName: (String) -> Unit = {},
    val updateEditorPrice: (String) -> Unit = {},
    val updateEditorPackSize: (String) -> Unit = {},
    val updateEditorPackUnit: (String) -> Unit = {},
    val saveEditor: () -> Unit = {},
    val save: () -> Unit = {},
    val connectAi: () -> Unit = {}
)

/** The stateless receipt scan screen, used by the app and the screenshot tests. */
@Composable
fun ReceiptContent(
    state: ReceiptState,
    editor: ReceiptEditorState?,
    callbacks: ReceiptCallbacks,
    modifier: Modifier = Modifier
) {
    ShopSubScreen(title = "Scan a receipt", onBack = callbacks.back, modifier = modifier) {
        when (state) {
            ReceiptState.Source -> ReceiptSource(callbacks)
            ReceiptState.Reading -> ReceiptReading()
            is ReceiptState.Review -> ReceiptReview(state, callbacks)
            is ReceiptState.Saved -> ReceiptSaved(state.count, callbacks)
            is ReceiptState.Error -> ReceiptError(state, callbacks)
        }
    }
    if (editor != null) {
        ReceiptEditorSheet(editor, callbacks)
    }
}

@Composable
private fun ReceiptSource(callbacks: ReceiptCallbacks) {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp)
            .padding(top = 16.dp, bottom = chrome.bottom + 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        ReceiptList {
            Statement(text = "Snap it. We'll read it.", colorRole = Role.OnSurface)
            Text(
                text = "Take a photo of the whole receipt, or choose a photo from your gallery. " +
                    "We'll read the lines for you to check before saving.",
                modifier = Modifier.padding(top = 12.dp),
                role = TextRole.BodyLarge,
                colorRole = Role.OnSurfaceVariant
            )
        }
        Button(
            text = "Take photo",
            onClick = callbacks.takePhoto,
            modifier = Modifier.fillMaxWidth().heightIn(min = 64.dp),
            symbol = FuelstrideSymbols.Camera,
            role = Role.TertiaryContainer
        )
        Button(
            text = "Choose from gallery",
            onClick = callbacks.chooseFromGallery,
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Tonal,
            symbol = FuelstrideSymbols.ReceiptLong
        )
        Text(
            text = "The photo is sent only to read the receipt and is deleted after reading.",
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
    }
}

@Composable
private fun ReceiptReading() {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(bottom = chrome.bottom)
            .padding(horizontal = 20.dp, vertical = 16.dp)
    ) {
        ReceiptList {
            Text(text = "Reading your receipt…", role = TextRole.HeadlineSmall)
            Text(
                text = "This usually takes a few seconds.",
                modifier = Modifier.padding(top = 4.dp, bottom = 8.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
            repeat(READING_ROWS) {
                Skeleton(modifier = Modifier.padding(vertical = 10.dp).fillMaxWidth().height(24.dp))
            }
        }
    }
}

private const val READING_ROWS: Int = 5

@Composable
@Suppress("LongMethod")
private fun ReceiptReview(state: ReceiptState.Review, callbacks: ReceiptCallbacks) {
    val chrome = chromeInsets()
    val includedCount = state.lines.count { it.included }
    Column(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                Text(
                    text = "Check the lines read from your receipt, then save them to your price book.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
            if (state.error != null) {
                item {
                    Banner(
                        title = state.error,
                        symbol = FuelstrideSymbols.Warning,
                        role = Role.ErrorContainer
                    )
                }
            }
            item { ReviewReceipt(state.lines, callbacks) }
        }
        // Wide enough for each label on one line; large text puts one button under the other.
        val buttonWidth = 150.dp * LocalDensity.current.fontScale
        FlowRow(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = chrome.bottom + 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Button(
                text = "Scan another",
                onClick = callbacks.reset,
                modifier = Modifier.weight(1f).widthIn(min = buttonWidth),
                style = ButtonStyle.Tonal,
                enabled = !state.isSaving
            )
            Button(
                text = if (state.isSaving) "Saving…" else saveButtonLabel(includedCount),
                onClick = callbacks.save,
                modifier = Modifier.weight(1f).widthIn(min = buttonWidth),
                enabled = !state.isSaving && includedCount > 0,
                symbol = FuelstrideSymbols.CheckCircle,
                role = Role.TertiaryContainer
            )
        }
    }
}

/** The scanned lines as the receipt they came from, with what was understood under each name. */
@Composable
private fun ReviewReceipt(lines: List<ReceiptLine>, callbacks: ReceiptCallbacks) {
    ReceiptList(
        header = {
            Text(
                text = if (lines.size == 1) "1 line read" else "${lines.size} lines read",
                modifier = Modifier.padding(bottom = 8.dp).semantics { heading() },
                role = TextRole.TitleLarge
            )
        }
    ) {
        lines.forEach { line ->
            key(line.id) {
                ReceiptRow(
                    name = line.name,
                    price = formatMoney(line.priceCents),
                    note = receiptLineNote(line),
                    checked = line.included,
                    onCheckedChange = { callbacks.toggleLine(line.id) },
                    strikeWhenChecked = false,
                    checkedDescription = "Included",
                    uncheckedDescription = "Left out",
                    action = ReceiptRowAction(
                        symbol = FuelstrideSymbols.Edit,
                        contentDescription = "Edit ${line.name}",
                        onClick = { callbacks.openEditor(line.id) }
                    )
                )
            }
        }
    }
}

private fun saveButtonLabel(count: Int): String = if (count == 1) "Save 1 price" else "Save $count prices"

private fun receiptLineNote(line: ReceiptLine): String =
    "${formatAmount(line.packSize, line.packUnit)} · ${retailerDisplayName(line.retailer)}"

@Composable
private fun ReceiptSaved(count: Int, callbacks: ReceiptCallbacks) {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(bottom = chrome.bottom)
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        ScallopBadge(
            symbol = FuelstrideSymbols.CheckCircle,
            contentDescription = "Saved",
            filled = true,
            size = 128.dp,
            energy = Energy.Fuel
        )
        Statement(
            text = if (count == 1) "Saved 1 price." else "Saved $count prices.",
            modifier = Modifier.padding(top = 24.dp).semantics { heading() },
            colorRole = Role.OnSurface,
            textAlign = TextAlign.Center
        )
        Text(
            text = "They're now in your price book and used for your shopping estimates.",
            modifier = Modifier.padding(top = 12.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant,
            textAlign = TextAlign.Center
        )
        Button(
            text = "Done",
            onClick = callbacks.done,
            modifier = Modifier.fillMaxWidth().padding(top = 24.dp),
            role = Role.TertiaryContainer
        )
        Button(
            text = "Scan another receipt",
            onClick = callbacks.reset,
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            style = ButtonStyle.Tonal
        )
    }
}

@Composable
private fun ReceiptError(state: ReceiptState.Error, callbacks: ReceiptCallbacks) {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(bottom = chrome.bottom)
            .padding(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        val title = if (state.kind == LoadErrorKind.OFFLINE) {
            "You're offline"
        } else {
            "Couldn't read the receipt"
        }
        ErrorState(
            title = title,
            message = state.message,
            onRetry = if (state.canRetry && !state.aiUnavailable) callbacks.retry else null,
            modifier = Modifier.weight(1f, fill = false)
        )
        if (state.aiUnavailable) {
            Button(
                text = "Connect an AI",
                onClick = callbacks.connectAi,
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                symbol = FuelstrideSymbols.SmartToy
            )
            if (state.canRetry) {
                Button(
                    text = "Try again",
                    onClick = callbacks.retry,
                    modifier = Modifier.fillMaxWidth(),
                    style = ButtonStyle.Text
                )
            }
        }
        Button(
            text = "Choose another photo",
            onClick = callbacks.reset,
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            style = ButtonStyle.Tonal
        )
    }
}

@Composable
private fun ReceiptEditorSheet(editor: ReceiptEditorState, callbacks: ReceiptCallbacks) {
    Sheet(visible = true, onDismissRequest = callbacks.dismissEditor, title = "Edit receipt line") {
        TextField(
            value = editor.name,
            onValueChange = callbacks.updateEditorName,
            label = "Item name"
        )
        TextField(
            value = editor.price,
            onValueChange = callbacks.updateEditorPrice,
            label = "Price",
            supportingText = "NZ dollars, including GST",
            modifier = Modifier.padding(top = 8.dp)
        )
        TextField(
            value = editor.packSize,
            onValueChange = callbacks.updateEditorPackSize,
            label = "Pack size",
            modifier = Modifier.padding(top = 8.dp)
        )
        TextField(
            value = editor.packUnit,
            onValueChange = callbacks.updateEditorPackUnit,
            label = "Pack unit",
            supportingText = "g, kg, ml, L or each",
            modifier = Modifier.padding(top = 8.dp)
        )
        if (editor.error != null) {
            Text(
                text = editor.error,
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodySmall,
                colorRole = Role.Error
            )
        }
        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
        ) {
            Button(text = "Cancel", onClick = callbacks.dismissEditor, style = ButtonStyle.Text)
            Button(
                text = "Save changes",
                onClick = callbacks.saveEditor,
                symbol = FuelstrideSymbols.CheckCircle,
                role = Role.TertiaryContainer
            )
        }
    }
}
