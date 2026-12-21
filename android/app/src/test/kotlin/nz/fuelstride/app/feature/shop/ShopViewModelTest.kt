package nz.fuelstride.app.feature.shop

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.local.OutboxDrainResult
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.GroceryListUpdateBody
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ShopViewModelTest {
    @get:Rule
    val mainRule = MainDispatcherRule()

    private fun FakeShopGateway.loadList(list: nz.fuelstride.core.model.GroceryList = sampleList()) {
        listsFlow.value = Loadable.Content(GroceryListsResponse(listOf(list), null), isStale = false)
        listFlows[list.id] = kotlinx.coroutines.flow.MutableStateFlow(Loadable.Content(list, isStale = false))
        estimateFlows[list.id] = kotlinx.coroutines.flow.MutableStateFlow(
            Loadable.Content(sampleEstimateResponse(items = list.items), isStale = false)
        )
    }

    private fun ShopViewModel.content(): ShopListData = (state.value as ShopListState.Content).data

    @Test
    fun showsLoadingThenEmptyWhenThereAreNoLists() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val viewModel = ShopViewModel(gateway)
        assertEquals(ShopListState.Loading, viewModel.state.value)
        advanceUntilIdle()
        assertEquals(ShopListState.Loading, viewModel.state.value)
        gateway.listsFlow.value = Loadable.Content(GroceryListsResponse(emptyList(), null), isStale = false)
        advanceUntilIdle()
        assertEquals(ShopListState.Empty, viewModel.state.value)
    }

    @Test
    fun showsErrorWhenListsFailAndRecoversOnRetry() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.listsFlow.value = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Server broke")
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        val error = viewModel.state.value as ShopListState.Error
        assertEquals(LoadErrorKind.API, error.kind)
        assertEquals("Server broke", error.message)

        gateway.loadList()
        gateway.retailersResult = ApiResult.Success(
            nz.fuelstride.core.model.RetailerListResponse(listOf(Retailer.PAKNSAVE), null)
        )
        viewModel.retry()
        advanceUntilIdle()
        assertEquals("Week of 21/12/2026", viewModel.content().list.title)
    }

    @Test
    fun showsListEstimateAndRetailersInContent() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val list = sampleList(
            items = listOf(
                sampleItem(),
                sampleItem(
                    id = SECOND_ITEM_ID,
                    name = "Apples",
                    quantity = 1.0,
                    unit = nz.fuelstride.core.model.QuantityUnit.EACH
                )
            )
        )
        gateway.loadList(list)
        gateway.outboxFlow.value = emptyList()
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        val data = viewModel.content()
        assertEquals(list.id, data.list.id)
        assertEquals(list.items, data.list.items)
        assertEquals(450L, data.estimate?.totalCents)
        assertEquals(0, data.pendingSyncCount)
        assertTrue(data.pendingItemIds.isEmpty())
        assertFalse(data.isStale)
        assertEquals(listOf(Retailer.PAKNSAVE, Retailer.WOOLWORTHS_NZ, Retailer.NEW_WORLD), data.retailers)
        assertNull(data.notice)
    }

    @Test
    fun staleServerContentMarksTheListStale() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        val list = sampleList()
        gateway.listsFlow.value = Loadable.Content(GroceryListsResponse(listOf(list), null), isStale = true)
        gateway.listFlows[list.id] = kotlinx.coroutines.flow.MutableStateFlow(Loadable.Content(list, isStale = true))
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        assertTrue(viewModel.content().isStale)
    }

    @Test
    fun offlineTickOffAppliesImmediatelyAndQueuesInTheOutbox() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.loadList()
        var queuedEntry: nz.fuelstride.core.local.OutboxEntry? = null
        gateway.setItemCheckedHandler = { _, _, checked ->
            val entry = itemOutboxEntry(checked = checked)
            queuedEntry = entry
            gateway.outboxFlow.value = listOf(entry)
            ApiResult.Offline
        }
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        val item = viewModel.content().list.items.single()

        viewModel.toggleItem(item)
        assertTrue("tick-off should show before the request finishes", viewModel.content().list.items.single().checked)

        advanceUntilIdle()
        val data = viewModel.content()
        assertTrue(data.list.items.single().checked)
        assertTrue(data.isStale)
        assertEquals(1, data.pendingSyncCount)
        assertEquals(setOf(ITEM_ID), data.pendingItemIds)
        assertEquals("Saved offline. It will sync when you're back online.", data.notice)
        assertEquals(true, queuedEntry?.body?.contains("\"checked\":true"))
    }

    @Test
    fun offlineEditMergesWithFreshServerListUntilOutboxDrains() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.loadList()
        gateway.setItemCheckedHandler = { _, _, checked ->
            gateway.outboxFlow.value = listOf(itemOutboxEntry(checked = checked))
            ApiResult.Offline
        }
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        viewModel.toggleItem(viewModel.content().list.items.single())
        advanceUntilIdle()

        // A fresh server response still has the old unchecked state and a renamed item.
        val renamed = sampleItem(checked = false, name = "Rolled oats 500 g")
        gateway.listFlows[LIST_ID]?.value = Loadable.Content(sampleList(items = listOf(renamed)), isStale = false)
        advanceUntilIdle()
        val merged = viewModel.content().list.items.single()
        assertTrue("pending tick-off should overlay the fresh list", merged.checked)
        assertEquals("Rolled oats 500 g", merged.name)
        assertEquals(setOf(ITEM_ID), viewModel.content().pendingItemIds)

        // Once the outbox drains, the server list is authoritative and the pending marker clears.
        gateway.outboxFlow.value = emptyList()
        val checked = sampleItem(checked = true, name = "Rolled oats 500 g")
        gateway.listFlows[LIST_ID]?.value = Loadable.Content(sampleList(items = listOf(checked)), isStale = false)
        advanceUntilIdle()
        val settled = viewModel.content()
        assertTrue(settled.list.items.single().checked)
        assertTrue(settled.pendingItemIds.isEmpty())
        assertEquals(0, settled.pendingSyncCount)
    }

    @Test
    fun onlineTickOffKeepsTheServerResultAndNoticesErrors() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.loadList()
        gateway.setItemCheckedHandler = { _, _, checked ->
            ApiResult.Success(sampleItem(checked = checked))
        }
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        viewModel.toggleItem(viewModel.content().list.items.single())
        advanceUntilIdle()
        assertTrue(viewModel.content().list.items.single().checked)
        assertEquals(0, viewModel.content().pendingSyncCount)
        assertFalse(viewModel.content().isStale)

        gateway.setItemCheckedHandler = { _, _, _ ->
            ApiResult.Error(ErrorCode.VALIDATION_ERROR, "That item is locked")
        }
        viewModel.toggleItem(viewModel.content().list.items.single())
        advanceUntilIdle()
        assertTrue("error should roll back the optimistic tick", viewModel.content().list.items.single().checked)
        assertEquals("That item is locked", viewModel.content().notice)
    }

    @Test
    fun selectRetailerUpdatesAndQueuesOffline() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.loadList()
        gateway.updateRetailerHandler = { _, retailer ->
            ApiResult.Success(sampleList(retailer = retailer))
        }
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        viewModel.selectRetailer(Retailer.NEW_WORLD)
        advanceUntilIdle()
        assertEquals(Retailer.NEW_WORLD, viewModel.content().list.retailer)

        var queued: GroceryListUpdateBody? = null
        gateway.updateRetailerHandler = { _, retailer ->
            val entry = retailerOutboxEntry(retailer = retailer)
            queued = nz.fuelstride.core.model.FuelstrideJson.decodeFromString(
                GroceryListUpdateBody.serializer(),
                entry.body ?: "{}"
            )
            gateway.outboxFlow.value = listOf(entry)
            ApiResult.Offline
        }
        viewModel.selectRetailer(Retailer.WOOLWORTHS_NZ)
        advanceUntilIdle()
        assertEquals(Retailer.WOOLWORTHS_NZ, viewModel.content().list.retailer)
        assertEquals(Retailer.WOOLWORTHS_NZ, queued?.retailer)
        assertEquals(1, viewModel.content().pendingSyncCount)
    }

    @Test
    fun alreadyHaveItAddsToPantryAndTicksTheItem() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.loadList()
        var pantryBody: PantryItemCreateBody? = null
        gateway.createPantryHandler = { body ->
            pantryBody = body
            ApiResult.Success(samplePantryItem(name = body.name, quantity = body.quantity, unit = body.unit))
        }
        gateway.setItemCheckedHandler = { _, _, checked -> ApiResult.Success(sampleItem(checked = checked)) }
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        viewModel.alreadyHaveIt(viewModel.content().list.items.single())
        advanceUntilIdle()
        assertEquals("Rolled oats", pantryBody?.name)
        assertEquals(500.0, pantryBody?.quantity ?: 0.0, 0.001)
        assertTrue(viewModel.content().list.items.single().checked)
        assertEquals("Added Rolled oats to your pantry.", viewModel.content().notice)
    }

    @Test
    fun alreadyHaveItOfflineQueuesAndReports() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.loadList()
        gateway.createPantryHandler = { ApiResult.Offline }
        gateway.setItemCheckedHandler = { _, _, checked ->
            gateway.outboxFlow.value = listOf(
                pantryOutboxEntry(),
                itemOutboxEntry(checked = checked, id = "outbox-item", createdAt = 4L)
            )
            ApiResult.Offline
        }
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        viewModel.alreadyHaveIt(viewModel.content().list.items.single())
        advanceUntilIdle()
        assertTrue(viewModel.content().list.items.single().checked)
        assertEquals(2, viewModel.content().pendingSyncCount)
        assertEquals("Saved offline. It will sync when you're back online.", viewModel.content().notice)
    }

    @Test
    fun syncNowDrainsOutboxAndRefreshes() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.loadList()
        gateway.setItemCheckedHandler = { _, _, checked ->
            gateway.outboxFlow.value = listOf(itemOutboxEntry(checked = checked))
            ApiResult.Offline
        }
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        viewModel.toggleItem(viewModel.content().list.items.single())
        advanceUntilIdle()
        assertEquals(1, viewModel.content().pendingSyncCount)

        gateway.drainHandler = {
            gateway.outboxFlow.value = emptyList()
            gateway.listFlows[LIST_ID]?.value = Loadable.Content(
                sampleList(items = listOf(sampleItem(checked = true))),
                isStale = false
            )
            OutboxDrainResult(applied = 1, remaining = 0)
        }
        viewModel.syncNow()
        advanceUntilIdle()
        val data = viewModel.content()
        assertEquals(0, data.pendingSyncCount)
        assertTrue(data.list.items.single().checked)
        assertFalse(data.isStale)
        assertEquals("All changes synced.", data.notice)
    }

    @Test
    fun syncNowReportsWhenStillOffline() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.loadList()
        gateway.outboxFlow.value = listOf(itemOutboxEntry())
        gateway.drainResult = OutboxDrainResult(applied = 0, remaining = 1, offline = true)
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        viewModel.syncNow()
        advanceUntilIdle()
        assertEquals("Still offline. Your changes are saved and will sync later.", viewModel.content().notice)
        assertTrue(viewModel.content().isStale)
    }

    @Test
    fun shareTextAndNoticesFollowTheMergedList() = runTest(mainRule.dispatcher) {
        val gateway = FakeShopGateway()
        gateway.loadList()
        gateway.outboxFlow.value = listOf(itemOutboxEntry(checked = true))
        val viewModel = ShopViewModel(gateway)
        advanceUntilIdle()
        val text = viewModel.shareText()
        assertTrue(text != null && text.contains("[x] Rolled oats — 500 g"))
        assertTrue(text != null && text.contains("Estimated total: $4.50"))
        viewModel.notify("List copied.")
        assertEquals("List copied.", viewModel.content().notice)
        viewModel.dismissNotice()
        assertNull(viewModel.content().notice)
    }
}
