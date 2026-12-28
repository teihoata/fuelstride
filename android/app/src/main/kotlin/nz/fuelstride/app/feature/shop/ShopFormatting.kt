@file:Suppress("TooManyFunctions", "SwallowedException")

package nz.fuelstride.app.feature.shop

import java.net.URLEncoder
import java.time.DateTimeException
import java.time.Instant
import java.time.ZoneId
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.formatMoney
import nz.fuelstride.core.model.Aisle
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.PriceEstimate
import nz.fuelstride.core.model.PriceEstimateBasis
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.UnitPriceBasis

private val Auckland: ZoneId = ZoneId.of("Pacific/Auckland")
private val Whitespace: Regex = Regex("\\s+")

/** Display name for each retailer, matching the server's retailer table. */
fun retailerDisplayName(retailer: Retailer): String = when (retailer) {
    Retailer.WOOLWORTHS_NZ -> "Woolworths NZ"
    Retailer.NEW_WORLD -> "New World"
    Retailer.PAKNSAVE -> "PAK'nSAVE"
    Retailer.FOUR_SQUARE -> "Four Square"
    Retailer.FRESHCHOICE -> "FreshChoice"
    Retailer.SUPERVALUE -> "SuperValue"
    Retailer.THE_WAREHOUSE -> "The Warehouse"
    Retailer.COSTCO_NZ -> "Costco NZ"
    Retailer.OTHER -> "Other"
}

private fun searchTemplate(retailer: Retailer): String? = when (retailer) {
    Retailer.WOOLWORTHS_NZ -> "https://www.woolworths.co.nz/shop/searchproducts?search={query}"
    Retailer.NEW_WORLD -> "https://www.newworld.co.nz/shop/search?pg=1&q={query}"
    Retailer.PAKNSAVE -> "https://www.paknsave.co.nz/shop/search?pg=1&q={query}"
    Retailer.FRESHCHOICE -> "https://www.freshchoice.co.nz/search/SearchForm/?Search={query}"
    Retailer.SUPERVALUE -> "https://www.supervalue.co.nz/search/SearchForm/?Search={query}"
    Retailer.THE_WAREHOUSE -> "https://www.thewarehouse.co.nz/search?q={query}"
    Retailer.COSTCO_NZ -> "https://www.costco.co.nz/search/?text={query}"
    Retailer.FOUR_SQUARE, Retailer.OTHER -> null
}

/**
 * The browser search link for one item at one retailer, or null when that retailer has no public
 * product search page. Mirrors `packages/core/src/grocery/retailers.ts`.
 */
@Suppress("ReturnCount")
fun searchUrl(retailer: Retailer?, itemName: String): String? {
    if (retailer == null) return null
    val template = searchTemplate(retailer) ?: return null
    val query = itemName.trim().replace(Whitespace, " ")
    if (query.isEmpty()) return null
    val encoded = URLEncoder.encode(query, Charsets.UTF_8.name()).replace("+", "%20")
    return template.replace("{query}", encoded)
}

/** Human label for a grocery aisle. */
fun aisleLabel(aisle: Aisle): String = when (aisle) {
    Aisle.PRODUCE -> "Produce"
    Aisle.BAKERY -> "Bakery"
    Aisle.MEAT_SEAFOOD -> "Meat & seafood"
    Aisle.DAIRY_EGGS -> "Dairy & eggs"
    Aisle.CHILLED -> "Chilled"
    Aisle.FROZEN -> "Frozen"
    Aisle.PANTRY -> "Pantry"
    Aisle.DRINKS -> "Drinks"
    Aisle.HEALTH -> "Health"
    Aisle.HOUSEHOLD -> "Household"
    Aisle.OTHER -> "Other"
}

/** Aisle order and grouping for a list, omitting aisles with no items. */
fun groupByAisle(items: List<GroceryItem>): List<Pair<Aisle, List<GroceryItem>>> = Aisle.entries.mapNotNull { aisle ->
    val inAisle = items.filter { it.aisle == aisle }
    if (inAisle.isEmpty()) null else aisle to inAisle
}

