@file:Suppress("LongMethod", "CyclomaticComplexMethod")

package nz.fuelstride.core.network

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.client.request.HttpRequestData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import java.io.IOException
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import nz.fuelstride.core.model.AcceptProposalRequest
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.CompleteGoogleSignInRequest
import nz.fuelstride.core.model.ConnectionCallbackRequest
import nz.fuelstride.core.model.CreateAccessTokenRequest
import nz.fuelstride.core.model.CreateCoachThreadRequest
import nz.fuelstride.core.model.CreateGoalRequest
import nz.fuelstride.core.model.CreateGroceryListRequest
import nz.fuelstride.core.model.CreatePantryItemRequest
import nz.fuelstride.core.model.CreatePriceRequest
import nz.fuelstride.core.model.DeleteAccessTokenRequest
import nz.fuelstride.core.model.DeleteConnectionRequest
import nz.fuelstride.core.model.DeleteGoalRequest
import nz.fuelstride.core.model.DeletePantryItemRequest
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GenerateMealPlanRequest
import nz.fuelstride.core.model.GenerateTrainingPlanRequest
import nz.fuelstride.core.model.GetCoachThreadRequest
import nz.fuelstride.core.model.GetDailyRequest
import nz.fuelstride.core.model.GetFitnessTrendRequest
import nz.fuelstride.core.model.GetGroceryEstimateRequest
import nz.fuelstride.core.model.GetGroceryListRequest
import nz.fuelstride.core.model.GetJobRequest
import nz.fuelstride.core.model.GetNutritionTargetsRequest
import nz.fuelstride.core.model.GetPlannedWorkoutMoveOptionsRequest
import nz.fuelstride.core.model.GetRecipeRequest
import nz.fuelstride.core.model.GetTrainingPlanRequest
import nz.fuelstride.core.model.GetWeeklyReviewRequest
import nz.fuelstride.core.model.GetWorkoutRequest
import nz.fuelstride.core.model.ImportFileRequest
import nz.fuelstride.core.model.IngestBatchRequest
import nz.fuelstride.core.model.ListAccessTokensRequest
import nz.fuelstride.core.model.ListCoachThreadsRequest
import nz.fuelstride.core.model.ListConnectionsRequest
import nz.fuelstride.core.model.ListGoalsRequest
import nz.fuelstride.core.model.ListGroceryListsRequest
import nz.fuelstride.core.model.ListPantryRequest
import nz.fuelstride.core.model.ListProposalsRequest
import nz.fuelstride.core.model.ListRecipesRequest
import nz.fuelstride.core.model.ListRetailersRequest
import nz.fuelstride.core.model.ListWorkoutsRequest
import nz.fuelstride.core.model.LogoutRequest
import nz.fuelstride.core.model.McpRequest
import nz.fuelstride.core.model.ProviderWebhookRequest
import nz.fuelstride.core.model.RefreshTokenRequest
import nz.fuelstride.core.model.RejectProposalRequest
import nz.fuelstride.core.model.RequestOtpRequest
import nz.fuelstride.core.model.ScanReceiptRequest
import nz.fuelstride.core.model.SendCoachMessageRequest
import nz.fuelstride.core.model.SetConnectionKeyRequest
import nz.fuelstride.core.model.StartConnectionRequest
import nz.fuelstride.core.model.StartGoogleSignInRequest
import nz.fuelstride.core.model.StopTrainingPlanRequest
import nz.fuelstride.core.model.UpdateAiSettingsRequest
import nz.fuelstride.core.model.UpdateConsentRequest
import nz.fuelstride.core.model.UpdateGoalRequest
import nz.fuelstride.core.model.UpdateGroceryItemRequest
import nz.fuelstride.core.model.UpdateGroceryListRequest
import nz.fuelstride.core.model.UpdateMeRequest
import nz.fuelstride.core.model.UpdateMealPlanRequest
import nz.fuelstride.core.model.UpdatePantryItemRequest
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.VerifyOtpRequest
import nz.fuelstride.core.testing.ContractFixtures
import nz.fuelstride.core.testing.ContractSerializers
import nz.fuelstride.core.testing.FakeAuthSession
import nz.fuelstride.core.testing.assertJsonEquivalent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val BASE_URL = "https://api.example.test"

