package nz.fuelstride.core.model

import kotlinx.serialization.json.Json

/**
 * The JSON configuration used for every contract payload.
 *
 * Unknown fields and missing required fields are rejected so a contract change fails the
 * fixture tests rather than being silently dropped. Optional fields with a null default are
 * omitted when encoding, while required nullable fields (such as a connection's attribution)
 * are encoded as `null`.
 */
public val FuelstrideJson: Json = Json {
    ignoreUnknownKeys = false
    isLenient = false
    encodeDefaults = false
    explicitNulls = true
    allowStructuredMapKeys = false
    allowSpecialFloatingPointValues = false
}