/** Unit label for a grocery or pantry quantity. */
fun unitLabel(unit: QuantityUnit): String = when (unit) {
    QuantityUnit.G -> "g"
    QuantityUnit.ML -> "ml"
    QuantityUnit.EACH -> "each"
    QuantityUnit.TSP -> "tsp"
    QuantityUnit.TBSP -> "tbsp"
    QuantityUnit.CUP -> "cup"
}

private const val BASE_UNITS_PER_LARGE_UNIT: Double = 1000.0

private fun plainNumber(value: Double): String =
    java.math.BigDecimal.valueOf(value).stripTrailingZeros().toPlainString()

/**
 * A quantity as shown on screen, without a trailing `.0`. From 1000 up, grams read as kilograms and
 * millilitres as litres (`1.2 kg`, `1 L`); the stored value and unit are unchanged.
 */
fun formatQuantity(quantity: Double, unit: QuantityUnit): String = formatAmount(quantity, unitLabel(unit))

/** [formatQuantity] for a unit written as text, such as a receipt line's pack unit. */
fun formatAmount(quantity: Double, unit: String): String {
    val large = when (unit) {
        "g" -> "kg"
        "ml" -> "L"
        else -> null
    }
    return if (large != null && quantity >= BASE_UNITS_PER_LARGE_UNIT) {
        "${plainNumber(quantity / BASE_UNITS_PER_LARGE_UNIT)} $large"
    } else {
        "${plainNumber(quantity)} $unit"
    }
}

/** Formats a contract `observedAt` timestamp as `dd/MM/yyyy` in Pacific/Auckland. */
fun formatObservedDate(observedAt: String?): String? {
    if (observedAt == null) return null
    return try {
        val date = Instant.parse(observedAt).atZone(Auckland).toLocalDate().toString()
        formatDate(date)
    } catch (e: DateTimeException) {
        null
    }
}

/** Wording for a price estimate's basis and age, for example `From your prices, 12/12/2026`. */
@Suppress("ReturnCount")
fun estimateBasisLabel(estimate: PriceEstimate): String {
    val basis = basisLabel(estimate.basis)
    val date = formatObservedDate(estimate.observedAt) ?: return basis
    return "$basis, $date"
}

private fun basisLabel(basis: PriceEstimateBasis): String = when (basis) {
    PriceEstimateBasis.OWN_PRICE -> "From your prices"
    PriceEstimateBasis.NATIONAL_AVERAGE -> "National average estimate"
    PriceEstimateBasis.FEED -> "From the retailer feed"
    PriceEstimateBasis.NONE -> "No price yet"
}

private fun shortBasisName(basis: PriceEstimateBasis): String = when (basis) {
    PriceEstimateBasis.OWN_PRICE -> "your prices"
    PriceEstimateBasis.NATIONAL_AVERAGE -> "national average"
    PriceEstimateBasis.FEED -> "the retailer feed"
    PriceEstimateBasis.NONE -> "no price"
}

private fun latestObservedDate(estimates: List<PriceEstimate>): String? {
    val latest = estimates.mapNotNull { it.observedAt }
        .mapNotNull { observed ->
            try {
                Instant.parse(observed)
            } catch (e: DateTimeException) {
                null
            }
        }
        .maxOrNull()
    return formatObservedDate(latest?.toString())
}

/** Wording for the list total's basis and age across its item estimates. */
@Suppress("ReturnCount")
fun estimateTotalLabel(estimates: List<PriceEstimate>): String {
    val priced = estimates.filter { it.basis != PriceEstimateBasis.NONE }
    if (priced.isEmpty()) return "No price yet"
    val bases = priced.map { it.basis }.distinct()
    val latestDate = latestObservedDate(priced)
    val basisText = if (bases.size == 1) {
        basisLabel(bases.first())
    } else {
        val names = bases.map { shortBasisName(it) }.joinToString(" and ")
        "Mixed estimate: $names"
    }
    return if (latestDate == null) basisText else "$basisText, $latestDate"
}

