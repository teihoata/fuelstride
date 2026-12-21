package nz.fuelstride.core.local

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.builtins.serializer
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.MeResponse
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class LocalStoreTest {
    private lateinit var database: FuelstrideDatabase
    private lateinit var cache: ResponseCache
    private lateinit var outbox: Outbox
    private lateinit var syncCursors: SyncCursorStore
    private var nextId: Int = 0

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        database = Room.inMemoryDatabaseBuilder(context, FuelstrideDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        cache = ResponseCache(database.responseCacheDao())
        outbox = Outbox(database.outboxDao(), clock = { 1_000L }, idGenerator = { "entry-${++nextId}" })
        syncCursors = SyncCursorStore(database.syncCursorDao(), clock = { 2_000L })
    }

    @After
    fun tearDown() {
        database.close()
    }

    @Test
    fun cachesResponsesWithFetchTime() = runTest {
        val me = FuelstrideJson.decodeFromString<MeResponse>(
            javaClass.getResourceAsStream("/fixtures/get-me.response.json")!!.bufferedReader().readText()
        )
        cache.put("account:me", "account", me, MeResponse.serializer(), fetchedAt = 123_456L)

        val cached = cache.get("account:me", MeResponse.serializer())
        assertNotNull(cached)
        assertEquals(me, cached?.data)
        assertEquals(123_456L, cached?.fetchedAt)

        val observed = cache.observe("account:me", MeResponse.serializer()).first()
        assertEquals(me, observed?.data)

        cache.delete("account:me")
        assertNull(cache.get("account:me", MeResponse.serializer()))
    }

    @Test
    fun corruptedCacheEntryIsIgnored() = runTest {
        database.responseCacheDao().upsert(
            CachedResponseEntity(
                cacheKey = "account:me",
                area = "account",
                payload = "{not valid json",
                fetchedAt = 10L
            )
        )
        assertNull(cache.get("account:me", MeResponse.serializer()))
    }

    @Test
    fun clearAreaRemovesOnlyThatArea() = runTest {
        cache.put("account:me", "account", "a", String.serializer(), 1L)
        cache.put("training:active-plan", "training", "t", String.serializer(), 2L)
        cache.clearArea("account")
        assertNull(cache.get("account:me", String.serializer()))
        assertNotNull(cache.get("training:active-plan", String.serializer()))
    }

    @Test
    fun outboxQueuesWritesInOrderAndTracksAttempts() = runTest {
        val first = outbox.enqueue(
            area = "grocery",
            operation = "update-grocery-item",
            method = "PATCH",
            path = "/v1/grocery-lists/list-1/items/item-1",
            body = "{\"checked\":true}",
            idempotencyKey = "key-1"
        )
        assertEquals(1_000L, first.createdAt)
        assertEquals(0, first.attempts)

        val second = outbox.enqueue(
            area = "training",
            operation = "update-planned-workout",
            method = "PATCH",
            path = "/v1/plans/plan-1/workouts/workout-1",
            body = "{\"status\":\"done\"}"
        )
        val pending = outbox.pending()
        assertEquals(2, pending.size)
        assertEquals("update-grocery-item", pending.first().operation)
        assertEquals("key-1", pending.first().idempotencyKey)

        outbox.markAttempt(first.id)
        assertEquals(1, outbox.pending().first().attempts)
        outbox.remove(first.id)
        assertEquals(listOf("update-planned-workout"), outbox.pending().map { it.operation })

        val observed = outbox.observePending().first()
        assertEquals(listOf(second.id), observed.map { it.id })
    }

    @Test
    fun syncCursorStoresAndClearsPerArea() = runTest {
        assertNull(syncCursors.get("health_connect"))
        syncCursors.set("health_connect", "changes-token-1")
        assertEquals("changes-token-1", syncCursors.get("health_connect"))
        assertEquals("changes-token-1", syncCursors.observe("health_connect").first())
        assertEquals(2_000L, database.syncCursorDao().get("health_connect")?.updatedAt)

        syncCursors.set("health_connect", "changes-token-2")
        assertEquals("changes-token-2", syncCursors.get("health_connect"))
        syncCursors.clear("health_connect")
        assertNull(syncCursors.get("health_connect"))
        assertTrue(syncCursors.observe("health_connect").first() == null)
    }
}
