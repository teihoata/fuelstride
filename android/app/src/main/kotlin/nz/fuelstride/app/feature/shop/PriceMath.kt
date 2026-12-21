@file:Suppress("SwallowedException")

package nz.fuelstride.app.feature.shop

import java.math.BigDecimal
import nz.fuelstride.core.model.UnitPriceBasis

private const val GRAMS_PER_KILOGRAM: Double = 1000.0
private const val MILLILITRES_PER_LITRE: Double = 1000.0
private const val SMALL_BASIS_SIZE: Double = 100.0
private val PricePattern: Regex = Regex("^(?:\\d+(?:\\.\\d{1,2})?|\\.\\d{1,2})$")

/** A computed NZ unit price for a pack. */
data class ComputedUnitPrice(val unitPriceCents: Long, val basis: UnitPriceBasis)

private enum class PackDimension { MASS, VOLUME, COUNT }

private data class CanonicalPack(val quantity: Double, val dimension: PackDimension)

private fun parsePack(packSize: Double, packUnit: String): CanonicalPack? {
    if (!packSize.isFinite() || packSize <= 0.0) return null
    val unit = packUnit.trim().lowercase().replace(".", "")
    return when (unit) {
        "g", "gm", "gms", "gram", "grams" -> CanonicalPack(packSize, PackDimension.MASS)

        "kg", "kgs", "kilogram", "kilograms" -> CanonicalPack(packSize * GRAMS_PER_KILOGRAM, PackDimension.MASS)

        "ml", "mls", "millilitre", "millilitres", "milliliter", "milliliters" ->
            CanonicalPack(packSize, PackDimension.VOLUME)

        "l", "lt", "ltr", "litre", "litres", "liter", "liters" ->
            CanonicalPack(packSize * MILLILITRES_PER_LITRE, PackDimension.VOLUME)

        "each", "ea", "item", "items", "unit", "units", "pk", "pack", "packs", "packet", "packets" ->
            CanonicalPack(packSize, PackDimension.COUNT)

        else -> null
    }
}

/**
 * Computes the NZ unit price for a pack the same way as `unitPrice` in
 * `packages/core/src/grocery/pricing.ts`. Returns null for an unsupported pack unit or size.
 */
@Suppress("ReturnCount")
fun computeUnitPrice(priceCents: Long, packSize: Double, packUnit: String): ComputedUnitPrice? {
    if (priceCents < 0) return null
    val pack = parsePack(packSize, packUnit) ?: return null
    val basis: UnitPriceBasis
    val basisSize: Double
    when (pack.dimension) {
        PackDimension.MASS -> if (pack.quantity >= GRAMS_PER_KILOGRAM) {
            basis = UnitPriceBasis.KG
            basisSize = GRAMS_PER_KILOGRAM
        } else {
            basis = UnitPriceBasis.HUNDRED_G
            basisSize = SMALL_BASIS_SIZE
        }

        PackDimension.VOLUME -> if (pack.quantity >= MILLILITRES_PER_LITRE) {
            basis = UnitPriceBasis.L
            basisSize = MILLILITRES_PER_LITRE
        } else {
            basis = UnitPriceBasis.HUNDRED_ML
            basisSize = SMALL_BASIS_SIZE
        }

        PackDimension.COUNT -> {
            basis = UnitPriceBasis.EACH
            basisSize = 1.0
        }
    }
    val unitsPerPack = pack.quantity / basisSize
    val cents = Math.round(priceCents / unitsPerPack)
    return ComputedUnitPrice(unitPriceCents = cents, basis = basis)
}

/**
 * Parses a price typed in NZ dollars, for example `5.49` or `$5`, into whole cents. Returns null
 * when the text is not a dollar amount with at most two decimal places.
 */
fun parsePriceToCents(text: String): Long? {
    val cleaned = text.trim().removePrefix("$").trim()
    if (!PricePattern.matches(cleaned)) return null
    return try {
        BigDecimal(cleaned).movePointRight(2).longValueExact()
    } catch (e: ArithmeticException) {
        null
    }
}

/** Parses a positive or zero quantity typed by hand. */
fun parseQuantity(text: String): Double? {
    val value = text.trim().toDoubleOrNull() ?: return null
    return if (value.isFinite() && value >= 0.0) value else null
}