/** The short sentence over the list total, saying where its prices came from and how new they are. */
fun estimateSummary(estimates: List<PriceEstimate>): String {
    val priced = estimates.filter { it.basis != PriceEstimateBasis.NONE }
    if (priced.isEmpty()) return "No prices yet"
    val sources = priced.map { it.basis }.distinct().sorted().joinToString(" and ") { basis ->
        when (basis) {
            PriceEstimateBasis.OWN_PRICE -> "your prices"
            PriceEstimateBasis.NATIONAL_AVERAGE -> "national averages"
            PriceEstimateBasis.FEED -> "the retailer feed"
            PriceEstimateBasis.NONE -> "no price"
        }
    }
    val date = latestObservedDate(priced)
    return listOfNotNull("Estimate from $sources", date).joinToString(", ")
}

/**
 * The estimate for what is still to buy: the list's total less the estimates of the ticked items,
 * and nothing once every item is ticked. Matches the iOS app.
 */
fun stillToBuyCents(estimate: GroceryListEstimateResponse, items: List<GroceryItem>): Long {
    if (items.all { it.checked }) return 0L
    val ticked = items.filter { it.checked }.map { it.id }.toSet()
    val inTrolley = estimate.items.filter { it.itemId in ticked }.sumOf { it.estimate.cents }
    return (estimate.totalCents - inTrolley).coerceAtLeast(0L)
}

/** Whether any item on the list has a price, so a total of $0.00 is not read as free. */
fun hasPricedItems(estimate: GroceryListEstimateResponse?): Boolean =
    estimate?.items?.any { it.estimate.basis != PriceEstimateBasis.NONE } == true

/** Unticked items with no price in the estimate or on the item itself. */
fun unpricedItemCount(list: GroceryList, estimate: GroceryListEstimateResponse?): Int {
    val bases = estimate?.items.orEmpty().associate { it.itemId to it.estimate.basis }
    return list.items.count { item ->
        if (item.checked) return@count false
        val basis = bases[item.id] ?: item.estimate?.basis
        basis == null || basis == PriceEstimateBasis.NONE
    }
}

/** Said under the total, so it is not read as the price of the whole list. */
fun unpricedNote(count: Int): String? = when {
    count <= 0 -> null
    count == 1 -> "Not counted: 1 item has no price"
    else -> "Not counted: $count items have no price"
}

/** The line under the list total. */
fun itemsLeftLine(items: List<GroceryItem>, hasEstimate: Boolean): String {
    val left = items.count { !it.checked }
    val count = when (left) {
        0 -> "all ticked off"
        1 -> "1 item left"
        else -> "$left items left"
    }
    return if (hasEstimate) "Estimated total · $count" else count.replaceFirstChar { it.uppercaseChar() }
}

/** Label for a unit price basis. */
fun unitPriceBasisLabel(basis: UnitPriceBasis): String = when (basis) {
    UnitPriceBasis.KG -> "kg"
    UnitPriceBasis.HUNDRED_G -> "100 g"
    UnitPriceBasis.L -> "L"
    UnitPriceBasis.HUNDRED_ML -> "100 mL"
    UnitPriceBasis.EACH -> "each"
}

/** Plain-text version of the list for sharing, copying and pasting. */
fun shareListText(list: GroceryList, estimate: GroceryListEstimateResponse?): String {
    val lines = mutableListOf<String>()
    val retailer = list.retailer
    lines += if (retailer == null) {
        list.title
    } else {
        "${list.title} — ${retailerDisplayName(retailer)}"
    }
    if (estimate != null) {
        val label = estimateTotalLabel(estimate.items.map { it.estimate })
        lines += "Estimated total: ${formatMoney(estimate.totalCents)} ($label)"
        unpricedNote(unpricedItemCount(list, estimate))?.let { lines += it }
    }
    groupByAisle(list.items).forEach { (aisle, items) ->
        lines += ""
        lines += aisleLabel(aisle)
        items.forEach { item ->
            val mark = if (item.checked) "[x]" else "[ ]"
            lines += "$mark ${item.name} — ${formatQuantity(item.quantity, item.unit)}"
        }
    }
    return lines.joinToString("\n")
}
