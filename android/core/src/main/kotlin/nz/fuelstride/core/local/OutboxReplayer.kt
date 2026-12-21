package nz.fuelstride.core.local

import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult

/** What one outbox drain did: how many writes were sent, and why it stopped early. */
public data class OutboxDrainResult(
    public val applied: Int,
    public val remaining: Int,
    public val offline: Boolean = false,
    public val error: ApiResult.Error? = null
) {
    public val isComplete: Boolean get() = remaining == 0 && !offline && error == null
}

/**
 * Replays queued offline writes in order through the API client.
 *
 * A successful entry is removed, so writes are never sent twice. On an API error or when
 * offline the drain stops and leaves the failing entry and everything after it in the queue
 * for the next run.
 */
public class OutboxReplayer(private val outbox: Outbox, private val api: ApiClient) {
    public suspend fun drain(): OutboxDrainResult {
        val pending = outbox.pending()
        var applied = 0
        var stopped: OutboxDrainResult? = null
        var index = 0
        while (index < pending.size && stopped == null) {
            val entry = pending[index]
            outbox.markAttempt(entry.id)
            when (val result = api.replay(entry.method, entry.path, entry.body, entry.idempotencyKey)) {
                is ApiResult.Success -> {
                    outbox.remove(entry.id)
                    applied += 1
                }

                is ApiResult.Offline -> stopped = OutboxDrainResult(
                    applied = applied,
                    remaining = pending.size - applied,
                    offline = true
                )

                is ApiResult.Error -> stopped = OutboxDrainResult(
                    applied = applied,
                    remaining = pending.size - applied,
                    error = result
                )
            }
            index += 1
        }
        return stopped ?: OutboxDrainResult(applied = applied, remaining = 0)
    }
}