private val JsonHeaders = headersOf(HttpHeaders.ContentType, "application/json")
private val SseHeaders = headersOf(HttpHeaders.ContentType, "text/event-stream")

class ApiClientTest {
    @Test
    fun coversEveryRouteInTheContract() = runTest {
        val fixtures = ContractFixtures.index()
        val routes = fixtures.map { it.route }.distinct().sorted()
        routes.forEach { route ->
            val entries = fixtures.filter { it.route == route }
            val requestEntry = entries.firstOrNull { it.kind == "request" }
            val responseEntry = entries.firstOrNull { it.kind == "response" }
            val requestText = requestEntry?.let { ContractFixtures.text(it.file) }
            val requestJson = requestText?.let { FuelstrideJson.parseToJsonElement(it).jsonObject }
            val method = entries.first().method
            val pathTemplate = entries.first().path
            val params = requestJson?.get("params") as? JsonObject
            val expectedPath = resolvePath(pathTemplate, params)
            val expectedQuery = (requestJson?.get("query") as? JsonObject)
                ?.mapValues { (_, value) -> (value as JsonPrimitive).content }
                .orEmpty()
            var captured: HttpRequestData? = null
            var requestCount = 0
            val engine = MockEngine { request ->
                captured = request
                requestCount += 1
                assertEquals("Method for $route", method, request.method.value)
                assertEquals("Path for $route", expectedPath, request.url.encodedPath)
                val actualQuery = request.url.parameters.entries()
                    .flatMap { (key, values) -> values.map { key to it } }
                    .toMap()
                assertEquals("Query for $route", expectedQuery, actualQuery)

                val expectedBody = requestJson?.get("body")
                if (expectedBody != null) {
                    val actualBody = request.body.toByteArray().decodeToString()
                    assertJsonEquivalent(
                        "Request body for $route",
                        expectedBody,
                        FuelstrideJson.parseToJsonElement(actualBody)
                    )
                } else {
                    assertNull("$route should not send a body", request.headers[HttpHeaders.ContentType])
                }

                assertAuthHeaders(route, request)

                when {
                    responseEntry == null -> respond(ByteArray(0), HttpStatusCode.NoContent)

                    route == "send-coach-message" -> {
                        val events = FuelstrideJson.parseToJsonElement(
                            ContractFixtures.text(responseEntry.file)
                        ).jsonArray
                        val sse = events.joinToString(separator = "\n\n", postfix = "\n\n") { event ->
                            "data: $event"
                        }
                        respond(sse, HttpStatusCode.OK, SseHeaders)
                    }

                    else -> respond(
                        ContractFixtures.text(responseEntry.file),
                        HttpStatusCode.OK,
                        JsonHeaders
                    )
                }
            }
            val client = HttpClient(engine) { expectSuccess = false }
            try {
                val session = FakeAuthSession("test-access-token")
                val api = ApiClient(client, BASE_URL, session)
                val result = invokeRoute(api, route, requestText)
                if (route == "send-coach-message") {
                    assertTrue("$route result", result is ApiResult.Success<*>)
                    @Suppress("UNCHECKED_CAST")
                    val eventsFlow = (result as ApiResult.Success<Flow<CoachStreamEvent>>).data
                    val events = eventsFlow.toList()
                    assertJsonEquivalent(
                        "Response for $route",
                        ContractFixtures.text(requireNotNull(responseEntry).file),
                        ContractSerializers.encodeJson("CoachStreamEvents", events)
                    )
                } else if (responseEntry == null) {
                    assertEquals("Result for $route", ApiResult.Success(Unit), result)
                } else {
                    assertTrue("$route should succeed but was $result", result is ApiResult.Success<*>)
                    val data = (result as ApiResult.Success<*>).data
                    val actual = ContractSerializers.encodeJson(responseEntry.schema, data)
                    assertJsonEquivalent(
                        "Response for $route",
                        ContractFixtures.text(responseEntry.file),
                        actual
                    )
                }
                assertEquals("Request count for $route", 1, requestCount)
                assertEquals("$route should not refresh a valid token", 0, session.updateCount)
                assertTrue("$route did not send a request", captured != null)
            } finally {
                client.close()
            }
        }
    }

