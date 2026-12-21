@file:Suppress("SwallowedException")

package nz.fuelstride.core.sync

import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import nz.fuelstride.core.local.SyncCursorStore
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.IngestRecordKind

@Serializable
internal data class HealthRecordIndexEntry(val kind: IngestRecordKind, val sourceRecordIds: List<String>)

@Serializable
internal data class HealthRecordIndexDocument(val entries: Map<String, HealthRecordIndexEntry> = emptyMap())

/**
 * Remembers which ingest kind and source record IDs came from each Health Connect record so a
 * later `DeletionChange` can be sent to the server with the right kind and synthetic sample IDs.
 */
internal class HealthRecordIndex(private val cursorStore: SyncCursorStore) {
    suspend fun load(): MutableMap<String, HealthRecordIndexEntry> {
        val raw = cursorStore.get(INDEX_KEY) ?: return linkedMapOf()
        return try {
            FuelstrideJson.decodeFromString(HealthRecordIndexDocument.serializer(), raw)
                .entries
                .toMutableMap()
        } catch (e: SerializationException) {
            linkedMapOf()
        } catch (e: IllegalArgumentException) {
            linkedMapOf()
        }
    }

    suspend fun save(entries: Map<String, HealthRecordIndexEntry>) {
        val document = HealthRecordIndexDocument(entries = entries)
        cursorStore.set(INDEX_KEY, FuelstrideJson.encodeToString(HealthRecordIndexDocument.serializer(), document))
    }

    suspend fun clear() {
        cursorStore.clear(INDEX_KEY)
    }

    companion object {
        const val INDEX_KEY: String = "health_connect_index"
    }
}
