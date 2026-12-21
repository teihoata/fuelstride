@file:Suppress("SwallowedException")

package nz.fuelstride.app.feature.shop

import kotlinx.serialization.SerializationException
import nz.fuelstride.core.local.OutboxEntry
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GroceryItemUpdateBody
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListUpdateBody
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.PantryItemUpdateBody

private const val GROCERY_AREA: String = "grocery"
private const val UPDATE_ITEM: String = "update-grocery-item"
private const val UPDATE_LIST: String = "update-grocery-list"
private const val CREATE_PANTRY: String = "create-pantry-item"
private const val UPDATE_PANTRY: String = "update-pantry-item"
private const val DELETE_PANTRY: String = "delete-pantry-item"

private fun decodeItemUpdate(body: String?): GroceryItemUpdateBody? = decode(body) {
    FuelstrideJson.decodeFromString(GroceryItemUpdateBody.serializer(), it)
}

private fun decodeListUpdate(body: String?): GroceryListUpdateBody? = decode(body) {
    FuelstrideJson.decodeFromString(GroceryListUpdateBody.serializer(), it)
}

private fun <T> decode(body: String?, block: (String) -> T): T? {
    if (body == null) return null
    return try {
        block(body)
    } catch (e: SerializationException) {
        null
    } catch (e: IllegalArgumentException) {
        null
    }
}

@Suppress("ReturnCount")
private fun itemIdForEntry(listId: String, entry: OutboxEntry): String? {
    if (entry.operation != UPDATE_ITEM) return null
    val prefix = "v1/grocery-lists/$listId/items/"
    val path = entry.path.trim('/')
    if (!path.startsWith(prefix)) return null
    val itemId = path.removePrefix(prefix)
    return if (itemId.isNotEmpty() && !itemId.contains('/')) itemId else null
}

/**
 * Applies queued offline edits for a grocery list on top of the cached or fresh server list, so
 * the screen shows a person's tick-offs and quantity changes before the outbox drains.
 */
fun mergeListWithOutbox(list: GroceryList, entries: List<OutboxEntry>): GroceryList {
    var merged = list
    entries.forEach { entry ->
        if (entry.operation == UPDATE_LIST && entry.path == "/v1/grocery-lists/${list.id}") {
            val body = decodeListUpdate(entry.body)
            if (body?.retailer != null) {
                merged = merged.copy(retailer = body.retailer)
            }
        }
        val itemId = itemIdForEntry(list.id, entry) ?: return@forEach
        val body = decodeItemUpdate(entry.body) ?: return@forEach
        merged = merged.copy(
            items = merged.items.map { item ->
                if (item.id == itemId) {
                    item.copy(
                        checked = body.checked ?: item.checked,
                        quantity = body.quantity ?: item.quantity
                    )
                } else {
                    item
                }
            }
        )
    }
    return merged
}

/** Item ids in [listId] that have a queued tick-off or quantity change. */
fun pendingItemIds(listId: String, entries: List<OutboxEntry>): Set<String> = entries.mapNotNull { entry ->
    val itemId = itemIdForEntry(listId, entry) ?: return@mapNotNull null
    if (decodeItemUpdate(entry.body) == null) null else itemId
}.toSet()

/** How many grocery writes are waiting in the outbox, including pantry changes. */
fun groceryPendingCount(entries: List<OutboxEntry>): Int = entries.count { it.area == GROCERY_AREA }

/** How many pantry writes are waiting in the outbox. */
fun pantryPendingCount(entries: List<OutboxEntry>): Int = entries.count { entry ->
    entry.operation == CREATE_PANTRY || entry.operation == UPDATE_PANTRY || entry.operation == DELETE_PANTRY
}

/** Decodes a pantry create body from an outbox entry. */
fun pantryCreateBody(entry: OutboxEntry): PantryItemCreateBody? = decode(entry.body) {
    FuelstrideJson.decodeFromString(PantryItemCreateBody.serializer(), it)
}

/** Decodes a pantry update body from an outbox entry. */
fun pantryUpdateBody(entry: OutboxEntry): PantryItemUpdateBody? = decode(entry.body) {
    FuelstrideJson.decodeFromString(PantryItemUpdateBody.serializer(), it)
}
