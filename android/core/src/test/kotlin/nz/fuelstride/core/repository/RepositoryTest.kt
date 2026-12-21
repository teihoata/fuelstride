package nz.fuelstride.core.repository

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import java.io.IOException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import nz.fuelstride.core.local.FuelstrideDatabase
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GroceryItemParams
import nz.fuelstride.core.model.GroceryItemUpdateBody
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.PlannedWorkoutParams
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdateGroceryItemRequest
import nz.fuelstride.core.model.UpdatePlannedWorkoutBody
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.testing.ContractFixtures
import nz.fuelstride.core.testing.ContractSerializers
import nz.fuelstride.core.testing.FakeAuthSession
import nz.fuelstride.core.testing.assertJsonEquivalent
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

private val JsonHeaders = headersOf(HttpHeaders.ContentType, "application/json")
private const val BASE_URL = "https://api.example.test"

private enum class Mode {
    SUCCESS,
    API_ERROR,
    OFFLINE
}

private data class RepoCase(
    val name: String,
    val path: String,
    val responseFixture: String,
    val responseSchema: String,
    val flow: (ApiClient, ResponseCache, Outbox) -> Flow<Loadable<*>>
)

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class RepositoryTest {
    private lateinit var database: FuelstrideDatabase
    private lateinit var cache: ResponseCache
    private lateinit var outbox: Outbox

    private val cases: List<RepoCase> = listOf(
        RepoCase("account", "/v1/me", "get-me.response.json", "MeResponse") { api, cache, outbox ->
            AccountRepository(api, cache, outbox).me()
        },
        RepoCase(
            "training",
            "/v1/plans/active",
            "get-active-plan.response.json",
            "TrainingPlan"
        ) { api, cache, outbox ->
            TrainingRepository(api, cache, outbox).activePlan()
        },
        RepoCase(
            "nutrition",
            "/v1/meal-plans/current",
            "get-current-meal-plan.response.json",
            "MealPlan"
        ) { api, cache, outbox ->
            NutritionRepository(api, cache, outbox).currentMealPlan()
        },
        RepoCase(
            "grocery",
            "/v1/grocery-lists",
            "list-grocery-lists.response.json",
            "GroceryListsResponse"
        ) { api, cache, outbox ->
            GroceryRepository(api, cache, outbox).lists()
        },
        RepoCase(
            "coach",
            "/v1/coach/threads",
            "list-coach-threads.response.json",
            "CoachThreadListResponse"
        ) { api, cache, outbox ->
            CoachRepository(api, cache, outbox).threads()
        },
        RepoCase(
            "connections",
            "/v1/connections",
            "list-connections.response.json",
            "ConnectionListResponse"
        ) { api, cache, outbox ->
            ConnectionsRepository(api, cache, outbox).connections()
        }
    )

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        database = Room.inMemoryDatabaseBuilder(context, FuelstrideDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        cache = ResponseCache(database.responseCacheDao())
        outbox = Outbox(database.outboxDao())
    }

    @After
    fun tearDown() {
        database.close()
    }

    @Test
    fun everyRepositorySuccessEmitsStaleThenFreshAndCaches() = runTest {
        cases.forEach { case ->
            cache.clear()
            outbox.clear()
            val fixtureText = ContractFixtures.text(case.responseFixture)
            var calls = 0
            val engine = MockEngine { request ->
                calls += 1
                assertEquals("Path for ${case.name}", case.path, request.url.encodedPath)
                respond(fixtureText, HttpStatusCode.OK, JsonHeaders)
            }
            val client = HttpClient(engine) { expectSuccess = false }
            try {
                val session = FakeAuthSession("test-access")
                val api = ApiClient(client, BASE_URL, session)
                val emissions = case.flow(api, cache, outbox).toList()
                assertEquals("${case.name} first state", Loadable.Loading, emissions.first())
                val content = emissions.last()
                assertTrue("${case.name} should end fresh, was $content", content is Loadable.Content<*>)
                content as Loadable.Content<*>
                assertTrue("${case.name} should not be stale", !content.isStale)
                assertJsonEquivalent(
                    "${case.name} content",
                    fixtureText,
                    ContractSerializers.encodeJson(case.responseSchema, content.data)
                )
                assertEquals(1, calls)
                assertEquals(0, session.updateCount)
                val cached = database.responseCacheDao().get(cacheKeyFor(case.name))
                assertTrue("${case.name} should write cache", cached != null)
            } finally {
                client.close()
            }
        }
    }

    @Test
    fun everyRepositoryErrorWithoutCacheEmitsApiError() = runTest {
        val errorBody = """{"error":{"code":"validation_error","message":"Bad request"}}"""
        cases.forEach { case ->
            cache.clear()
            outbox.clear()
            val engine = MockEngine {
                respond(errorBody, HttpStatusCode.BadRequest, JsonHeaders)
            }
            val client = HttpClient(engine) { expectSuccess = false }
            try {
                val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
                val emissions = case.flow(api, cache, outbox).toList()
                assertEquals("${case.name} first state", Loadable.Loading, emissions.first())
                val error = emissions.last()
                assertTrue("${case.name} should error, was $error", error is Loadable.Error)
                error as Loadable.Error
                assertEquals(LoadErrorKind.API, error.kind)
                assertEquals(ErrorCode.VALIDATION_ERROR, error.code)
                assertEquals("Bad request", error.message)
                assertEquals("${case.name} emissions", 2, emissions.size)
            } finally {
                client.close()
            }
        }
    }

    @Test
    fun everyRepositoryErrorWithCacheKeepsStaleContent() = runTest {
        cases.forEach { case ->
            cache.clear()
            outbox.clear()
            val fixtureText = ContractFixtures.text(case.responseFixture)
            var mode = Mode.SUCCESS
            val engine = MockEngine {
                when (mode) {
                    Mode.SUCCESS -> respond(fixtureText, HttpStatusCode.OK, JsonHeaders)

                    Mode.API_ERROR -> respond(
                        """{"error":{"code":"internal_error","message":"Server down"}}""",
                        HttpStatusCode.InternalServerError,
                        JsonHeaders
                    )

                    Mode.OFFLINE -> throw IOException("offline")
                }
            }
            val client = HttpClient(engine) { expectSuccess = false }
            try {
                val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
                val firstFresh = case.flow(api, cache, outbox).toList().last() as Loadable.Content<*>
                mode = Mode.API_ERROR
                val errorEmissions = case.flow(api, cache, outbox).toList()
                assertEquals("${case.name} loading", Loadable.Loading, errorEmissions.first())
                val stale = errorEmissions.last()
                assertTrue("${case.name} should keep cached content", stale is Loadable.Content<*>)
                stale as Loadable.Content<*>
                assertTrue("${case.name} cached content should be stale", stale.isStale)
                assertEquals(firstFresh.data, stale.data)
                assertEquals("${case.name} should not emit an error over cache", 2, errorEmissions.size)
            } finally {
                client.close()
            }
        }
    }

    @Test
    fun everyRepositoryOfflineWithoutCacheEmitsOfflineError() = runTest {
        cases.forEach { case ->
            cache.clear()
            outbox.clear()
            val engine = MockEngine { throw IOException("no network") }
            val client = HttpClient(engine) { expectSuccess = false }
            try {
                val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
                val emissions = case.flow(api, cache, outbox).toList()
                assertEquals(Loadable.Loading, emissions.first())
                val error = emissions.last()
                assertTrue("${case.name} should be offline error, was $error", error is Loadable.Error)
                error as Loadable.Error
                assertEquals(Loadable.Error(LoadErrorKind.OFFLINE), error)
            } finally {
                client.close()
            }
        }
    }

    @Test
    fun everyRepositoryOfflineWithCacheServesStaleContent() = runTest {
        cases.forEach { case ->
            cache.clear()
            outbox.clear()
            val fixtureText = ContractFixtures.text(case.responseFixture)
            var offline = false
            val engine = MockEngine {
                if (offline) throw IOException("no network")
                respond(fixtureText, HttpStatusCode.OK, JsonHeaders)
            }
            val client = HttpClient(engine) { expectSuccess = false }
            try {
                val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
                val fresh = case.flow(api, cache, outbox).toList().last() as Loadable.Content<*>
                offline = true
                val emissions = case.flow(api, cache, outbox).toList()
                assertEquals(Loadable.Loading, emissions.first())
                val stale = emissions.last()
                assertTrue("${case.name} should serve stale cache", stale is Loadable.Content<*>)
                stale as Loadable.Content<*>
                assertTrue(stale.isStale)
                assertEquals(fresh.data, stale.data)
            } finally {
                client.close()
            }
        }
    }

    @Test
    fun everyRepositoryRefreshesExpiredTokenAndRetries() = runTest {
        cases.forEach { case ->
            cache.clear()
            outbox.clear()
            val fixtureText = ContractFixtures.text(case.responseFixture)
            var refreshCalls = 0
            var oldTokenCalls = 0
            var newTokenCalls = 0
            val engine = MockEngine { request ->
                when {
                    request.url.encodedPath == "/v1/auth/refresh" -> {
                        refreshCalls += 1
                        respond(
                            """{"accessToken":"new-access","refreshToken":"new-refresh"}""",
                            HttpStatusCode.OK,
                            JsonHeaders
                        )
                    }

                    request.headers[HttpHeaders.Authorization] == "Bearer old-access" -> {
                        oldTokenCalls += 1
                        respond(
                            """{"error":{"code":"unauthorized","message":"Expired"}}""",
                            HttpStatusCode.Unauthorized,
                            JsonHeaders
                        )
                    }

                    request.headers[HttpHeaders.Authorization] == "Bearer new-access" -> {
                        newTokenCalls += 1
                        assertEquals("Path for ${case.name}", case.path, request.url.encodedPath)
                        respond(fixtureText, HttpStatusCode.OK, JsonHeaders)
                    }

                    else -> error("Unexpected request for ${case.name}: ${request.url} ${request.headers}")
                }
            }
            val client = HttpClient(engine) { expectSuccess = false }
            try {
                val session = FakeAuthSession("old-access", "old-refresh")
                val api = ApiClient(client, BASE_URL, session)
                val emissions = case.flow(api, cache, outbox).toList()
                val content = emissions.last()
                assertTrue("${case.name} should refresh and load, was $content", content is Loadable.Content<*>)
                content as Loadable.Content<*>
                assertTrue(!content.isStale)
                assertEquals(1, refreshCalls)
                assertEquals(1, oldTokenCalls)
                assertEquals(1, newTokenCalls)
                assertEquals(1, session.updateCount)
                assertEquals("new-access", session.accessToken())
                assertEquals("new-refresh", session.refreshToken())
            } finally {
                client.close()
            }
        }
    }

    @Test
    fun tickingAGroceryItemOfflineAppliesOptimisticallyAndQueuesOutbox() = runTest {
        val listFixture = ContractFixtures.text("get-grocery-list.response.json")
        val listsFixture = ContractFixtures.text("list-grocery-lists.response.json")
        val list = FuelstrideJson.decodeFromString<GroceryList>(listFixture)
        val lists = FuelstrideJson.decodeFromString<GroceryListsResponse>(listsFixture)
        cache.put("grocery:list:${list.id}", "grocery", list, GroceryList.serializer(), 10L)
        cache.put("grocery:lists::", "grocery", lists, GroceryListsResponse.serializer(), 10L)

        val engine = MockEngine { throw IOException("no network") }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
            val repository = GroceryRepository(api, cache, outbox)
            val listId = list.id
            val itemId = list.items.first().id
            val request = UpdateGroceryItemRequest(
                params = GroceryItemParams(id = listId, itemId = itemId),
                body = GroceryItemUpdateBody(checked = true)
            )
            val result = repository.updateItem(request)
            assertEquals(ApiResult.Offline, result)

            val pending = outbox.pending()
            assertEquals(1, pending.size)
            val entry = pending.first()
            assertEquals("grocery", entry.area)
            assertEquals("update-grocery-item", entry.operation)
            assertEquals("PATCH", entry.method)
            assertEquals("/v1/grocery-lists/$listId/items/$itemId", entry.path)
            assertJsonEquivalent(
                "Outbox body",
                """{"checked":true}""",
                FuelstrideJson.parseToJsonElement(requireNotNull(entry.body))
            )

            val cachedList = requireNotNull(cache.get("grocery:list:$listId", GroceryList.serializer()))
            assertTrue(cachedList.data.items.first { it.id == itemId }.checked)
            val cachedPage = requireNotNull(cache.get("grocery:lists::", GroceryListsResponse.serializer()))
            assertTrue(cachedPage.data.items.first { it.id == listId }.items.first { it.id == itemId }.checked)

            val offlineEmissions = repository.list(listId).toList()
            val stale = offlineEmissions.last() as Loadable.Content<*>
            assertTrue(stale.isStale)
            val staleList = stale.data as GroceryList
            assertTrue(staleList.items.first { it.id == itemId }.checked)
        } finally {
            client.close()
        }
    }

    @Test
    fun completingAPlannedWorkoutOfflineUpdatesCacheAndQueuesOutbox() = runTest {
        val plan = FuelstrideJson.decodeFromString<TrainingPlan>(
            ContractFixtures.text("get-active-plan.response.json")
        )
        val planId = plan.id
        val workoutId = plan.weeks.first().days.first().id
        val completedWorkoutId = "01936c8e-1c2a-7000-8000-000000000003"
        cache.put("training:active-plan", "training", plan, TrainingPlan.serializer(), 10L)
        cache.put("training:plan:$planId", "training", plan, TrainingPlan.serializer(), 10L)

        val engine = MockEngine { throw IOException("no network") }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
            val repository = TrainingRepository(api, cache, outbox)
            val request = UpdatePlannedWorkoutRequest(
                params = PlannedWorkoutParams(id = planId, workoutId = workoutId),
                body = UpdatePlannedWorkoutBody(
                    status = PlannedWorkoutStatus.DONE,
                    completedWorkoutId = completedWorkoutId
                )
            )
            assertEquals(ApiResult.Offline, repository.updatePlannedWorkout(request))

            val pending = outbox.pending()
            assertEquals(1, pending.size)
            assertEquals("training", pending.first().area)
            assertEquals("update-planned-workout", pending.first().operation)
            assertEquals("PATCH", pending.first().method)
            assertEquals("/v1/plans/$planId/workouts/$workoutId", pending.first().path)
            assertJsonEquivalent(
                "Outbox body",
                """{"status":"done","completedWorkoutId":"$completedWorkoutId"}""",
                FuelstrideJson.parseToJsonElement(requireNotNull(pending.first().body))
            )

            val cached = requireNotNull(cache.get("training:active-plan", TrainingPlan.serializer()))
            val updated = cached.data.weeks.first().days.first { it.id == workoutId }
            assertEquals(PlannedWorkoutStatus.DONE, updated.status)
            assertEquals(completedWorkoutId, updated.completedWorkoutId)

            val emissions = repository.activePlan().toList()
            val stale = emissions.last() as Loadable.Content<*>
            assertTrue(stale.isStale)
            val stalePlan = stale.data as TrainingPlan
            assertEquals(
                PlannedWorkoutStatus.DONE,
                stalePlan.weeks.first().days.first { it.id == workoutId }.status
            )
        } finally {
            client.close()
        }
    }

    @Test
    fun accountUpdateOfflineQueuesTheEncodedBody() = runTest {
        val engine = MockEngine { throw IOException("no network") }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
            val repository = AccountRepository(api, cache, outbox)
            val fixture = FuelstrideJson.parseToJsonElement(
                ContractFixtures.text("update-me.request.json")
            ) as JsonObject
            val body = fixture.getValue("body") as JsonObject
            val request = nz.fuelstride.core.model.UpdateMeRequest(
                nz.fuelstride.core.model.UpdateMeBody(
                    displayName = (body.getValue("displayName") as JsonPrimitive).content,
                    energyUnit = nz.fuelstride.core.model.EnergyUnit.KJ
                )
            )
            assertEquals(ApiResult.Offline, repository.updateProfile(request))
            val entry = outbox.pending().single()
            assertEquals("account", entry.area)
            assertEquals("update-me", entry.operation)
            assertEquals("PATCH", entry.method)
            assertEquals("/v1/me", entry.path)
            assertJsonEquivalent(
                "Outbox body",
                fixture.getValue("body"),
                FuelstrideJson.parseToJsonElement(entry.body!!)
            )
        } finally {
            client.close()
        }
    }

    private fun cacheKeyFor(name: String): String = when (name) {
        "account" -> "account:me"
        "training" -> "training:active-plan"
        "nutrition" -> "nutrition:current-meal-plan"
        "grocery" -> "grocery:lists::"
        "coach" -> "coach:threads::"
        "connections" -> "connections:list::"
        else -> error("Unknown case $name")
    }
}
