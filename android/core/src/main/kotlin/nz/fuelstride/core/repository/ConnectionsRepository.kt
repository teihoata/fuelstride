package nz.fuelstride.core.repository

import kotlinx.coroutines.flow.Flow
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.ConnectionStartResponse
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.DeleteConnectionRequest
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.ListConnectionsRequest
import nz.fuelstride.core.model.PaginationQuery
import nz.fuelstride.core.model.ProviderParams
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.StartConnectionRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult

/** Optional cloud provider connections. */
public class ConnectionsRepository(
    private val api: ApiClient,
    private val cache: ResponseCache,
    private val outbox: Outbox,
    private val clock: () -> Long = System::currentTimeMillis
) {
    public fun connections(query: PaginationQuery = PaginationQuery()): Flow<Loadable<ConnectionListResponse>> =
        CachedRead(
            cache = cache,
            cacheKey = "connections:list:${query.cursor ?: ""}:${query.limit ?: ""}",
            area = AREA,
            serializer = ConnectionListResponse.serializer(),
            clock = clock,
            fetch = { api.listConnections(ListConnectionsRequest(query)) }
        ).observe()

    public suspend fun start(provider: SourceId): ApiResult<ConnectionStartResponse> =
        api.startConnection(StartConnectionRequest(ProviderParams(provider)))

    public suspend fun disconnect(provider: SourceId): ApiResult<Unit> {
        val result = api.deleteConnection(DeleteConnectionRequest(ProviderParams(provider)))
        when (result) {
            is ApiResult.Success -> markDisconnected(provider)

            is ApiResult.Offline -> {
                markDisconnected(provider)
                outbox.enqueue(
                    area = AREA,
                    operation = "delete-connection",
                    method = "DELETE",
                    path = "/v1/connections/${provider.wire()}"
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    private suspend fun markDisconnected(provider: SourceId) {
        val key = "connections:list::"
        val cached = cache.get(key, ConnectionListResponse.serializer()) ?: return
        val updated = cached.data.copy(
            items = cached.data.items.map { connection ->
                if (connection.provider == provider) {
                    connection.copy(status = ConnectionStatus.DISCONNECTED)
                } else {
                    connection
                }
            }
        )
        cache.put(key, AREA, updated, ConnectionListResponse.serializer(), clock())
    }

    private fun SourceId.wire(): String = FuelstrideJson.encodeToString(SourceId.serializer(), this).trim('"')

    private companion object {
        private const val AREA = "connections"
    }
}