    @Test
    fun deleteAccountRouteIsCovered() = runTest {
        var captured: HttpRequestData? = null
        val engine = MockEngine { request ->
            captured = request
            respond(ByteArray(0), HttpStatusCode.NoContent)
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access-token"))
            val result = api.deleteAccount()
            assertEquals(ApiResult.Success(Unit), result)
            assertEquals("DELETE", captured?.method?.value)
            assertEquals("/v1/me", captured?.url?.encodedPath)
            assertEquals("Bearer test-access-token", captured?.headers?.get(HttpHeaders.Authorization))
        } finally {
            client.close()
        }
    }

    @Test
    fun deleteAiSettingsRouteIsCovered() = runTest {
        var captured: HttpRequestData? = null
        val engine = MockEngine { request ->
            captured = request
            respond(ByteArray(0), HttpStatusCode.NoContent)
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access-token"))
            val result = api.deleteAiSettings()
            assertEquals(ApiResult.Success(Unit), result)
            assertEquals("DELETE", captured?.method?.value)
            assertEquals("/v1/settings/ai", captured?.url?.encodedPath)
            assertEquals("Bearer test-access-token", captured?.headers?.get(HttpHeaders.Authorization))
        } finally {
            client.close()
        }
    }

    @Test
    fun mapsApiErrorCodesMessagesAndDetails() = runTest {
        val engine = MockEngine {
            respond(
                """{"error":{"code":"consent_required","message":"AI consent is required",""" +
                    """"details":{"source":"oura"}}}""",
                HttpStatusCode.Forbidden,
                JsonHeaders
            )
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access-token"))
            val result = api.getMe()
            assertTrue(result is ApiResult.Error)
            val error = result as ApiResult.Error
            assertEquals(ErrorCode.CONSENT_REQUIRED, error.code)
            assertEquals("AI consent is required", error.message)
            assertJsonEquivalent(
                "Error details",
                """{"source":"oura"}""",
                requireNotNull(error.details)
            )
        } finally {
            client.close()
        }
    }

    @Test
    fun nonJsonErrorBecomesInternalError() = runTest {
        val engine = MockEngine {
            respond("proxy failed", HttpStatusCode.InternalServerError, JsonHeaders)
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access-token"))
            val result = api.getMe()
            assertTrue(result is ApiResult.Error)
            val error = result as ApiResult.Error
            assertEquals(ErrorCode.INTERNAL_ERROR, error.code)
            assertEquals("HTTP 500", error.message)
            assertNull(error.details)
        } finally {
            client.close()
        }
    }

