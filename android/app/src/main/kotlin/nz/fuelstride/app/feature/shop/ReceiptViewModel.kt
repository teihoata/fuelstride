package nz.fuelstride.app.feature.shop

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.SerializationException
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.Job
import nz.fuelstride.core.model.JobStatus
import nz.fuelstride.core.model.MultiBuy
import nz.fuelstride.core.model.PriceObservation
import nz.fuelstride.core.model.PriceObservationCreateBody
import nz.fuelstride.core.model.ReceiptMediaType
import nz.fuelstride.core.model.ReceiptScanBody
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.UnitPriceBasis
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind

/** One line read from a receipt, editable before it is saved to the price book. */
data class ReceiptLine(
    val id: String,
    val name: String,
    val brand: String? = null,
    val barcode: String? = null,
    val retailer: Retailer,
    val storeName: String? = null,
    val packSize: Double,
    val packUnit: String,
    val priceCents: Long,
    val unitPriceCents: Long,
    val unitPriceBasis: UnitPriceBasis,
    val memberPriceCents: Long? = null,
    val multiBuy: MultiBuy? = null,
    val isSpecial: Boolean = false,
    val validFrom: String? = null,
    val validTo: String? = null,
    val observedAt: String,
    val included: Boolean = true
) {
    /** The create body for saving this line to POST /v1/prices. */
    fun toCreateBody(): PriceObservationCreateBody = PriceObservationCreateBody(
        name = name,
        brand = brand,
        barcode = barcode,
        retailer = retailer,
        storeName = storeName,
        packSize = packSize,
        packUnit = packUnit,
        priceCents = priceCents,
        unitPriceCents = unitPriceCents,
        unitPriceBasis = unitPriceBasis,
        memberPriceCents = memberPriceCents,
        multiBuy = multiBuy,
        isSpecial = isSpecial,
        validFrom = validFrom,
        validTo = validTo
    )
}

/** The edit sheet for one receipt line. */
data class ReceiptEditorState(
    val lineId: String,
    val name: String,
    val price: String,
    val packSize: String,
    val packUnit: String,
    val error: String? = null
)

/** The phases of scanning a receipt and reviewing its lines. */
sealed interface ReceiptState {
    data object Source : ReceiptState

    data object Reading : ReceiptState

    data class Review(val lines: List<ReceiptLine>, val isSaving: Boolean = false, val error: String? = null) :
        ReceiptState

    data class Saved(val count: Int) : ReceiptState

    data class Error(
        val kind: LoadErrorKind,
        val message: String,
        val canRetry: Boolean = true,
        val aiUnavailable: Boolean = false
    ) : ReceiptState
}

