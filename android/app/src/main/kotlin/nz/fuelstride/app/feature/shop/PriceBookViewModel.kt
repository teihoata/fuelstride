package nz.fuelstride.app.feature.shop

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.formatMoney
import nz.fuelstride.core.model.PriceObservationCreateBody
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind

/** The manual price form's current fields. */
data class PriceFormState(
    val name: String = "",
    val brand: String = "",
    val retailer: Retailer = Retailer.WOOLWORTHS_NZ,
    val storeName: String = "",
    val packSize: String = "",
    val packUnit: String = "g",
    val price: String = "",
    val isSpecial: Boolean = false
)

/** The state of the Price book screen: loading the retailer list, or the manual price form. */
sealed interface PriceBookState {
    data object Loading : PriceBookState

    data class Error(val kind: LoadErrorKind, val message: String? = null) : PriceBookState

    data class Content(
        val retailers: List<Retailer>,
        val form: PriceFormState,
        val isSaving: Boolean = false,
        val error: String? = null,
        val notice: String? = null
    ) : PriceBookState
}

/** The view model for the Price book screen's manual price entry. */
@Suppress("TooManyFunctions")
class PriceBookViewModel(private val gateway: ShopGateway) : ViewModel() {
    private val mutableState = MutableStateFlow<PriceBookState>(PriceBookState.Loading)
    val state: StateFlow<PriceBookState> = mutableState.asStateFlow()

    init {
        loadRetailers()
    }

    private fun loadRetailers() {
        mutableState.value = PriceBookState.Loading
        viewModelScope.launch {
            when (val result = gateway.retailers()) {
                is ApiResult.Success -> {
                    val items = result.data.items
                    if (items.isEmpty()) {
                        mutableState.value = PriceBookState.Error(
                            kind = LoadErrorKind.API,
                            message = "No retailers are available right now."
                        )
                    } else {
                        val retailers = items.map { it.id }
                        mutableState.value = PriceBookState.Content(
                            retailers = retailers,
                            form = PriceFormState(retailer = retailers.first())
                        )
                    }
                }

                is ApiResult.Offline -> {
                    mutableState.value = PriceBookState.Error(
                        kind = LoadErrorKind.OFFLINE,
                        message = "Connect to add prices to your price book."
                    )
                }

                is ApiResult.Error -> {
                    mutableState.value = PriceBookState.Error(
                        kind = LoadErrorKind.API,
                        message = result.message.ifBlank { "Couldn't load the retailers." }
                    )
                }
            }
        }
    }

    /** Reloads the retailer list after an error. */
    fun retry() {
        if (mutableState.value is PriceBookState.Error) loadRetailers()
    }

    fun updateName(value: String) = updateForm { it.copy(name = value) }

    fun updateBrand(value: String) = updateForm { it.copy(brand = value) }

    fun updateRetailer(retailer: Retailer) = updateForm { it.copy(retailer = retailer) }

    fun updateStoreName(value: String) = updateForm { it.copy(storeName = value) }

    fun updatePackSize(value: String) = updateForm { it.copy(packSize = value) }

    fun updatePackUnit(value: String) = updateForm { it.copy(packUnit = value) }

    fun updatePrice(value: String) = updateForm { it.copy(price = value) }

    fun updateIsSpecial(value: Boolean) = updateForm { it.copy(isSpecial = value) }

    private fun updateForm(transform: (PriceFormState) -> PriceFormState) {
        val content = mutableState.value as? PriceBookState.Content ?: return
        if (content.isSaving) return
        mutableState.value = content.copy(form = transform(content.form), error = null, notice = null)
    }

    /** Validates the form and saves one price observation. */
    @Suppress("ReturnCount", "LongMethod", "CyclomaticComplexMethod")
    fun save() {
        val content = mutableState.value as? PriceBookState.Content ?: return
        if (content.isSaving) return
        val form = content.form
        val name = form.name.trim()
        if (name.isEmpty()) {
            showError("Enter a name for the item.")
            return
        }
        val packSize = form.packSize.trim().toDoubleOrNull()
        if (packSize == null || packSize <= 0.0 || !packSize.isFinite()) {
            showError("Enter a pack size greater than zero.")
            return
        }
        val priceCents = parsePriceToCents(form.price)
        if (priceCents == null) {
            showError("Enter a price in dollars, like 5.49.")
            return
        }
        val unitPrice = computeUnitPrice(priceCents, packSize, form.packUnit)
        if (unitPrice == null) {
            showError("Enter a pack unit like g, kg, ml, L or each.")
            return
        }
        val body = PriceObservationCreateBody(
            name = name,
            brand = form.brand.trim().ifEmpty { null },
            barcode = null,
            retailer = form.retailer,
            storeName = form.storeName.trim().ifEmpty { null },
            packSize = packSize,
            packUnit = form.packUnit.trim(),
            priceCents = priceCents,
            unitPriceCents = unitPrice.unitPriceCents,
            unitPriceBasis = unitPrice.basis,
            memberPriceCents = null,
            multiBuy = null,
            isSpecial = form.isSpecial,
            validFrom = null,
            validTo = null
        )
        mutableState.value = content.copy(isSaving = true, error = null, notice = null)
        viewModelScope.launch {
            when (val result = gateway.createPrice(body)) {
                is ApiResult.Success -> {
                    val current = mutableState.value as? PriceBookState.Content ?: return@launch
                    mutableState.value = current.copy(
                        form = PriceFormState(retailer = current.form.retailer),
                        isSaving = false,
                        error = null,
                        notice = "Price saved for $name."
                    )
                }

                is ApiResult.Offline -> {
                    val current = mutableState.value as? PriceBookState.Content ?: return@launch
                    mutableState.value = current.copy(
                        isSaving = false,
                        error = "You're offline. Connect to save a price."
                    )
                }

                is ApiResult.Error -> {
                    val current = mutableState.value as? PriceBookState.Content ?: return@launch
                    mutableState.value = current.copy(
                        isSaving = false,
                        error = result.message.ifBlank { "Couldn't save the price. Try again." }
                    )
                }
            }
        }
    }

    private fun showError(message: String) {
        val content = mutableState.value as? PriceBookState.Content ?: return
        mutableState.value = content.copy(error = message)
    }

    /** Clears a transient notice. */
    fun dismissNotice() {
        val content = mutableState.value as? PriceBookState.Content ?: return
        mutableState.value = content.copy(notice = null)
    }
}

/** The unit price preview for the manual price form, or null while the fields are incomplete. */
@Suppress("ReturnCount")
fun priceUnitPreview(form: PriceFormState): String? {
    val packSize = form.packSize.trim().toDoubleOrNull() ?: return null
    val priceCents = parsePriceToCents(form.price) ?: return null
    val unit = computeUnitPrice(priceCents, packSize, form.packUnit) ?: return null
    return "${formatMoney(unit.unitPriceCents)} per ${unitPriceBasisLabel(unit.basis)}"
}
