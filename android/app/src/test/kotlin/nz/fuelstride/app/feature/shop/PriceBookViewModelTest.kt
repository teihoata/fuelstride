package nz.fuelstride.app.feature.shop

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.PriceObservationCreateBody
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.RetailerListResponse
import nz.fuelstride.core.model.UnitPriceBasis
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class PriceBookViewModelTest {
    @get:Rule
    val mainRule = MainDispatcherRule()

    private fun PriceBookViewModel.content(): PriceBookState.Content = state.value as PriceBookState.Content

    @Test
    fun loadsRetailersAndSelectsTheFirst() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val viewModel = PriceBookViewModel(gateway)
        assertEquals(PriceBookState.Loading, viewModel.state.value)
        advanceUntilIdle()
        val content = viewModel.content()
        assertEquals(listOf(Retailer.PAKNSAVE, Retailer.WOOLWORTHS_NZ, Retailer.NEW_WORLD), content.retailers)
        assertEquals(Retailer.PAKNSAVE, content.form.retailer)
    }

    @Test
    fun showsOfflineAndApiErrorsAndRetries() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.retailersResult = ApiResult.Offline
        val viewModel = PriceBookViewModel(gateway)
        advanceUntilIdle()
        val offline = viewModel.state.value as PriceBookState.Error
        assertEquals(LoadErrorKind.OFFLINE, offline.kind)

        gateway.retailersResult = ApiResult.Error(ErrorCode.INTERNAL_ERROR, "Down")
        viewModel.retry()
        advanceUntilIdle()
        val api = viewModel.state.value as PriceBookState.Error
        assertEquals(LoadErrorKind.API, api.kind)
        assertEquals("Down", api.message)

        gateway.retailersResult = ApiResult.Success(
            RetailerListResponse(listOf(Retailer.NEW_WORLD, Retailer.WOOLWORTHS_NZ), null)
        )
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(Retailer.NEW_WORLD, viewModel.content().form.retailer)
    }

    @Test
    fun showsErrorWhenNoRetailersAreAvailable() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.retailersResult = ApiResult.Success(RetailerListResponse(emptyList(), null))
        val viewModel = PriceBookViewModel(gateway)
        advanceUntilIdle()
        val error = viewModel.state.value as PriceBookState.Error
        assertEquals(LoadErrorKind.API, error.kind)
    }

    @Test
    fun validatesEachFieldBeforeSaving() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val viewModel = PriceBookViewModel(gateway)
        advanceUntilIdle()

        viewModel.save()
        assertEquals("Enter a name for the item.", viewModel.content().error)

        viewModel.updateName("Rolled oats")
        viewModel.updatePackSize("0")
        viewModel.save()
        assertEquals("Enter a pack size greater than zero.", viewModel.content().error)

        viewModel.updatePackSize("500")
        viewModel.updatePrice("five dollars")
        viewModel.save()
        assertEquals("Enter a price in dollars, like 5.49.", viewModel.content().error)

        viewModel.updatePrice("4.50")
        viewModel.updatePackUnit("handful")
        viewModel.save()
        assertEquals("Enter a pack unit like g, kg, ml, L or each.", viewModel.content().error)
    }

    @Test
    fun savesAValidPriceWithComputedUnitPrice() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        var body: PriceObservationCreateBody? = null
        gateway.createPriceHandler = { request ->
            body = request
            ApiResult.Success(sampleObservation(name = request.name))
        }
        val viewModel = PriceBookViewModel(gateway)
        advanceUntilIdle()
        viewModel.updateName("Rolled oats")
        viewModel.updateBrand("Harraways")
        viewModel.updateRetailer(Retailer.NEW_WORLD)
        viewModel.updateStoreName("New World Victoria Park")
        viewModel.updatePackSize("500")
        viewModel.updatePackUnit("g")
        viewModel.updatePrice("4.50")
        viewModel.updateIsSpecial(true)
        assertEquals("$0.90 per 100 g", priceUnitPreview(viewModel.content().form))
        viewModel.save()
        advanceUntilIdle()

        val saved = body ?: error("create price not called")
        assertEquals("Rolled oats", saved.name)
        assertEquals("Harraways", saved.brand)
        assertEquals(Retailer.NEW_WORLD, saved.retailer)
        assertEquals("New World Victoria Park", saved.storeName)
        assertEquals(500.0, saved.packSize, 0.001)
        assertEquals("g", saved.packUnit)
        assertEquals(450L, saved.priceCents)
        assertEquals(90L, saved.unitPriceCents)
        assertEquals(UnitPriceBasis.HUNDRED_G, saved.unitPriceBasis)
        assertTrue(saved.isSpecial)
        assertNull(saved.brand?.takeIf { it.isEmpty() })

        val content = viewModel.content()
        assertEquals("", content.form.name)
        assertEquals("", content.form.price)
        assertEquals(Retailer.NEW_WORLD, content.form.retailer)
        assertEquals("Price saved for Rolled oats.", content.notice)
        assertNull(content.error)
    }

    @Test
    fun offlineAndApiErrorsKeepTheFormForRetry() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.createPriceHandler = { ApiResult.Offline }
        val viewModel = PriceBookViewModel(gateway)
        advanceUntilIdle()
        viewModel.updateName("Oats")
        viewModel.updatePackSize("500")
        viewModel.updatePrice("4.50")
        viewModel.save()
        advanceUntilIdle()
        var content = viewModel.content()
        assertEquals("You're offline. Connect to save a price.", content.error)
        assertEquals("Oats", content.form.name)
        assertEquals(false, content.isSaving)

        gateway.createPriceHandler = { ApiResult.Error(ErrorCode.VALIDATION_ERROR, "Price is too high") }
        viewModel.save()
        advanceUntilIdle()
        content = viewModel.content()
        assertEquals("Price is too high", content.error)
        assertEquals(false, content.isSaving)
    }

    @Test
    fun unitPricePreviewIsNullUntilFieldsParse() {
        val form = PriceFormState(name = "Oats", packSize = "500", packUnit = "g", price = "4.50")
        assertEquals("$0.90 per 100 g", priceUnitPreview(form))
        assertNull(priceUnitPreview(form.copy(price = "")))
        assertNull(priceUnitPreview(form.copy(packUnit = "handful")))
    }
}
