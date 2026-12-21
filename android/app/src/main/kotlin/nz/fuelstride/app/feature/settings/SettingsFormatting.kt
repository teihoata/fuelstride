@file:Suppress("CyclomaticComplexMethod", "MagicNumber", "ReturnCount", "SwallowedException", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import java.io.ByteArrayOutputStream
import java.net.URI
import java.net.URISyntaxException
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import nz.fuelstride.core.model.AccessTokenScope
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.ImportFormat
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.design.GeneratedTokens

internal const val MAX_IMPORT_BYTES: Int = 25 * 1024 * 1024

private val SyncFormatter: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")
    .withZone(ZoneId.of("Pacific/Auckland"))
private val DateFormatter: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy")
    .withZone(ZoneId.of("Pacific/Auckland"))

internal data class ConnectionCallback(val provider: SourceId?, val providerWire: String?, val success: Boolean)

internal data class ImportValidation(val format: ImportFormat?, val error: String?)

internal data class ScopeOption(val scope: AccessTokenScope, val label: String, val description: String)

internal val AccessTokenScopeOptions: List<ScopeOption> = listOf(
    ScopeOption(AccessTokenScope.READ_TRAINING, "Training", "Workouts, plans and training summary"),
    ScopeOption(AccessTokenScope.READ_RECOVERY, "Recovery", "Sleep, HRV, resting heart rate and readiness"),
    ScopeOption(AccessTokenScope.READ_NUTRITION, "Nutrition", "Nutrition targets and meal plans"),
    ScopeOption(AccessTokenScope.READ_GROCERY, "Groceries", "Grocery lists and pantry")
)

internal val CloudProviderOrder: List<SourceId> = listOf(
    SourceId.OURA,
    SourceId.WHOOP,
    SourceId.POLAR,
    SourceId.WITHINGS,
    SourceId.GOOGLE_HEALTH,
    SourceId.GARMIN,
    SourceId.STRAVA
)

internal val ConsentCloudSources: List<SourceId> = listOf(
    SourceId.OURA,
    SourceId.WHOOP,
    SourceId.POLAR,
    SourceId.WITHINGS,
    SourceId.GOOGLE_HEALTH,
    SourceId.GARMIN
)

internal fun settingsSourceLabel(source: SourceId): String = when (source) {
    SourceId.APPLE_HEALTH -> "Apple Health"
    SourceId.HEALTH_CONNECT -> "Health Connect"
    SourceId.STRAVA -> "Strava"
    SourceId.GARMIN -> "Garmin"
    SourceId.OURA -> "Oura"
    SourceId.WHOOP -> "WHOOP"
    SourceId.POLAR -> "Polar"
    SourceId.WITHINGS -> "Withings"
    SourceId.GOOGLE_HEALTH -> "Google Health"
    SourceId.FILE_IMPORT -> "File import"
    SourceId.MANUAL -> "Manual"
}

internal fun settingsSourcePolicyNote(source: SourceId): String = when (source) {
    SourceId.STRAVA -> "Shown to you only, never used by AI, kept 7 days."

    SourceId.GARMIN ->
        "Used by AI only when you allow it. Never shared with other AI agents. Kept until you delete it."

    SourceId.HEALTH_CONNECT, SourceId.APPLE_HEALTH, SourceId.FILE_IMPORT, SourceId.MANUAL ->
        "Used by AI only when you allow it. Shared with your agents only when you allow it. " +
            "Kept until you delete it."

    SourceId.OURA, SourceId.WHOOP, SourceId.POLAR, SourceId.WITHINGS, SourceId.GOOGLE_HEALTH ->
        "Used by AI only when you allow it. Shared with your agents only when you allow it. " +
            "Kept until you delete it."
}

internal fun sourceWire(source: SourceId): String = when (source) {
    SourceId.APPLE_HEALTH -> "apple_health"
    SourceId.HEALTH_CONNECT -> "health_connect"
    SourceId.STRAVA -> "strava"
    SourceId.GARMIN -> "garmin"
    SourceId.OURA -> "oura"
    SourceId.WHOOP -> "whoop"
    SourceId.POLAR -> "polar"
    SourceId.WITHINGS -> "withings"
    SourceId.GOOGLE_HEALTH -> "google_health"
    SourceId.FILE_IMPORT -> "file_import"
    SourceId.MANUAL -> "manual"
}

internal fun sourceFromWire(wire: String): SourceId? =
    SourceId.entries.firstOrNull { source -> sourceWire(source) == wire.trim().lowercase() }

internal fun parseConnectionCallback(raw: String?): ConnectionCallback? {
    if (raw.isNullOrBlank()) return null
    val uri = try {
        URI(raw)
    } catch (e: URISyntaxException) {
        return null
    }
    if (!uri.scheme.equals("fuelstride", ignoreCase = true)) return null
    if (!uri.host.equals("connections", ignoreCase = true)) return null
    if (uri.path?.trimEnd('/') != "/callback") return null
    val params = parseQuery(uri.rawQuery)
    val providerWire = params["provider"]?.takeIf { it.isNotBlank() }
    val status = params["status"]?.lowercase()
    val error = params["error"]
    val success = status in setOf("success", "connected", "ok", "true") && error.isNullOrBlank()
    return ConnectionCallback(
        provider = providerWire?.let(::sourceFromWire),
        providerWire = providerWire,
        success = success
    )
}

private fun parseQuery(rawQuery: String?): Map<String, String> {
    if (rawQuery.isNullOrBlank()) return emptyMap()
    return rawQuery.split('&').mapNotNull { pair ->
        if (pair.isEmpty()) return@mapNotNull null
        val name = pair.substringBefore('=').let(::decode)
        val value = if ('=' in pair) pair.substringAfter('=').let(::decode) else ""
        name to value
    }.toMap()
}

private fun decode(value: String): String {
    if ('%' !in value && '+' !in value && value.all { it.code < ASCII_LIMIT }) return value
    val bytes = ByteArrayOutputStream()
    var index = 0
    while (index < value.length) {
        val char = value[index]
        when {
            char == '+' -> {
                bytes.write(' '.code)
                index += 1
            }

            char == '%' && index + 2 < value.length -> {
                val byte = value.substring(index + 1, index + 3).toIntOrNull(HEX_RADIX)
                if (byte != null) {
                    bytes.write(byte)
                    index += 3
                } else {
                    bytes.write(char.code)
                    index += 1
                }
            }

            else -> {
                val encoded = char.toString().toByteArray(Charsets.UTF_8)
                bytes.write(encoded, 0, encoded.size)
                index += 1
            }
        }
    }
    return String(bytes.toByteArray(), Charsets.UTF_8)
}

private const val ASCII_LIMIT: Int = 128
private const val HEX_RADIX: Int = 16

internal fun validateImport(filename: String, content: ByteArray): ImportValidation {
    val format = importFormatFor(filename)
    val error = when {
        format == null -> "Choose a FIT, GPX or TCX file."
        content.isEmpty() -> "That file is empty."
        content.size > MAX_IMPORT_BYTES -> "Files must be 25 MB or smaller."
        else -> null
    }
    return ImportValidation(format = if (error == null) format else null, error = error)
}

internal fun importFormatFor(filename: String): ImportFormat? =
    when (filename.substringAfterLast('.', "").lowercase()) {
        "fit" -> ImportFormat.FIT
        "gpx" -> ImportFormat.GPX
        "tcx" -> ImportFormat.TCX
        else -> null
    }

internal fun settingsFailureMessage(
    result: ApiResult<*>,
    fallback: String = "Something went wrong. Try again."
): String = when (result) {
    is ApiResult.Offline -> "You're offline. Check your connection and try again."

    is ApiResult.Error -> when (result.code) {
        ErrorCode.UNAUTHORIZED -> "Your session has ended. Sign in again."
        ErrorCode.VALIDATION_ERROR -> "Check the details and try again."
        ErrorCode.RATE_LIMITED -> "Too many tries. Wait a minute, then try again."
        ErrorCode.CONSENT_REQUIRED -> "Turn on AI features first."
        ErrorCode.NOT_FOUND -> "That's no longer available."
        ErrorCode.FORBIDDEN -> "You don't have access to that."
        ErrorCode.PAYLOAD_TOO_LARGE -> "That file is too large."
        ErrorCode.UNSUPPORTED_MEDIA_TYPE -> "That file type isn't supported."
        ErrorCode.FEATURE_UNAVAILABLE -> "This feature isn't switched on yet."
        ErrorCode.CONFLICT -> "Something changed elsewhere. Try again."
        ErrorCode.UPSTREAM_ERROR -> "The provider didn't respond. Try again."
        ErrorCode.INTERNAL_ERROR -> fallback
    }

    is ApiResult.Success -> ""
}

internal fun formatLastSync(iso: String?): String {
    if (iso.isNullOrBlank()) return "Not synced yet"
    return try {
        "Last synced ${SyncFormatter.format(Instant.parse(iso))}"
    } catch (e: java.time.format.DateTimeParseException) {
        "Not synced yet"
    }
}

internal fun formatLastSync(millis: Long?): String {
    if (millis == null) return "Not synced yet"
    return "Last synced ${SyncFormatter.format(Instant.ofEpochMilli(millis))}"
}

internal fun formatTokenDate(iso: String): String = try {
    DateFormatter.format(Instant.parse(iso))
} catch (e: java.time.format.DateTimeParseException) {
    iso.take(10)
}

internal fun formatTokenLastUsed(iso: String?): String =
    if (iso.isNullOrBlank()) "Never used" else "Last used ${formatTokenDate(iso)}"

internal fun GeneratedTokens.Seed.label(): String = when (this) {
    GeneratedTokens.Seed.BRAND -> "Brand green"
    GeneratedTokens.Seed.EMBER -> "Ember"
    GeneratedTokens.Seed.OCEAN -> "Ocean"
    GeneratedTokens.Seed.VIOLET -> "Violet"
    GeneratedTokens.Seed.ROSE -> "Rose"
    GeneratedTokens.Seed.GOLD -> "Gold"
}

internal fun scopeTitle(scope: AccessTokenScope): String = when (scope) {
    AccessTokenScope.READ_TRAINING -> "Training (read:training)"
    AccessTokenScope.READ_RECOVERY -> "Recovery (read:recovery)"
    AccessTokenScope.READ_NUTRITION -> "Nutrition (read:nutrition)"
    AccessTokenScope.READ_GROCERY -> "Groceries (read:grocery)"
}

internal fun scopeLabel(scope: AccessTokenScope): String =
    AccessTokenScopeOptions.firstOrNull { it.scope == scope }?.label ?: scopeTitle(scope)