    @Test
    fun networkFailureReturnsOffline() = runTest {
        val engine = MockEngine { throw IOException("no network") }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access-token"))
            assertEquals(ApiResult.Offline, api.getMe())
        } finally {
            client.close()
        }
    }

    @Test
    fun sessionRouteWithoutTokenIsUnauthorizedWithoutARequest() = runTest {
        var calls = 0
        val engine = MockEngine {
            calls += 1
            respond("{}", HttpStatusCode.OK, JsonHeaders)
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession(null))
            val result = api.getMe()
            assertTrue(result is ApiResult.Error)
            assertEquals(ErrorCode.UNAUTHORIZED, (result as ApiResult.Error).code)
            assertEquals(0, calls)
        } finally {
            client.close()
        }
    }

    @Test
    fun singleFlightRefreshRetriesBothWaitingRequestsWithOneRefresh() = runTest {
        var refreshCalls = 0
        var oldTokenCalls = 0
        var newTokenCalls = 0
        val meJson = ContractFixtures.text("get-me.response.json")
        val engine = MockEngine { request ->
            when {
                request.url.encodedPath == "/v1/auth/refresh" -> {
                    refreshCalls += 1
                    delay(100)
                    respond(
                        """{"accessToken":"new-access","refreshToken":"new-refresh"}""",
                        HttpStatusCode.OK,
                        JsonHeaders
                    )
                }

                request.headers[HttpHeaders.Authorization] == "Bearer old-access" -> {
                    oldTokenCalls += 1
                    respond(
                        """{"error":{"code":"unauthorized","message":"Access token expired"}}""",
                        HttpStatusCode.Unauthorized,
                        JsonHeaders
                    )
                }

                request.headers[HttpHeaders.Authorization] == "Bearer new-access" -> {
                    newTokenCalls += 1
                    respond(meJson, HttpStatusCode.OK, JsonHeaders)
                }

                else -> error("Unexpected request ${request.url} ${request.headers}")
            }
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val session = FakeAuthSession("old-access", "old-refresh")
            val api = ApiClient(client, BASE_URL, session)
            val results = coroutineScope {
                val first = async { api.getMe() }
                val second = async { api.getMe() }
                listOf(first.await(), second.await())
            }
            assertTrue(results.all { it is ApiResult.Success<*> })
            assertEquals(1, refreshCalls)
            assertEquals(2, oldTokenCalls)
            assertEquals(2, newTokenCalls)
            assertEquals(1, session.updateCount)
            assertEquals("new-access", session.accessToken())
            assertEquals("new-refresh", session.refreshToken())
        } finally {
            client.close()
        }
    }

    @Test
    fun rejectedRefreshClearsTheSessionAndReturnsTheOriginalError() = runTest {
        var refreshCalls = 0
        val engine = MockEngine { request ->
            if (request.url.encodedPath == "/v1/auth/refresh") {
                refreshCalls += 1
                respond(
                    """{"error":{"code":"unauthorized","message":"Refresh token revoked"}}""",
                    HttpStatusCode.Unauthorized,
                    JsonHeaders
                )
            } else {
                respond(
                    """{"error":{"code":"unauthorized","message":"Access token expired"}}""",
                    HttpStatusCode.Unauthorized,
                    JsonHeaders
                )
            }
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val session = FakeAuthSession("old-access", "old-refresh")
            val api = ApiClient(client, BASE_URL, session)
            val result = api.getMe()
            assertTrue(result is ApiResult.Error)
            assertEquals(ErrorCode.UNAUTHORIZED, (result as ApiResult.Error).code)
            assertEquals("Access token expired", result.message)
            assertEquals(1, refreshCalls)
            assertEquals(1, session.clearCount)
            assertNull(session.accessToken())
        } finally {
            client.close()
        }
    }

    @Test
    fun offlineRefreshReturnsOffline() = runTest {
        var refreshCalls = 0
        val engine = MockEngine { request ->
            if (request.url.encodedPath == "/v1/auth/refresh") {
                refreshCalls += 1
                throw IOException("still offline")
            } else {
                respond(
                    """{"error":{"code":"unauthorized","message":"Access token expired"}}""",
                    HttpStatusCode.Unauthorized,
                    JsonHeaders
                )
            }
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val session = FakeAuthSession("old-access", "old-refresh")
            val api = ApiClient(client, BASE_URL, session)
            assertEquals(ApiResult.Offline, api.getMe())
            assertEquals(1, refreshCalls)
            assertEquals(0, session.clearCount)
        } finally {
            client.close()
        }
    }

    @Test
    fun parsesSseFramesFromCoachStream() = runTest {
        val fixture = FuelstrideJson.parseToJsonElement(
            ContractFixtures.text("send-coach-message.response.json")
        ).jsonArray
        val sse = fixture.joinToString(separator = "\r\n\r\n", postfix = "\r\n\r\n") { event ->
            "event: message\r\ndata: $event"
        }
        val engine = MockEngine { request ->
            assertEquals(
                "/v1/coach/threads/01936c8e-1c2a-7000-8000-000000000022/messages",
                request.url.encodedPath
            )
            respond(sse, HttpStatusCode.OK, SseHeaders)
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access-token"))
            val request = decodeRequest<SendCoachMessageRequest>(
                ContractFixtures.text("send-coach-message.request.json")
            )
            val result = api.sendCoachMessage(request)
            assertTrue(result is ApiResult.Success<*>)
            @Suppress("UNCHECKED_CAST")
            val flow = (result as ApiResult.Success<Flow<CoachStreamEvent>>).data
            val events = flow.toList()
            assertEquals(4, events.size)
            assertJsonEquivalent(
                "SSE events",
                fixture.toString(),
                ContractSerializers.encodeJson("CoachStreamEvents", events)
            )
        } finally {
            client.close()
        }
    }

    @Test
    fun coachStreamRefreshesOnceBeforeStreaming() = runTest {
        var refreshCalls = 0
        val events = FuelstrideJson.parseToJsonElement(
            ContractFixtures.text("send-coach-message.response.json")
        ).jsonArray
        val sse = events.joinToString(separator = "\n\n", postfix = "\n\n") { "data: $it" }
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

                request.headers[HttpHeaders.Authorization] == "Bearer old-access" -> respond(
                    """{"error":{"code":"unauthorized","message":"Expired"}}""",
                    HttpStatusCode.Unauthorized,
                    JsonHeaders
                )

                request.headers[HttpHeaders.Authorization] == "Bearer new-access" -> respond(
                    sse,
                    HttpStatusCode.OK,
                    SseHeaders
                )

                else -> error("Unexpected request ${request.url}")
            }
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val session = FakeAuthSession("old-access", "old-refresh")
            val api = ApiClient(client, BASE_URL, session)
            val request = decodeRequest<SendCoachMessageRequest>(
                ContractFixtures.text("send-coach-message.request.json")
            )
            val result = api.sendCoachMessage(request)
            assertTrue(result is ApiResult.Success<*>)
            @Suppress("UNCHECKED_CAST")
            val eventsFlow = (result as ApiResult.Success<Flow<CoachStreamEvent>>).data
            assertEquals(events.size, eventsFlow.toList().size)
            assertEquals(1, refreshCalls)
            assertEquals("new-access", session.accessToken())
        } finally {
            client.close()
        }
    }

    @Test
    fun malformedSseFrameSurfacesTypedErrorEventInsteadOfThrowing() = runTest {
        val sse = "data: {\"type\":\"text_delta\",\"delta\":\"Hi\"}\n\ndata: {broken\n\n"
        val engine = MockEngine {
            respond(sse, HttpStatusCode.OK, SseHeaders)
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, BASE_URL, FakeAuthSession("test-access-token"))
            val request = decodeRequest<SendCoachMessageRequest>(
                ContractFixtures.text("send-coach-message.request.json")
            )
            val result = api.sendCoachMessage(request)
            assertTrue(result is ApiResult.Success<*>)
            @Suppress("UNCHECKED_CAST")
            val flow = (result as ApiResult.Success<Flow<CoachStreamEvent>>).data
            val events = flow.toList()
            assertEquals(2, events.size)
            assertTrue(events.first() is CoachStreamEvent.TextDelta)
            val errorEvent = events.last() as CoachStreamEvent.ErrorEvent
            assertEquals(ErrorCode.INTERNAL_ERROR, errorEvent.error.code)
        } finally {
            client.close()
        }
    }

    private fun assertAuthHeaders(route: String, request: HttpRequestData) {
        when (route) {
            "request-otp", "verify-otp", "refresh-token", "logout", "connection-callback",
            "get-sign-in-methods", "start-google-sign-in", "complete-google-sign-in",
            "healthz", "readyz", "openapi"
            -> {
                assertNull("$route should be anonymous", request.headers[HttpHeaders.Authorization])
                assertNull("$route should not send a signature", request.headers["X-Webhook-Signature"])
            }

            "provider-webhook" -> {
                assertNull("Webhook should not send bearer auth", request.headers[HttpHeaders.Authorization])
                assertEquals("test-signature", request.headers["X-Webhook-Signature"])
            }

            "mcp" -> {
                assertEquals("Bearer test-access-token", request.headers[HttpHeaders.Authorization])
                assertNull(request.headers["X-Webhook-Signature"])
            }

            else -> {
                assertEquals(
                    "$route bearer auth",
                    "Bearer test-access-token",
                    request.headers[HttpHeaders.Authorization]
                )
                assertNull("$route should not send a signature", request.headers["X-Webhook-Signature"])
            }
        }
    }

    private fun resolvePath(template: String, params: JsonObject?): String =
        template.split('/').joinToString("/") { segment ->
            if (segment.startsWith(":")) {
                val name = segment.substring(1)
                val value = params?.get(name)?.jsonPrimitive?.content
                    ?: error("Missing path param $name for $template")
                value
            } else {
                segment
            }
        }

    private inline fun <reified T> decodeRequest(text: String?): T =
        FuelstrideJson.decodeFromString(requireNotNull(text))

    private suspend fun invokeRoute(api: ApiClient, route: String, requestText: String?): Any? = when (route) {
        "request-otp" -> api.requestOtp(decodeRequest<RequestOtpRequest>(requestText))

        "verify-otp" -> api.verifyOtp(decodeRequest<VerifyOtpRequest>(requestText))

        "get-sign-in-methods" -> api.getSignInMethods()

        "start-google-sign-in" -> api.startGoogleSignIn(decodeRequest<StartGoogleSignInRequest>(requestText))

        "complete-google-sign-in" ->
            api.completeGoogleSignIn(decodeRequest<CompleteGoogleSignInRequest>(requestText))

        "refresh-token" -> api.refreshToken(decodeRequest<RefreshTokenRequest>(requestText))

        "logout" -> api.logout(decodeRequest<LogoutRequest>(requestText))

        "get-me" -> api.getMe()

        "update-me" -> api.updateMe(decodeRequest<UpdateMeRequest>(requestText))

        "get-consent" -> api.getConsent()

        "update-consent" -> api.updateConsent(decodeRequest<UpdateConsentRequest>(requestText))

        "get-ai-settings" -> api.getAiSettings()

        "update-ai-settings" -> api.updateAiSettings(decodeRequest<UpdateAiSettingsRequest>(requestText))

        "export-account" -> api.exportAccount()

        "list-goals" -> api.listGoals(decodeRequest<ListGoalsRequest>(requestText))

        "current-goal" -> api.currentGoal()

        "create-goal" -> api.createGoal(decodeRequest<CreateGoalRequest>(requestText))

        "update-goal" -> api.updateGoal(decodeRequest<UpdateGoalRequest>(requestText))

        "delete-goal" -> api.deleteGoal(decodeRequest<DeleteGoalRequest>(requestText))

        "ingest-batch" -> api.ingestBatch(decodeRequest<IngestBatchRequest>(requestText))

        "import-file" -> api.importFile(decodeRequest<ImportFileRequest>(requestText))

        "list-workouts" -> api.listWorkouts(decodeRequest<ListWorkoutsRequest>(requestText))

        "get-workout" -> api.getWorkout(decodeRequest<GetWorkoutRequest>(requestText))

        "get-daily" -> api.getDaily(decodeRequest<GetDailyRequest>(requestText))

        "get-training-insights" -> api.getTrainingInsights()

        "get-fitness-trend" -> api.getFitnessTrend(decodeRequest<GetFitnessTrendRequest>(requestText))

        "get-weekly-review" -> api.getWeeklyReview(decodeRequest<GetWeeklyReviewRequest>(requestText))

        "list-connections" -> api.listConnections(decodeRequest<ListConnectionsRequest>(requestText))

        "start-connection" -> api.startConnection(decodeRequest<StartConnectionRequest>(requestText))

        "connection-callback" -> api.connectionCallback(decodeRequest<ConnectionCallbackRequest>(requestText))

        "set-connection-key" -> api.setConnectionKey(decodeRequest<SetConnectionKeyRequest>(requestText))

        "delete-connection" -> api.deleteConnection(decodeRequest<DeleteConnectionRequest>(requestText))

        "provider-webhook" -> api.providerWebhook(
            decodeRequest<ProviderWebhookRequest>(requestText),
            signature = "test-signature"
        )

        "generate-training-plan" ->
            api.generateTrainingPlan(decodeRequest<GenerateTrainingPlanRequest>(requestText))

        "get-active-plan" -> api.getActivePlan()

        "stop-training-plan" -> api.stopTrainingPlan(decodeRequest<StopTrainingPlanRequest>(requestText))

        "get-training-plan" -> api.getTrainingPlan(decodeRequest<GetTrainingPlanRequest>(requestText))

        "get-planned-workout-move-options" ->
            api.getPlannedWorkoutMoveOptions(decodeRequest<GetPlannedWorkoutMoveOptionsRequest>(requestText))

        "update-planned-workout" ->
            api.updatePlannedWorkout(decodeRequest<UpdatePlannedWorkoutRequest>(requestText))

        "get-nutrition-targets" ->
            api.getNutritionTargets(decodeRequest<GetNutritionTargetsRequest>(requestText))

        "generate-meal-plan" -> api.generateMealPlan(decodeRequest<GenerateMealPlanRequest>(requestText))

        "get-current-meal-plan" -> api.getCurrentMealPlan()

        "get-refuel" -> api.getRefuel()

        "get-next-meal-plan" -> api.getNextMealPlan()

        "update-meal-plan" -> api.updateMealPlan(decodeRequest<UpdateMealPlanRequest>(requestText))

        "get-recipe" -> api.getRecipe(decodeRequest<GetRecipeRequest>(requestText))

        "list-recipes" -> api.listRecipes(decodeRequest<ListRecipesRequest>(requestText))

        "list-grocery-lists" -> api.listGroceryLists(decodeRequest<ListGroceryListsRequest>(requestText))

        "create-grocery-list" -> api.createGroceryList(decodeRequest<CreateGroceryListRequest>(requestText))

        "get-grocery-list" -> api.getGroceryList(decodeRequest<GetGroceryListRequest>(requestText))

        "update-grocery-list" -> api.updateGroceryList(decodeRequest<UpdateGroceryListRequest>(requestText))

        "update-grocery-item" -> api.updateGroceryItem(decodeRequest<UpdateGroceryItemRequest>(requestText))

        "get-grocery-estimate" ->
            api.getGroceryEstimate(decodeRequest<GetGroceryEstimateRequest>(requestText))

        "list-pantry" -> api.listPantry(decodeRequest<ListPantryRequest>(requestText))

        "create-pantry-item" -> api.createPantryItem(decodeRequest<CreatePantryItemRequest>(requestText))

        "update-pantry-item" -> api.updatePantryItem(decodeRequest<UpdatePantryItemRequest>(requestText))

        "delete-pantry-item" -> api.deletePantryItem(decodeRequest<DeletePantryItemRequest>(requestText))

        "create-price" -> api.createPrice(decodeRequest<CreatePriceRequest>(requestText))

        "scan-receipt" -> api.scanReceipt(decodeRequest<ScanReceiptRequest>(requestText))

        "list-retailers" -> api.listRetailers(decodeRequest<ListRetailersRequest>(requestText))

        "list-coach-threads" -> api.listCoachThreads(decodeRequest<ListCoachThreadsRequest>(requestText))

        "create-coach-thread" -> api.createCoachThread(decodeRequest<CreateCoachThreadRequest>(requestText))

        "get-coach-thread" -> api.getCoachThread(decodeRequest<GetCoachThreadRequest>(requestText))

        "send-coach-message" -> api.sendCoachMessage(decodeRequest<SendCoachMessageRequest>(requestText))

        "list-proposals" -> api.listProposals(decodeRequest<ListProposalsRequest>(requestText))

        "accept-proposal" -> api.acceptProposal(decodeRequest<AcceptProposalRequest>(requestText))

        "reject-proposal" -> api.rejectProposal(decodeRequest<RejectProposalRequest>(requestText))

        "list-access-tokens" -> api.listAccessTokens(decodeRequest<ListAccessTokensRequest>(requestText))

        "create-access-token" -> api.createAccessToken(decodeRequest<CreateAccessTokenRequest>(requestText))

        "delete-access-token" -> api.deleteAccessToken(decodeRequest<DeleteAccessTokenRequest>(requestText))

        "mcp" -> api.mcp(decodeRequest<McpRequest>(requestText), accessToken = "test-access-token")

        "healthz" -> api.healthz()

        "readyz" -> api.readyz()

        "openapi" -> api.openapi()

        "get-job" -> api.getJob(decodeRequest<GetJobRequest>(requestText))

        else -> error("No ApiClient invocation mapped for route $route")
    }
}
