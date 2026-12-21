@file:Suppress("LongParameterList")

package nz.fuelstride.app.feature.shop

import nz.fuelstride.core.local.OutboxEntry
import nz.fuelstride.core.model.Aisle
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryItemUpdateBody
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.GroceryListItemEstimate
import nz.fuelstride.core.model.GroceryListUpdateBody
import nz.fuelstride.core.model.MultiBuy
import nz.fuelstride.core.model.PantryItem
import nz.fuelstride.core.model.PriceEstimate
import nz.fuelstride.core.model.PriceEstimateBasis
import nz.fuelstride.core.model.PriceObservation
import nz.fuelstride.core.model.PriceOrigin
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.RetailerInfo
import nz.fuelstride.core.model.RetailerListResponse
import nz.fuelstride.core.model.UnitPriceBasis

const val LIST_ID: String = "01936c8e-1c2a-7000-8000-000000000010"
const val ITEM_ID: String = "01936c8e-1c2a-7000-8000-000000000011"
const val SECOND_ITEM_ID: String = "01936c8e-1c2a-7000-8000-000000000014"
const val USER_ID: String = "01936c8e-1c2a-7000-8000-000000000001"
const val PANTRY_ID: String = "01936c8e-1c2a-7000-8000-000000000012"
const val OBSERVED_AT: String = "2026-12-12T10:30:00Z"

fun sampleEstimate(
    cents: Long = 450,
    basis: PriceEstimateBasis = PriceEstimateBasis.OWN_PRICE,
    observedAt: String? = OBSERVED_AT,
    retailer: Retailer? = Retailer.WOOLWORTHS_NZ
): PriceEstimate = PriceEstimate(cents = cents, basis = basis, observedAt = observedAt, retailer = retailer)

fun sampleItem(
    id: String = ITEM_ID,
    name: String = "Rolled oats",
    quantity: Double = 500.0,
    unit: QuantityUnit = QuantityUnit.G,
    aisle: Aisle = Aisle.PANTRY,
    checked: Boolean = false,
    estimate: PriceEstimate? = sampleEstimate()
): GroceryItem = GroceryItem(
    id = id,
    name = name,
    quantity = quantity,
    unit = unit,
    grams = 500.0,
    aisle = aisle,
    checked = checked,
    fromRecipeIds = listOf("01936c8e-1c2a-7000-8000-000000000008"),
    version = 1,
    estimate = estimate
)

fun sampleList(
    id: String = LIST_ID,
    title: String = "Week of 21/12/2026",
    retailer: Retailer? = Retailer.PAKNSAVE,
    items: List<GroceryItem> = listOf(sampleItem())
): GroceryList = GroceryList(
    id = id,
    userId = USER_ID,
    mealPlanId = "01936c8e-1c2a-7000-8000-000000000009",
    title = title,
    retailer = retailer,
    items = items
)

fun sampleEstimateResponse(
    listId: String = LIST_ID,
    totalCents: Long = 450,
    items: List<GroceryItem> = listOf(sampleItem())
): GroceryListEstimateResponse = GroceryListEstimateResponse(
    listId = listId,
    totalCents = totalCents,
    items = items.map { item ->
        GroceryListItemEstimate(itemId = item.id, estimate = item.estimate ?: sampleEstimate())
    },
    retailers = emptyList()
)

fun retailerList(vararg retailers: Retailer): RetailerListResponse = RetailerListResponse(
    items = retailers.map { retailer ->
        RetailerInfo(
            id = retailer,
            displayName = retailer.name,
            hasMemberPricing = false,
            searchUrlTemplate = null
        )
    },
    nextCursor = null
)

fun samplePantryItem(
    id: String = PANTRY_ID,
    name: String = "Rolled oats",
    quantity: Double = 750.0,
    unit: QuantityUnit = QuantityUnit.G,
    expiresOn: String? = "2027-03-01"
): PantryItem = PantryItem(
    id = id,
    userId = USER_ID,
    name = name,
    quantity = quantity,
    unit = unit,
    expiresOn = expiresOn
)

fun sampleObservation(
    id: String = "01936c8e-1c2a-7000-8000-000000000013",
    name: String = "Rolled oats",
    retailer: Retailer = Retailer.NEW_WORLD,
    packSize: Double = 1000.0,
    packUnit: String = "g",
    priceCents: Long = 549,
    unitPriceCents: Long = 549,
    unitPriceBasis: UnitPriceBasis = UnitPriceBasis.KG
): PriceObservation = PriceObservation(
    id = id,
    userId = USER_ID,
    name = name,
    brand = "Harraways",
    barcode = "9400000000012",
    retailer = retailer,
    storeName = "New World Victoria Park",
    packSize = packSize,
    packUnit = packUnit,
    priceCents = priceCents,
    unitPriceCents = unitPriceCents,
    unitPriceBasis = unitPriceBasis,
    memberPriceCents = 499,
    multiBuy = MultiBuy(quantity = 2, totalCents = 980),
    isSpecial = true,
    validFrom = "2026-12-16",
    validTo = "2026-12-22",
    observedAt = "2026-12-20T03:15:00Z",
    origin = PriceOrigin.MANUAL
)

fun itemOutboxEntry(
    listId: String = LIST_ID,
    itemId: String = ITEM_ID,
    checked: Boolean = true,
    quantity: Double? = null,
    id: String = "outbox-1",
    createdAt: Long = 1L
): OutboxEntry = OutboxEntry(
    id = id,
    area = "grocery",
    operation = "update-grocery-item",
    method = "PATCH",
    path = "/v1/grocery-lists/$listId/items/$itemId",
    body = FuelstrideJson.encodeToString(
        GroceryItemUpdateBody.serializer(),
        GroceryItemUpdateBody(version = 1, checked = checked, quantity = quantity)
    ),
    idempotencyKey = null,
    createdAt = createdAt,
    attempts = 0
)

fun retailerOutboxEntry(
    listId: String = LIST_ID,
    retailer: Retailer = Retailer.NEW_WORLD,
    id: String = "outbox-retailer",
    createdAt: Long = 2L
): OutboxEntry = OutboxEntry(
    id = id,
    area = "grocery",
    operation = "update-grocery-list",
    method = "PATCH",
    path = "/v1/grocery-lists/$listId",
    body = FuelstrideJson.encodeToString(
        GroceryListUpdateBody.serializer(),
        GroceryListUpdateBody(retailer = retailer)
    ),
    idempotencyKey = null,
    createdAt = createdAt,
    attempts = 0
)

fun pantryOutboxEntry(
    id: String = "outbox-pantry",
    operation: String = "create-pantry-item",
    path: String = "/v1/pantry"
): OutboxEntry = OutboxEntry(
    id = id,
    area = "grocery",
    operation = operation,
    method = "POST",
    path = path,
    body = null,
    idempotencyKey = null,
    createdAt = 3L,
    attempts = 0
)
