package nz.fuelstride.app.feature.shop

import nz.fuelstride.core.model.Aisle
import nz.fuelstride.core.model.PriceEstimate
import nz.fuelstride.core.model.PriceEstimateBasis
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.UnitPriceBasis
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ShopFormattingTest {
    @Test
    fun buildsRetailerSearchLinksWithEncodedQueries() {
        assertEquals(
            "https://www.paknsave.co.nz/shop/search?pg=1&q=rolled%20oats",
            searchUrl(Retailer.PAKNSAVE, "  rolled   oats ")
        )
        assertEquals(
            "https://www.woolworths.co.nz/shop/searchproducts?search=kumara%20%26%20leek",
            searchUrl(Retailer.WOOLWORTHS_NZ, "kumara & leek")
        )
        assertEquals(
            "https://www.newworld.co.nz/shop/search?pg=1&q=milk",
            searchUrl(Retailer.NEW_WORLD, "milk")
        )
        assertEquals(
            "https://www.costco.co.nz/search/?text=eggs",
            searchUrl(Retailer.COSTCO_NZ, "eggs")
        )
    }

    @Test
    fun returnsNoLinkForRetailersWithoutPublicSearch() {
        assertNull(searchUrl(Retailer.FOUR_SQUARE, "bread"))
        assertNull(searchUrl(Retailer.OTHER, "bread"))
        assertNull(searchUrl(null, "bread"))
        assertNull(searchUrl(Retailer.PAKNSAVE, "   "))
    }

    @Test
    fun mapsAislesAndGroupsInAisleOrder() {
        val items = listOf(
            sampleItem(id = "1", name = "Milk", aisle = Aisle.DAIRY_EGGS),
            sampleItem(id = "2", name = "Oats", aisle = Aisle.PANTRY),
            sampleItem(id = "3", name = "Apples", aisle = Aisle.PRODUCE)
        )
        val groups = groupByAisle(items)
        assertEquals(listOf(Aisle.PRODUCE, Aisle.DAIRY_EGGS, Aisle.PANTRY), groups.map { it.first })
        assertEquals(listOf("Apples"), groups[0].second.map { it.name })
        assertEquals("Dairy & eggs", aisleLabel(Aisle.DAIRY_EGGS))
        assertEquals("Meat & seafood", aisleLabel(Aisle.MEAT_SEAFOOD))
    }

    @Test
    fun formatsQuantitiesWithoutTrailingZeroes() {
        assertEquals("500 g", formatQuantity(500.0, QuantityUnit.G))
        assertEquals("1.5 each", formatQuantity(1.5, QuantityUnit.EACH))
        assertEquals("2 tbsp", formatQuantity(2.0, QuantityUnit.TBSP))
        assertEquals("1.5 tbsp", formatQuantity(1.5, QuantityUnit.TBSP))
        assertEquals("0.5 tsp", formatQuantity(0.5, QuantityUnit.TSP))
    }

    @Test
    fun formatsEstimateBasisAndAgeInAucklandTime() {
        val ownPrice = sampleEstimate(observedAt = "2026-12-11T20:00:00Z")
        assertEquals("From your prices, 12/12/2026", estimateBasisLabel(ownPrice))
        assertEquals(
            "National average estimate",
            estimateBasisLabel(PriceEstimate(cents = 300, basis = PriceEstimateBasis.NATIONAL_AVERAGE))
        )
        assertEquals(
            "From the retailer feed, 12/12/2026",
            estimateBasisLabel(
                PriceEstimate(
                    cents = 300,
                    basis = PriceEstimateBasis.FEED,
                    observedAt = "2026-12-12T01:00:00Z"
                )
            )
        )
        assertEquals(
            "No price yet",
            estimateBasisLabel(PriceEstimate(cents = 0, basis = PriceEstimateBasis.NONE))
        )
    }

    @Test
    fun formatsTotalLabelForSingleAndMixedBases() {
        val own = sampleEstimate(basis = PriceEstimateBasis.OWN_PRICE)
        val national = PriceEstimate(
            cents = 300,
            basis = PriceEstimateBasis.NATIONAL_AVERAGE,
            observedAt = "2026-12-15T00:00:00Z"
        )
        assertEquals("From your prices, 12/12/2026", estimateTotalLabel(listOf(own, own)))
        assertEquals(
            "National average estimate, 15/12/2026",
            estimateTotalLabel(listOf(national))
        )
        assertEquals(
            "Mixed estimate: your prices and national average, 15/12/2026",
            estimateTotalLabel(listOf(own, national))
        )
        assertEquals(
            "No price yet",
            estimateTotalLabel(listOf(PriceEstimate(cents = 0, basis = PriceEstimateBasis.NONE)))
        )
        assertEquals("No price yet", estimateTotalLabel(emptyList()))
    }

    @Test
    fun buildsShareTextWithAisleGroupsAndTotal() {
        val list = sampleList(
            items = listOf(
                sampleItem(checked = false),
                sampleItem(
                    id = SECOND_ITEM_ID,
                    name = "Apples",
                    quantity = 1.0,
                    unit = QuantityUnit.EACH,
                    aisle = Aisle.PRODUCE,
                    checked = true
                ),
                sampleItem(id = "unpriced-item", name = "Saffron", estimate = null)
            )
        )
        // The estimate says nothing about the saffron.
        val text = shareListText(list, sampleEstimateResponse(totalCents = 450))
        assertTrue(text.startsWith("Week of 21/12/2026 — PAK'nSAVE"))
        assertTrue(text.contains("Estimated total: $4.50 (From your prices, 12/12/2026)"))
        assertTrue(text.contains("Produce\n[x] Apples — 1 each"))
        assertTrue(text.contains("Pantry\n[ ] Rolled oats — 500 g"))
        assertTrue(text.contains("(From your prices, 12/12/2026)\nNot counted: 1 item has no price"))
    }

    @Test
    fun listsRetailerDisplayNames() {
        assertEquals("Woolworths NZ", retailerDisplayName(Retailer.WOOLWORTHS_NZ))
        assertEquals("PAK'nSAVE", retailerDisplayName(Retailer.PAKNSAVE))
        assertEquals("New World", retailerDisplayName(Retailer.NEW_WORLD))
        assertEquals("The Warehouse", retailerDisplayName(Retailer.THE_WAREHOUSE))
        assertEquals("Costco NZ", retailerDisplayName(Retailer.COSTCO_NZ))
    }

    @Test
    fun computesNzUnitPrices() {
        assertEquals(ComputedUnitPrice(90, UnitPriceBasis.HUNDRED_G), computeUnitPrice(450, 500.0, "g"))
        assertEquals(ComputedUnitPrice(549, UnitPriceBasis.KG), computeUnitPrice(549, 1000.0, "g"))
        assertEquals(ComputedUnitPrice(549, UnitPriceBasis.KG), computeUnitPrice(549, 1.0, "kg"))
        assertEquals(ComputedUnitPrice(40, UnitPriceBasis.HUNDRED_ML), computeUnitPrice(300, 750.0, "ml"))
        assertEquals(ComputedUnitPrice(250, UnitPriceBasis.L), computeUnitPrice(500, 2.0, "L"))
        assertEquals(ComputedUnitPrice(100, UnitPriceBasis.EACH), computeUnitPrice(600, 6.0, "each"))
        assertNull(computeUnitPrice(450, 500.0, "handful"))
        assertNull(computeUnitPrice(450, 0.0, "g"))
        assertNull(computeUnitPrice(-1, 500.0, "g"))
    }

    @Test
    fun parsesDollarPricesToCents() {
        assertEquals(549L, parsePriceToCents("5.49"))
        assertEquals(500L, parsePriceToCents("$5"))
        assertEquals(550L, parsePriceToCents("5.5"))
        assertEquals(50L, parsePriceToCents(".50"))
        assertNull(parsePriceToCents("5.999"))
        assertNull(parsePriceToCents("abc"))
        assertNull(parsePriceToCents("-1"))
        assertNull(parsePriceToCents(""))
    }

    @Test
    fun parsesQuantities() {
        assertEquals(750.0, parseQuantity("750") ?: 0.0, 0.001)
        assertEquals(0.0, parseQuantity("0") ?: 1.0, 0.001)
        assertNull(parseQuantity("-1"))
        assertNull(parseQuantity("many"))
    }

    @Test
    fun mergesQueuedOfflineEditsOverServerList() {
        val original = sampleList()
        val entries = listOf(
            itemOutboxEntry(checked = true, quantity = 750.0),
            retailerOutboxEntry(retailer = Retailer.NEW_WORLD)
        )
        val merged = mergeListWithOutbox(original, entries)
        assertTrue(merged.items.single().checked)
        assertEquals(750.0, merged.items.single().quantity, 0.001)
        assertEquals(Retailer.NEW_WORLD, merged.retailer)
        assertEquals(setOf(ITEM_ID), pendingItemIds(LIST_ID, entries))
        assertEquals(2, groceryPendingCount(entries))
        assertEquals(1, pantryPendingCount(listOf(pantryOutboxEntry())))
    }

    @Test
    fun ignoresOutboxEntriesForOtherListsOrBadBodies() {
        val otherList = itemOutboxEntry(listId = "other-list", checked = true)
        val badBody = itemOutboxEntry().copy(id = "bad", body = "{not json")
        val merged = mergeListWithOutbox(sampleList(), listOf(otherList, badBody))
        assertTrue(!merged.items.single().checked)
        assertTrue(pendingItemIds(LIST_ID, listOf(otherList, badBody)).isEmpty())
    }

    @Test
    fun formatsPriceInputsAndBasisLabels() {
        assertEquals("5.49", formatCentsInput(549))
        assertEquals("0.50", formatCentsInput(50))
        assertEquals("100 g", unitPriceBasisLabel(UnitPriceBasis.HUNDRED_G))
        assertEquals("L", unitPriceBasisLabel(UnitPriceBasis.L))
        assertEquals("each", unitPriceBasisLabel(UnitPriceBasis.EACH))
    }

    @Test
    fun largeWeightsAndVolumesReadInKilogramsAndLitres() {
        assertEquals("999 g", formatQuantity(999.0, QuantityUnit.G))
        assertEquals("1 kg", formatQuantity(1000.0, QuantityUnit.G))
        assertEquals("1.2 kg", formatQuantity(1200.0, QuantityUnit.G))
        assertEquals("1 L", formatQuantity(1000.0, QuantityUnit.ML))
        assertEquals("1.25 L", formatQuantity(1250.0, QuantityUnit.ML))
        assertEquals("1000 each", formatQuantity(1000.0, QuantityUnit.EACH))
        assertEquals("1.5 kg", formatAmount(1500.0, "g"))
        assertEquals("2 L", formatAmount(2.0, "L"))
    }

    @Test
    fun theTotalSaysWhereItsPricesCameFromInOneSentence() {
        val own = sampleEstimate()
        val national = sampleEstimate(basis = PriceEstimateBasis.NATIONAL_AVERAGE, observedAt = null)

        assertEquals("Estimate from your prices, 12/12/2026", estimateSummary(listOf(own)))
        assertEquals("Estimate from national averages", estimateSummary(listOf(national)))
        assertEquals(
            "Estimate from your prices and national averages, 12/12/2026",
            estimateSummary(listOf(national, own))
        )
        assertEquals("No prices yet", estimateSummary(emptyList()))
    }

    @Test
    fun theTotalIsWhatIsStillToBuy() {
        val oats = sampleItem()
        val apples = sampleItem(id = SECOND_ITEM_ID, name = "Apples")
        val estimate = sampleEstimateResponse(totalCents = 900, items = listOf(oats, apples))
        val applesCents = estimate.items.first { it.itemId == SECOND_ITEM_ID }.estimate.cents

        assertEquals(900L, stillToBuyCents(estimate, listOf(oats, apples)))
        assertEquals(900L - applesCents, stillToBuyCents(estimate, listOf(oats, apples.copy(checked = true))))
        assertEquals(0L, stillToBuyCents(estimate, listOf(oats.copy(checked = true), apples.copy(checked = true))))
        assertEquals(
            0L,
            stillToBuyCents(estimate.copy(totalCents = 1), listOf(oats, apples.copy(checked = true)))
        )
    }

    @Test
    fun theLineUnderTheTotalCountsWhatIsLeft() {
        val item = sampleItem()
        val ticked = item.copy(checked = true)

        assertEquals("Estimated total · 2 items left", itemsLeftLine(listOf(item, item, ticked), true))
        assertEquals("Estimated total · 1 item left", itemsLeftLine(listOf(item, ticked), true))
        assertEquals("Estimated total · all ticked off", itemsLeftLine(listOf(ticked), true))
        assertEquals("All ticked off", itemsLeftLine(listOf(ticked), false))
    }

    @Test
    fun noPriceListNeedsAPricedItemAndNamesWhatWasNotCounted() {
        val none = PriceEstimate(cents = 0, basis = PriceEstimateBasis.NONE)
        val unpriced = listOf(
            sampleItem(id = "1", estimate = none),
            sampleItem(id = "2", name = "Apples", checked = true, estimate = none)
        )
        val list = sampleList(items = unpriced)
        val estimate = sampleEstimateResponse(totalCents = 0, items = unpriced)
        assertEquals(false, hasPricedItems(estimate))
        assertEquals(true, hasPricedItems(sampleEstimateResponse(items = listOf(sampleItem()))))
        assertEquals(1, unpricedItemCount(list, estimate))
        assertEquals("Not counted: 1 item has no price", unpricedNote(1))
        assertEquals("Not counted: 56 items have no price", unpricedNote(56))
        assertNull(unpricedNote(0))
    }
}
