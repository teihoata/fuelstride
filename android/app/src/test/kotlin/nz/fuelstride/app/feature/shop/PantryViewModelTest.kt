package nz.fuelstride.app.feature.shop

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.PantryItemUpdateBody
import nz.fuelstride.core.model.PantryListResponse
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class PantryViewModelTest {
    @get:Rule
    val mainRule = MainDispatcherRule()

    private fun PantryViewModel.list(): PantryListState = state.value.list

    @Test
    fun showsLoadingEmptyErrorAndContent() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val viewModel = PantryViewModel(gateway)
        advanceUntilIdle()
        assertEquals(PantryListState.Loading, viewModel.list())

        gateway.pantryFlow.value = Loadable.Content(PantryListResponse(emptyList(), null), isStale = false)
        advanceUntilIdle()
        assertEquals(PantryListState.Empty, viewModel.list())

        gateway.pantryFlow.value = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Nope")
        advanceUntilIdle()
        assertEquals(PantryListState.Empty, viewModel.list())

        val errorGateway = FakeShopGateway()
        errorGateway.pantryFlow.value = Loadable.Error(LoadErrorKind.OFFLINE)
        val errorViewModel = PantryViewModel(errorGateway)
        advanceUntilIdle()
        val error = errorViewModel.list() as PantryListState.Error
        assertEquals(LoadErrorKind.OFFLINE, error.kind)

        errorGateway.pantryFlow.value = Loadable.Content(PantryListResponse(listOf(samplePantryItem()), null), true)
        errorViewModel.retry()
        advanceUntilIdle()
        val content = errorViewModel.list() as PantryListState.Content
        assertEquals(listOf(samplePantryItem()), content.items)
        assertTrue(content.isStale)
    }

    @Test
    fun addsAnItemWithValidation() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.pantryFlow.value = Loadable.Content(PantryListResponse(emptyList(), null), isStale = false)
        var created: PantryItemCreateBody? = null
        gateway.createPantryHandler = { body ->
            created = body
            ApiResult.Success(samplePantryItem(name = body.name, quantity = body.quantity, unit = body.unit))
        }
        val viewModel = PantryViewModel(gateway)
        advanceUntilIdle()
        viewModel.openAdd()
        viewModel.saveEditor()
        assertEquals("Enter a name for the item.", viewModel.state.value.editor?.error)

        viewModel.updateName("  Rolled oats ")
        viewModel.updateQuantity("not a number")
        viewModel.saveEditor()
        assertEquals("Enter a quantity of zero or more.", viewModel.state.value.editor?.error)

        viewModel.updateQuantity("750")
        viewModel.updateUnit(QuantityUnit.G)
        viewModel.saveEditor()
        advanceUntilIdle()
        val data = created ?: error("create body not captured")
        assertEquals("Rolled oats", data.name)
        assertEquals(750.0, data.quantity, 0.001)
        assertEquals(QuantityUnit.G, data.unit)
        assertNull(viewModel.state.value.editor)
        val content = viewModel.list() as PantryListState.Content
        assertEquals(listOf("Rolled oats"), content.items.map { it.name })
        assertEquals("Added Rolled oats to your pantry.", viewModel.state.value.notice)
    }

    @Test
    fun offlineAddKeepsTheItemAndShowsPendingCount() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.pantryFlow.value = Loadable.Content(PantryListResponse(emptyList(), null), isStale = false)
        gateway.createPantryHandler = {
            gateway.outboxFlow.value = listOf(pantryOutboxEntry())
            ApiResult.Offline
        }
        val viewModel = PantryViewModel(gateway)
        advanceUntilIdle()
        viewModel.openAdd()
        viewModel.updateName("Rolled oats")
        viewModel.updateQuantity("500")
        viewModel.saveEditor()
        advanceUntilIdle()
        assertNull(viewModel.state.value.editor)
        val content = viewModel.list() as PantryListState.Content
        assertEquals("Rolled oats", content.items.single().name)
        assertEquals(1, content.pendingSyncCount)
        assertEquals("Saved offline. It will sync when you're back online.", viewModel.state.value.notice)
    }

    @Test
    fun offlineCreatedItemWaitsToSyncBeforeEditOrDelete() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.pantryFlow.value = Loadable.Content(PantryListResponse(emptyList(), null), isStale = false)
        gateway.createPantryHandler = {
            gateway.outboxFlow.value = listOf(pantryOutboxEntry())
            ApiResult.Offline
        }
        var deleteCalled = false
        gateway.deletePantryHandler = {
            deleteCalled = true
            ApiResult.Success(Unit)
        }
        val viewModel = PantryViewModel(gateway)
        advanceUntilIdle()
        viewModel.openAdd()
        viewModel.updateName("Rolled oats")
        viewModel.updateQuantity("500")
        viewModel.saveEditor()
        advanceUntilIdle()
        val pending = (viewModel.list() as PantryListState.Content).items.single()
        assertTrue(pending.id.startsWith(PENDING_PANTRY_ID_PREFIX))

        viewModel.openEdit(pending)
        assertNull(viewModel.state.value.editor)
        assertEquals(
            "Waiting to sync. You can edit or remove this item once it's synced.",
            viewModel.state.value.notice
        )
        viewModel.delete(pending)
        advanceUntilIdle()
        assertEquals(false, deleteCalled)
        assertEquals(1, (viewModel.list() as PantryListState.Content).items.size)
        assertEquals(
            "Waiting to sync. You can edit or remove this item once it's synced.",
            viewModel.state.value.notice
        )
    }

    @Test
    fun editsAnExistingItem() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val item = samplePantryItem()
        gateway.pantryFlow.value = Loadable.Content(PantryListResponse(listOf(item), null), isStale = false)
        var updatedId: String? = null
        var updatedBody: PantryItemUpdateBody? = null
        gateway.updatePantryHandler = { id, body ->
            updatedId = id
            updatedBody = body
            ApiResult.Success(item.copy(name = body.name ?: item.name, quantity = body.quantity ?: item.quantity))
        }
        val viewModel = PantryViewModel(gateway)
        advanceUntilIdle()
        viewModel.openEdit(item)
        val editor = viewModel.state.value.editor ?: error("editor should be open")
        assertEquals("Rolled oats", editor.name)
        assertEquals("750", editor.quantity)
        viewModel.updateName("Oats")
        viewModel.updateQuantity("900")
        viewModel.saveEditor()
        advanceUntilIdle()
        assertEquals(item.id, updatedId)
        assertEquals("Oats", updatedBody?.name)
        assertEquals(900.0, updatedBody?.quantity ?: 0.0, 0.001)
        val content = viewModel.list() as PantryListState.Content
        assertEquals("Oats", content.items.single().name)
        assertEquals(900.0, content.items.single().quantity, 0.001)
        assertEquals("Updated Oats.", viewModel.state.value.notice)
    }

    @Test
    fun editErrorStaysInTheEditorAndDeleteRollsBackOnError() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val item = samplePantryItem()
        gateway.pantryFlow.value = Loadable.Content(PantryListResponse(listOf(item), null), isStale = false)
        gateway.updatePantryHandler = { _, _ -> ApiResult.Error(ErrorCode.VALIDATION_ERROR, "Bad name") }
        val viewModel = PantryViewModel(gateway)
        advanceUntilIdle()
        viewModel.openEdit(item)
        viewModel.saveEditor()
        advanceUntilIdle()
        assertEquals("Bad name", viewModel.state.value.editor?.error)
        assertEquals(false, viewModel.state.value.editor?.isSaving)

        gateway.deletePantryHandler = { ApiResult.Error(ErrorCode.INTERNAL_ERROR, "Couldn't delete") }
        viewModel.dismissEditor()
        viewModel.delete(item)
        advanceUntilIdle()
        val restored = viewModel.list() as PantryListState.Content
        assertEquals(listOf(item), restored.items)
        assertEquals("Couldn't delete", viewModel.state.value.notice)
    }

    @Test
    fun deletesAnItemOnline() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val item = samplePantryItem()
        gateway.pantryFlow.value = Loadable.Content(PantryListResponse(listOf(item), null), isStale = false)
        var deletedId: String? = null
        gateway.deletePantryHandler = { id ->
            deletedId = id
            ApiResult.Success(Unit)
        }
        val viewModel = PantryViewModel(gateway)
        advanceUntilIdle()
        viewModel.delete(item)
        advanceUntilIdle()
        assertEquals(item.id, deletedId)
        assertEquals(PantryListState.Empty, viewModel.list())
        assertEquals("Removed Rolled oats.", viewModel.state.value.notice)
    }

    @Test
    fun deleteOfflineRemovesTheItemAndReportsPending() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val item = samplePantryItem()
        gateway.pantryFlow.value = Loadable.Content(PantryListResponse(listOf(item), null), isStale = false)
        gateway.deletePantryHandler = {
            gateway.outboxFlow.value =
                listOf(pantryOutboxEntry(operation = "delete-pantry-item", path = "/v1/pantry/${item.id}"))
            ApiResult.Offline
        }
        val viewModel = PantryViewModel(gateway)
        advanceUntilIdle()
        viewModel.delete(item)
        advanceUntilIdle()
        assertEquals(PantryListState.Empty, viewModel.list())
        assertEquals("Saved offline. It will sync when you're back online.", viewModel.state.value.notice)
    }
}