/** The view model for scanning a receipt, polling the reading job and reviewing its lines. */
@Suppress("TooManyFunctions")
class ReceiptViewModel(
    private val gateway: ShopGateway,
    private val pollIntervalMillis: Long = DEFAULT_POLL_INTERVAL_MS
) : ViewModel() {
    private val mutableState = MutableStateFlow<ReceiptState>(ReceiptState.Source)
    val state: StateFlow<ReceiptState> = mutableState.asStateFlow()

    private val mutableEditor = MutableStateFlow<ReceiptEditorState?>(null)
    val editor: StateFlow<ReceiptEditorState?> = mutableEditor.asStateFlow()

    private var lastImage: ReceiptScanBody? = null
    private var activeJobId: String? = null

    /** Starts scanning a chosen receipt image, given as base64 and its media type. */
    fun onImageChosen(imageBase64: String, mediaType: ReceiptMediaType) {
        val body = ReceiptScanBody(imageBase64 = imageBase64, mediaType = mediaType)
        lastImage = body
        activeJobId = null
        mutableEditor.value = null
        startScan(body)
    }

    /** Shows a problem with the chosen photo, such as a file that is too large. */
    fun onImageInvalid(message: String) {
        mutableState.value = ReceiptState.Error(
            kind = LoadErrorKind.API,
            message = message,
            canRetry = false
        )
    }

    private fun startScan(body: ReceiptScanBody) {
        mutableState.value = ReceiptState.Reading
        viewModelScope.launch {
            when (val result = gateway.scanReceipt(body)) {
                is ApiResult.Success -> {
                    activeJobId = result.data.jobId
                    pollJob(result.data.jobId)
                }

                is ApiResult.Offline -> {
                    mutableState.value = ReceiptState.Error(
                        kind = LoadErrorKind.OFFLINE,
                        message = "You're offline. Connect to read a receipt.",
                        canRetry = true
                    )
                }

                is ApiResult.Error -> {
                    mutableState.value = ReceiptState.Error(
                        kind = LoadErrorKind.API,
                        message = result.message.ifBlank { "Couldn't start reading the receipt." },
                        canRetry = true,
                        aiUnavailable = result.code == ErrorCode.FEATURE_UNAVAILABLE
                    )
                }
            }
        }
    }

    @Suppress("ReturnCount")
    private suspend fun pollJob(jobId: String) {
        while (true) {
            when (val result = gateway.job(jobId)) {
                is ApiResult.Success -> {
                    when (result.data.status) {
                        JobStatus.QUEUED, JobStatus.RUNNING -> {
                            delay(pollIntervalMillis)
                            continue
                        }

                        JobStatus.SUCCEEDED -> {
                            handleJobResult(result.data)
                            return
                        }

                        JobStatus.FAILED -> {
                            val error = result.data.error
                            stateToError(
                                message = error?.message?.ifBlank { null }
                                    ?: "Couldn't read the receipt. Try another photo.",
                                canRetry = true,
                                aiUnavailable = error?.code == ErrorCode.FEATURE_UNAVAILABLE
                            )
                            return
                        }
                    }
                }

                is ApiResult.Offline -> {
                    stateToError(
                        message = "You're offline. Connect to finish reading the receipt.",
                        canRetry = true,
                        kind = LoadErrorKind.OFFLINE
                    )
                    return
                }

                is ApiResult.Error -> {
                    stateToError(
                        message = result.message.ifBlank { "Couldn't check the receipt reading." },
                        canRetry = true,
                        aiUnavailable = result.code == ErrorCode.FEATURE_UNAVAILABLE
                    )
                    return
                }
            }
        }
    }

    private fun handleJobResult(job: Job) {
        val lines = readObservations(
            job.result?.let { element ->
                (element as? JsonObject)?.get(OBSERVATIONS_KEY)
            }
        )
        if (lines == null) {
            stateToError(
                message = "The receipt was read, but its lines were not returned. Try again.",
                canRetry = true
            )
            return
        }
        if (lines.isEmpty()) {
            stateToError(
                message = "No grocery lines were read from the receipt. Try another photo.",
                canRetry = true
            )
            return
        }
        mutableState.value = ReceiptState.Review(lines.map { it.toLine() })
    }

    private fun PriceObservation.toLine(): ReceiptLine = ReceiptLine(
        id = id,
        name = name,
        brand = brand,
        barcode = barcode,
        retailer = retailer,
        storeName = storeName,
        packSize = packSize,
        packUnit = packUnit,
        priceCents = priceCents,
        unitPriceCents = unitPriceCents,
        unitPriceBasis = unitPriceBasis,
        memberPriceCents = memberPriceCents,
        multiBuy = multiBuy,
        isSpecial = isSpecial,
        validFrom = validFrom,
        validTo = validTo,
        observedAt = observedAt
    )

    @Suppress("SwallowedException")
    private fun readObservations(element: JsonElement?): List<PriceObservation>? {
        val array = element as? JsonArray ?: return null
        return try {
            FuelstrideJson.decodeFromJsonElement(ListSerializer(PriceObservation.serializer()), array)
        } catch (e: SerializationException) {
            null
        } catch (e: IllegalArgumentException) {
            null
        }
    }

    private fun stateToError(
        message: String,
        canRetry: Boolean,
        kind: LoadErrorKind = LoadErrorKind.API,
        aiUnavailable: Boolean = false
    ) {
        mutableState.value = ReceiptState.Error(
            kind = kind,
            message = message,
            canRetry = canRetry,
            aiUnavailable = aiUnavailable
        )
    }

    /** Retries the failed step: the upload if scanning failed, or job polling if reading did. */
    fun retry() {
        val current = mutableState.value as? ReceiptState.Error ?: return
        if (!current.canRetry) {
            reset()
            return
        }
        val jobId = activeJobId
        if (jobId != null) {
            mutableState.value = ReceiptState.Reading
            viewModelScope.launch { pollJob(jobId) }
        } else {
            val image = lastImage
            if (image != null) startScan(image) else reset()
        }
    }

    /** Returns to the source step to choose another photo. */
    fun reset() {
        activeJobId = null
        lastImage = null
        mutableEditor.value = null
        mutableState.value = ReceiptState.Source
    }

    /** Includes or excludes one line from the save. */
    fun toggleLine(lineId: String) {
        val review = mutableState.value as? ReceiptState.Review ?: return
        if (review.isSaving) return
        mutableState.value = review.copy(
            lines = review.lines.map { line ->
                if (line.id == lineId) line.copy(included = !line.included) else line
            },
            error = null
        )
    }

    /** Opens the edit sheet for one receipt line. */
    @Suppress("ReturnCount")
    fun openEditor(lineId: String) {
        val review = mutableState.value as? ReceiptState.Review ?: return
        if (review.isSaving) return
        val line = review.lines.firstOrNull { it.id == lineId } ?: return
        mutableEditor.value = ReceiptEditorState(
            lineId = line.id,
            name = line.name,
            price = formatCentsInput(line.priceCents),
            packSize = formatNumberForInput(line.packSize),
            packUnit = line.packUnit
        )
    }

    fun dismissEditor() {
        mutableEditor.value = null
    }

    fun updateEditorName(value: String) = updateEditor { it.copy(name = value, error = null) }

    fun updateEditorPrice(value: String) = updateEditor { it.copy(price = value, error = null) }

    fun updateEditorPackSize(value: String) = updateEditor { it.copy(packSize = value, error = null) }

    fun updateEditorPackUnit(value: String) = updateEditor { it.copy(packUnit = value, error = null) }

    private fun updateEditor(transform: (ReceiptEditorState) -> ReceiptEditorState) {
        val current = mutableEditor.value ?: return
        mutableEditor.value = transform(current)
    }

    /** Validates and applies the open line edit. */
    @Suppress("ReturnCount")
    fun saveEditor() {
        val editor = mutableEditor.value ?: return
        val review = mutableState.value as? ReceiptState.Review ?: return
        val name = editor.name.trim()
        if (name.isEmpty()) {
            updateEditor { it.copy(error = "Enter a name for the line.") }
            return
        }
        val priceCents = parsePriceToCents(editor.price)
        if (priceCents == null) {
            updateEditor { it.copy(error = "Enter a price in dollars, like 5.49.") }
            return
        }
        val packSize = editor.packSize.trim().toDoubleOrNull()
        if (packSize == null || packSize <= 0.0 || !packSize.isFinite()) {
            updateEditor { it.copy(error = "Enter a pack size greater than zero.") }
            return
        }
        val unitPrice = computeUnitPrice(priceCents, packSize, editor.packUnit)
        if (unitPrice == null) {
            updateEditor { it.copy(error = "Enter a pack unit like g, kg, ml, L or each.") }
            return
        }
        mutableState.value = review.copy(
            lines = review.lines.map { line ->
                if (line.id == editor.lineId) {
                    line.copy(
                        name = name,
                        priceCents = priceCents,
                        packSize = packSize,
                        packUnit = editor.packUnit.trim(),
                        unitPriceCents = unitPrice.unitPriceCents,
                        unitPriceBasis = unitPrice.basis
                    )
                } else {
                    line
                }
            },
            error = null
        )
        mutableEditor.value = null
    }

    /** Saves every included line to the price book through POST /v1/prices. */
    @Suppress("ReturnCount")
    fun save() {
        val review = mutableState.value as? ReceiptState.Review ?: return
        if (review.isSaving) return
        val included = review.lines.filter { it.included }
        if (included.isEmpty()) {
            mutableState.value = review.copy(error = "Choose at least one line to save.")
            return
        }
        mutableState.value = review.copy(isSaving = true, error = null)
        viewModelScope.launch {
            val savedIds = mutableSetOf<String>()
            var offline = false
            var failure: String? = null
            for (line in included) {
                when (val result = gateway.createPrice(line.toCreateBody())) {
                    is ApiResult.Success -> savedIds += line.id

                    is ApiResult.Offline -> {
                        offline = true
                        break
                    }

                    is ApiResult.Error -> failure = result.message.ifBlank { "Couldn't save that line." }
                }
            }
            finishSave(included.size, savedIds, offline, failure)
        }
    }

    private fun finishSave(includedCount: Int, savedIds: Set<String>, offline: Boolean, failure: String?) {
        val review = mutableState.value as? ReceiptState.Review ?: return
        val savedCount = savedIds.size
        val remaining = review.lines.filterNot { it.id in savedIds }
        if (savedCount == includedCount) {
            mutableState.value = ReceiptState.Saved(savedCount)
            return
        }
        val message = when {
            offline -> "You're offline. $savedCount of $includedCount lines were saved. Connect to save the rest."
            failure != null -> "$failure $savedCount of $includedCount lines were saved."
            else -> "Couldn't save some lines. Try again."
        }
        mutableState.value = ReceiptState.Review(lines = remaining, isSaving = false, error = message)
    }

    companion object {
        private const val OBSERVATIONS_KEY = "observations"
        private const val DEFAULT_POLL_INTERVAL_MS = 1_000L
    }
}

/** Formats cents for a price input field, for example `549` as `5.49`. */
fun formatCentsInput(cents: Long): String = java.math.BigDecimal.valueOf(cents).movePointLeft(2).toPlainString()
