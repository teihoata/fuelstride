package nz.fuelstride.core.repository

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import java.io.IOException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.local.FuelstrideDatabase
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.OutboxReplayer
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.model.AcceptProposalRequest
import nz.fuelstride.core.model.CoachThreadCreateBody
import nz.fuelstride.core.model.CoachThreadListResponse
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.CreateCoachThreadRequest
import nz.fuelstride.core.model.CreateGroceryListRequest
import nz.fuelstride.core.model.CreatePantryItemRequest
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GroceryItemParams
import nz.fuelstride.core.model.GroceryItemUpdateBody
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListCreateBody
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.MealPlanParams
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.PantryListResponse
import nz.fuelstride.core.model.PlannedWorkoutParams
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalParams
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.model.RejectProposalBody
import nz.fuelstride.core.model.RejectProposalRequest
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.model.UpdateConsentRequest
import nz.fuelstride.core.model.UpdateGroceryItemRequest
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.model.UpdateMeRequest
import nz.fuelstride.core.model.UpdateMealPlanBody
import nz.fuelstride.core.model.UpdateMealPlanRequest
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
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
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
@Suppress("LargeClass")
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
            "weekly-review",
            "/v1/insights/weekly-review",
            "get-weekly-review.response.json",
            "WeeklyReview"
        ) { api, cache, outbox ->
            TrainingRepository(api, cache, outbox).weeklyReview()
        },
        RepoCase("refuel", "/v1/nutrition/refuel", "get-refuel.response.json", "RefuelGuidance") {
                api,
                cache,
                outbox
            ->
            NutritionRepository(api, cache, outbox).refuel()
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
    fun notFoundRemovesTheSavedValue() = runTest {
        cases.forEach { case ->
            cache.clear()
            outbox.clear()
            val fixtureText = ContractFixtures.text(case.responseFixture)
            var gone = false
            val engine = MockEngine {
                if (gone) {
                    respond(
                        """{"error":{"code":"not_found","message":"Gone"}}""",
                        HttpStatusCode.NotFound,
                        JsonHeaders
                    )
                } else {
                    respond(fixtureText, HttpStatusCode.OK, JsonHeaders)
                }
            }
            val client = HttpClient(engine) { expectSuccess = false }
            try {
                val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
                case.flow(api, cache, outbox).toList()
                gone = true
                assertEquals(case.name, Loadable.Empty, case.flow(api, cache, outbox).toList().last())
                val after = case.flow(api, cache, outbox).toList()
                assertEquals("${case.name} saved value should be gone", listOf(Loadable.Loading, Loadable.Empty), after)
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
                assertTrue("${case.name} should say the refresh failed", stale.refreshFailed)
                assertEquals("${case.name} should not emit an error over cache", 3, errorEmissions.size)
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
                body = GroceryItemUpdateBody(version = list.items.first().version, checked = true)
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
                """{"checked":true,"version":1}""",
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
    fun stoppingAPlanDropsEverythingSavedAboutIt() = runTest {
        val plan = FuelstrideJson.decodeFromString<TrainingPlan>(
            ContractFixtures.text("get-active-plan.response.json")
        )
        val planKey = "training:plan:${plan.id}"
        val saved = listOf("training:active-plan", planKey, "nutrition:targets:a", "coach:proposals:b")
        (saved + "nutrition:recipes:c").forEach { cache.put(it, "any", plan, TrainingPlan.serializer(), 10L) }

        val offline = HttpClient(MockEngine { throw IOException("no network") }) { expectSuccess = false }
        val online = HttpClient(
            MockEngine {
                respond(
                    content = """{"ok":true}""",
                    headers = headersOf(HttpHeaders.ContentType, "application/json")
                )
            }
        ) { expectSuccess = false }
        try {
            val session = FakeAuthSession("test-access")
            val refused = TrainingRepository(ApiClient(offline, BASE_URL, session), cache, outbox)
            assertEquals(ApiResult.Offline, refused.stopPlan(plan.id))
            assertEquals(ApiResult.Offline, refused.movePlannedWorkout(plan.id, plan.id, "2026-12-24"))
            saved.forEach { assertNotNull(cache.get(it, TrainingPlan.serializer())) }
            assertTrue(outbox.pending().isEmpty())

            val repository = TrainingRepository(ApiClient(online, BASE_URL, session), cache, outbox)
            assertTrue(repository.stopPlan(plan.id) is ApiResult.Success)
            saved.forEach { assertNull(cache.get(it, TrainingPlan.serializer())) }
            assertNotNull(cache.get("nutrition:recipes:c", TrainingPlan.serializer()))
        } finally {
            offline.close()
            online.close()
        }
    }

    @Test
    fun offlineAccountWritesPatchCachedProfileAndConsent() = runTest {
        val me = FuelstrideJson.decodeFromString<MeResponse>(ContractFixtures.text("get-me.response.json"))
        val consent = FuelstrideJson.decodeFromString<Consent>(ContractFixtures.text("get-consent.response.json"))
        cache.put("account:me", "account", me, MeResponse.serializer(), 1L)
        cache.put("account:consent", "account", consent, Consent.serializer(), 1L)
        val engine = MockEngine { throw IOException("no network") }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
            val repository = AccountRepository(api, cache, outbox)
            val profileRequest = UpdateMeRequest(
                UpdateMeBody(displayName = "New Name", energyUnit = EnergyUnit.KCAL)
            )
            assertEquals(ApiResult.Offline, repository.updateProfile(profileRequest))
            val consentRequest = UpdateConsentRequest(
                UpdateConsentBody(aiProcessing = false, aiSources = listOf(SourceId.MANUAL))
            )
            assertEquals(ApiResult.Offline, repository.updateConsent(consentRequest))

            val updatedMe = requireNotNull(cache.get("account:me", MeResponse.serializer())).data
            assertEquals("New Name", updatedMe.profile.displayName)
            assertEquals(EnergyUnit.KCAL, updatedMe.profile.energyUnit)
            val updatedConsent = requireNotNull(cache.get("account:consent", Consent.serializer())).data
            assertTrue(!updatedConsent.aiProcessing)
            assertEquals(listOf(SourceId.MANUAL), updatedConsent.aiSources)

            val meEmissions = repository.me().toList()
            val staleMe = meEmissions.last() as Loadable.Content<*>
            assertTrue(staleMe.isStale)
            assertEquals("New Name", (staleMe.data as MeResponse).profile.displayName)

            val pending = outbox.pending()
            assertEquals(2, pending.size)
            assertEquals(setOf("update-me", "update-consent"), pending.map { it.operation }.toSet())
            assertJsonEquivalent(
                "Outbox body",
                """{"displayName":"New Name","energyUnit":"kcal"}""",
                FuelstrideJson.parseToJsonElement(
                    requireNotNull(pending.first { it.operation == "update-me" }.body)
                )
            )
        } finally {
            client.close()
        }
    }

    @Test
    fun offlineChangeToNextWeekLeavesTheSavedCurrentWeekAlone() = runTest {
        val current = FuelstrideJson.decodeFromString<MealPlan>(
            ContractFixtures.text("get-current-meal-plan.response.json")
        )
        val next = FuelstrideJson.decodeFromString<MealPlan>(
            ContractFixtures.text("get-next-meal-plan.response.json")
        )
        cache.put("nutrition:current-meal-plan", "nutrition", current, MealPlan.serializer(), 1L)
        cache.put("nutrition:next-meal-plan", "nutrition", next, MealPlan.serializer(), 1L)
        val engine = MockEngine { throw IOException("no network") }
        val client = HttpClient(engine) { expectSuccess = false }
        val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
        val repository = NutritionRepository(api, cache, outbox)

        val meal = next.days.first().meals.first()
        repository.updateMeal(
            UpdateMealPlanRequest(
                params = MealPlanParams(next.id),
                body = UpdateMealPlanBody(date = next.days.first().date, slot = meal.slot, servings = 3.0)
            )
        )

        val saved = cache.get("nutrition:next-meal-plan", MealPlan.serializer())?.data
        assertEquals(3.0, saved?.days?.first()?.meals?.first()?.servings)
        assertEquals(current, cache.get("nutrition:current-meal-plan", MealPlan.serializer())?.data)
        client.close()
    }

    @Test
    fun offlineNutritionMealUpdatePatchesCachedMealPlan() = runTest {
        val plan = FuelstrideJson.decodeFromString<MealPlan>(
            ContractFixtures.text("get-current-meal-plan.response.json")
        )
        cache.put("nutrition:current-meal-plan", "nutrition", plan, MealPlan.serializer(), 1L)
        val engine = MockEngine { throw IOException("no network") }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
            val repository = NutritionRepository(api, cache, outbox)
            val recipeId = "01936c8e-1c2a-7000-8000-000000000008"
            val request = UpdateMealPlanRequest(
                params = MealPlanParams(plan.id),
                body = UpdateMealPlanBody(
                    date = "2026-12-21",
                    slot = MealSlot.DINNER,
                    recipeId = recipeId,
                    servings = 1.0
                )
            )
            assertEquals(ApiResult.Offline, repository.updateMeal(request))

            val cached = requireNotNull(cache.get("nutrition:current-meal-plan", MealPlan.serializer())).data
            val dinner = cached.days.first { it.date == "2026-12-21" }.meals.first { it.slot == MealSlot.DINNER }
            assertEquals(recipeId, dinner.recipeId)
            assertEquals(1, outbox.pending().size)
            assertEquals("update-meal-plan", outbox.pending().single().operation)

            val emissions = repository.currentMealPlan().toList()
            val stale = emissions.last() as Loadable.Content<*>
            assertTrue(stale.isStale)
            val stalePlan = stale.data as MealPlan
            assertEquals(
                recipeId,
                stalePlan.days.first().meals.first { it.slot == MealSlot.DINNER }.recipeId
            )
        } finally {
            client.close()
        }
    }

    @Test
    fun offlineGroceryCreatesAddLocalRecordsToCache() = runTest {
        val me = FuelstrideJson.decodeFromString<MeResponse>(ContractFixtures.text("get-me.response.json"))
        val pantry = FuelstrideJson.decodeFromString<PantryListResponse>(
            ContractFixtures.text("list-pantry.response.json")
        )
        val lists = FuelstrideJson.decodeFromString<GroceryListsResponse>(
            ContractFixtures.text("list-grocery-lists.response.json")
        )
        cache.put("account:me", "account", me, MeResponse.serializer(), 1L)
        cache.put("grocery:pantry::", "grocery", pantry, PantryListResponse.serializer(), 1L)
        cache.put("grocery:lists::", "grocery", lists, GroceryListsResponse.serializer(), 1L)
        val engine = MockEngine { throw IOException("no network") }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
            val repository = GroceryRepository(api, cache, outbox, idGenerator = { "local-1" })
            val pantryRequest = CreatePantryItemRequest(
                PantryItemCreateBody(
                    name = "Chia seeds",
                    quantity = 250.0,
                    unit = QuantityUnit.G,
                    expiresOn = "2027-06-01"
                )
            )
            assertEquals(ApiResult.Offline, repository.createPantryItem(pantryRequest))
            val listRequest = CreateGroceryListRequest(
                GroceryListCreateBody(title = "Birthday shop", retailer = Retailer.NEW_WORLD)
            )
            assertEquals(ApiResult.Offline, repository.createList(listRequest))

            val cachedPantry = requireNotNull(
                cache.get("grocery:pantry::", PantryListResponse.serializer())
            ).data
            val addedPantryItem = cachedPantry.items.first { it.name == "Chia seeds" }
            assertEquals("local-1", addedPantryItem.id)
            assertEquals(me.user.id, addedPantryItem.userId)
            val cachedLists = requireNotNull(
                cache.get("grocery:lists::", GroceryListsResponse.serializer())
            ).data
            val addedList = cachedLists.items.first { it.title == "Birthday shop" }
            assertEquals(me.user.id, addedList.userId)
            assertEquals(
                setOf("create-pantry-item", "create-grocery-list"),
                outbox.pending().map {
                    it.operation
                }.toSet()
            )

            val pantryEmissions = repository.pantry().toList()
            val stalePantry = pantryEmissions.last() as Loadable.Content<*>
            assertTrue(stalePantry.isStale)
            assertTrue((stalePantry.data as PantryListResponse).items.any { it.name == "Chia seeds" })
        } finally {
            client.close()
        }
    }

    @Test
    fun offlineCoachWritesPatchThreadsAndProposals() = runTest {
        val me = FuelstrideJson.decodeFromString<MeResponse>(ContractFixtures.text("get-me.response.json"))
        val threads = FuelstrideJson.decodeFromString<CoachThreadListResponse>(
            ContractFixtures.text("list-coach-threads.response.json")
        )
        val proposals = FuelstrideJson.decodeFromString<ProposalListResponse>(
            ContractFixtures.text("list-proposals.response.json")
        )
        val proposalId = proposals.items.first().id
        cache.put("account:me", "account", me, MeResponse.serializer(), 1L)
        cache.put("coach:threads::", "coach", threads, CoachThreadListResponse.serializer(), 1L)
        cache.put("coach:proposals::::", "coach", proposals, ProposalListResponse.serializer(), 1L)
        val engine = MockEngine { throw IOException("no network") }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
            val repository = CoachRepository(api, cache, outbox, idGenerator = { "thread-local" })
            val createRequest = CreateCoachThreadRequest(CoachThreadCreateBody("New thread"))
            assertEquals(ApiResult.Offline, repository.createThread(createRequest))
            assertEquals(
                ApiResult.Offline,
                repository.acceptProposal(AcceptProposalRequest(ProposalParams(proposalId)))
            )
            val cachedThreads = requireNotNull(
                cache.get("coach:threads::", CoachThreadListResponse.serializer())
            ).data
            val newThread = cachedThreads.items.first()
            assertEquals("thread-local", newThread.id)
            assertEquals("New thread", newThread.title)
            assertEquals(me.user.id, newThread.userId)

            val accepted = requireNotNull(
                cache.get("coach:proposals::::", ProposalListResponse.serializer())
            ).data.items.first { it.id == proposalId }
            assertEquals(ProposalStatus.ACCEPTED, accepted.status)

            val rejectRequest = RejectProposalRequest(ProposalParams(proposalId), RejectProposalBody("Not now"))
            assertEquals(ApiResult.Offline, repository.rejectProposal(rejectRequest))
            val rejected = requireNotNull(
                cache.get("coach:proposals::::", ProposalListResponse.serializer())
            ).data.items.first { it.id == proposalId }
            assertEquals(ProposalStatus.REJECTED, rejected.status)
            assertEquals(
                setOf("create-coach-thread", "accept-proposal", "reject-proposal"),
                outbox.pending().map { it.operation }.toSet()
            )

            val threadEmissions = repository.threads().toList()
            val staleThreads = threadEmissions.last() as Loadable.Content<*>
            assertTrue(staleThreads.isStale)
            assertTrue(
                (staleThreads.data as CoachThreadListResponse).items.any { it.id == "thread-local" }
            )
        } finally {
            client.close()
        }
    }

    @Test
    fun outboxReplayerDrainsQueuedWritesInOrderWithAuth() = runTest {
        var id = 0
        val queue = Outbox(database.outboxDao(), clock = { 1_000L + id }, idGenerator = { "queued-${++id}" })
        queue.enqueue("account", "update-me", "PATCH", "/v1/me", """{"displayName":"Alex"}""")
        queue.enqueue(
            "grocery",
            "update-grocery-item",
            "PATCH",
            "/v1/grocery-lists/list-1/items/item-1",
            """{"checked":true}"""
        )
        val captured = mutableListOf<Triple<String, String, String?>>()
        val engine = MockEngine { request ->
            val body = if (request.body.toByteArray().isEmpty()) null else request.body.toByteArray().decodeToString()
            captured += Triple(request.method.value, request.url.encodedPath, body)
            assertEquals("Bearer test-access", request.headers[HttpHeaders.Authorization])
            respond("", HttpStatusCode.OK, JsonHeaders)
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
            val result = OutboxReplayer(queue, api).drain()
            assertTrue(result.isComplete)
            assertEquals(2, result.applied)
            assertEquals(0, result.remaining)
            assertTrue(queue.pending().isEmpty())
            assertEquals(
                listOf(
                    Triple("PATCH", "/v1/me", """{"displayName":"Alex"}"""),
                    Triple("PATCH", "/v1/grocery-lists/list-1/items/item-1", """{"checked":true}""")
                ),
                captured
            )
        } finally {
            client.close()
        }
    }

    @Test
    fun outboxReplayerStopsOnOfflineOrApiErrorAndKeepsRemaining() = runTest {
        var id = 0
        val queue = Outbox(database.outboxDao(), clock = { 2_000L + id }, idGenerator = { "queued-${++id}" })
        queue.enqueue("account", "update-me", "PATCH", "/v1/me", """{"displayName":"Alex"}""")
        queue.enqueue("grocery", "delete-pantry-item", "DELETE", "/v1/pantry/item-1")
        var offline = false
        val engine = MockEngine { request ->
            when {
                request.url.encodedPath == "/v1/pantry/item-1" && offline -> throw IOException("offline")
                request.url.encodedPath == "/v1/pantry/item-1" -> respond("", HttpStatusCode.OK, JsonHeaders)
                else -> respond("", HttpStatusCode.OK, JsonHeaders)
            }
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access"))
            offline = true
            val first = OutboxReplayer(queue, api).drain()
            assertEquals(1, first.applied)
            assertEquals(1, first.remaining)
            assertTrue(first.offline)
            val remaining = queue.pending().single()
            assertEquals("delete-pantry-item", remaining.operation)
            assertEquals(1, remaining.attempts)

            offline = false
            val second = OutboxReplayer(queue, api).drain()
            assertTrue(second.isComplete)
            assertEquals(1, second.applied)
            assertTrue(queue.pending().isEmpty())
        } finally {
            client.close()
        }

        val errorQueue = Outbox(database.outboxDao(), clock = { 5_000L }, idGenerator = { "error-entry" })
        errorQueue.enqueue("coach", "create-coach-thread", "POST", "/v1/coach/threads", """{"title":"Hi"}""")
        val errorEngine = MockEngine {
            respond(
                """{"error":{"code":"validation_error","message":"Bad request"}}""",
                HttpStatusCode.BadRequest,
                JsonHeaders
            )
        }
        val errorClient = HttpClient(errorEngine) { expectSuccess = false }
        try {
            val api = ApiClient(errorClient, BASE_URL, FakeAuthSession("test-access"))
            val result = OutboxReplayer(errorQueue, api).drain()
            assertEquals(0, result.applied)
            assertEquals(1, result.remaining)
            assertEquals(ErrorCode.VALIDATION_ERROR, result.error?.code)
            val kept = errorQueue.pending().single()
            assertEquals("create-coach-thread", kept.operation)
            assertEquals(1, kept.attempts)
        } finally {
            errorClient.close()
        }
    }

    private fun cacheKeyFor(name: String): String = when (name) {
        "account" -> "account:me"
        "training" -> "training:active-plan"
        "nutrition" -> "nutrition:current-meal-plan"
        "refuel" -> "nutrition:refuel"
        "weekly-review" -> "training:weekly-review:"
        "grocery" -> "grocery:lists::"
        "coach" -> "coach:threads::"
        "connections" -> "connections:list::"
        else -> error("Unknown case $name")
    }
}
