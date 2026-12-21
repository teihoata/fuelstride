@file:Suppress("MagicNumber", "ComplexCondition")

package nz.fuelstride.core.health

import java.security.SecureRandom
import java.util.Locale

/**
 * Generates UUID version 7 identifiers: a 48-bit Unix millisecond timestamp followed by random
 * bits. Contract models require UUID v7 (`packages/core/src/schemas/primitives.ts`).
 */
public object UuidV7 {
    private val random: SecureRandom = SecureRandom()
    private const val RANDOM_BYTES: Int = 10
    private const val TIMESTAMP_MASK: Long = 0xFFFFFFFFFFFFL
    private const val BYTE_MASK: Long = 0xFFL
    private const val VERSION_7: Long = 0x7000L
    private const val RANDOM_12_MASK: Long = 0x0FL
    private const val VARIANT_MASK: Int = 0x3F
    private const val VARIANT_BITS: Int = 0x80
    private const val BYTE_SHIFT: Int = 8

    public fun generate(timestampMillis: Long = System.currentTimeMillis()): String {
        val bytes = ByteArray(RANDOM_BYTES)
        random.nextBytes(bytes)

        val timestamp = timestampMillis and TIMESTAMP_MASK
        val randomA = ((bytes[0].toLong() and RANDOM_12_MASK) shl BYTE_SHIFT) or (bytes[1].toLong() and BYTE_MASK)
        val msb = (timestamp shl 16) or VERSION_7 or randomA

        var lsb = ((VARIANT_BITS or (bytes[2].toInt() and VARIANT_MASK)).toLong()) shl 56
        for (index in 3 until RANDOM_BYTES) {
            lsb = lsb or ((bytes[index].toLong() and BYTE_MASK) shl ((RANDOM_BYTES - 1 - index) * 8))
        }
        return format(msb, lsb)
    }

    private fun format(msb: Long, lsb: Long): String {
        val hex = String.format(Locale.ROOT, "%016x%016x", msb, lsb)
        return buildString {
            hex.forEachIndexed { index, character ->
                if (index == 8 || index == 12 || index == 16 || index == 20) append('-')
                append(character)
            }
        }
    }
}
