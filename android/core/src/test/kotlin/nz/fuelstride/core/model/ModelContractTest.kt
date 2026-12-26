package nz.fuelstride.core.model

import java.math.BigDecimal
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import nz.fuelstride.core.model.SetConnectionKeyRequest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private data class FixtureEntry(val file: String, val kind: String, val schema: String)

class ModelContractTest {
    private val serializers: Map<String, KSerializer<*>> = mapOf(
        "AcceptProposalRequest" to AcceptProposalRequest.serializer(),
        "AccessTokenCreateResponse" to AccessTokenCreateResponse.serializer(),
        "AccessTokenListResponse" to AccessTokenListResponse.serializer(),
        "AccountExportResponse" to AccountExportResponse.serializer(),
        "AiSettingsResponse" to AiSettingsResponse.serializer(),
        "AuthTokens" to AuthTokens.serializer(),
        "CoachStreamEvents" to ListSerializer(CoachStreamEvent.serializer()),
        "CoachThread" to CoachThread.serializer(),
        "CoachThreadDetail" to CoachThreadDetail.serializer(),
        "CoachThreadListResponse" to CoachThreadListResponse.serializer(),
        "CompleteGoogleSignInRequest" to CompleteGoogleSignInRequest.serializer(),
        "Connection" to Connection.serializer(),
        "ConnectionCallbackRequest" to ConnectionCallbackRequest.serializer(),
        "ConnectionListResponse" to ConnectionListResponse.serializer(),
        "ConnectionStartResponse" to ConnectionStartResponse.serializer(),
        "Consent" to Consent.serializer(),
        "CreateAccessTokenRequest" to CreateAccessTokenRequest.serializer(),
        "CreateCoachThreadRequest" to CreateCoachThreadRequest.serializer(),
        "CreateGoalRequest" to CreateGoalRequest.serializer(),
        "CreateGroceryListRequest" to CreateGroceryListRequest.serializer(),
        "CreatePantryItemRequest" to CreatePantryItemRequest.serializer(),
        "CreatePriceRequest" to CreatePriceRequest.serializer(),
        "DailyResponse" to DailyResponse.serializer(),
        "DeleteAccessTokenRequest" to DeleteAccessTokenRequest.serializer(),
        "DeleteConnectionRequest" to DeleteConnectionRequest.serializer(),
        "DeleteGoalRequest" to DeleteGoalRequest.serializer(),
        "DeletePantryItemRequest" to DeletePantryItemRequest.serializer(),
        "GenerateMealPlanRequest" to GenerateMealPlanRequest.serializer(),
        "GenerateTrainingPlanRequest" to GenerateTrainingPlanRequest.serializer(),
        "GetCoachThreadRequest" to GetCoachThreadRequest.serializer(),
        "GetDailyRequest" to GetDailyRequest.serializer(),
        "GetFitnessTrendRequest" to GetFitnessTrendRequest.serializer(),
        "FitnessTrendResponse" to FitnessTrendResponse.serializer(),
        "GetGroceryEstimateRequest" to GetGroceryEstimateRequest.serializer(),
        "GetGroceryListRequest" to GetGroceryListRequest.serializer(),
        "GetJobRequest" to GetJobRequest.serializer(),
        "GetNutritionTargetsRequest" to GetNutritionTargetsRequest.serializer(),
        "GetRecipeRequest" to GetRecipeRequest.serializer(),
        "GetWeeklyReviewRequest" to GetWeeklyReviewRequest.serializer(),
        "GetTrainingPlanRequest" to GetTrainingPlanRequest.serializer(),
        "StopTrainingPlanRequest" to StopTrainingPlanRequest.serializer(),
        "GetPlannedWorkoutMoveOptionsRequest" to GetPlannedWorkoutMoveOptionsRequest.serializer(),
        "GetWorkoutRequest" to GetWorkoutRequest.serializer(),
        "Goal" to Goal.serializer(),
        "GoalCurrentResponse" to GoalCurrentResponse.serializer(),
        "GoalListResponse" to GoalListResponse.serializer(),
        "GroceryItem" to GroceryItem.serializer(),
        "GroceryList" to GroceryList.serializer(),
        "GroceryListEstimateResponse" to GroceryListEstimateResponse.serializer(),
        "GroceryListsResponse" to GroceryListsResponse.serializer(),
        "HealthResponse" to HealthResponse.serializer(),
        "ImportFileRequest" to ImportFileRequest.serializer(),
        "IngestBatchRequest" to IngestBatchRequest.serializer(),
        "IngestBatchResponse" to IngestBatchResponse.serializer(),
        "Job" to Job.serializer(),
        "JobAcceptedResponse" to JobAcceptedResponse.serializer(),
        "ListAccessTokensRequest" to ListAccessTokensRequest.serializer(),
        "ListCoachThreadsRequest" to ListCoachThreadsRequest.serializer(),
        "ListConnectionsRequest" to ListConnectionsRequest.serializer(),
        "ListGoalsRequest" to ListGoalsRequest.serializer(),
        "ListGroceryListsRequest" to ListGroceryListsRequest.serializer(),
        "ListPantryRequest" to ListPantryRequest.serializer(),
        "ListProposalsRequest" to ListProposalsRequest.serializer(),
        "ListRecipesRequest" to ListRecipesRequest.serializer(),
        "ListRetailersRequest" to ListRetailersRequest.serializer(),
        "ListWorkoutsRequest" to ListWorkoutsRequest.serializer(),
        "LogoutRequest" to LogoutRequest.serializer(),
        "McpRequest" to McpRequest.serializer(),
        "McpResponse" to McpResponse.serializer(),
        "MeResponse" to MeResponse.serializer(),
        "MealPlan" to MealPlan.serializer(),
        "NutritionTargetsResponse" to NutritionTargetsResponse.serializer(),
        "OkResponse" to OkResponse.serializer(),
        "OpenApiDocument" to OpenApiDocument.serializer(),
        "PantryItem" to PantryItem.serializer(),
        "PantryListResponse" to PantryListResponse.serializer(),
        "PlannedWorkout" to PlannedWorkout.serializer(),
        "PlannedWorkoutMoveOptionsResponse" to PlannedWorkoutMoveOptionsResponse.serializer(),
        "PriceObservation" to PriceObservation.serializer(),
        "Proposal" to Proposal.serializer(),
        "ProposalListResponse" to ProposalListResponse.serializer(),
        "ProviderWebhookRequest" to ProviderWebhookRequest.serializer(),
        "ReadyResponse" to ReadyResponse.serializer(),
        "Recipe" to Recipe.serializer(),
        "RefuelGuidance" to RefuelGuidance.serializer(),
        "RecipeListResponse" to RecipeListResponse.serializer(),
        "RefreshTokenRequest" to RefreshTokenRequest.serializer(),
        "RejectProposalRequest" to RejectProposalRequest.serializer(),
        "RequestOtpRequest" to RequestOtpRequest.serializer(),
        "RetailerListResponse" to RetailerListResponse.serializer(),
        "ScanReceiptRequest" to ScanReceiptRequest.serializer(),
        "SendCoachMessageRequest" to SendCoachMessageRequest.serializer(),
        "SetConnectionKeyRequest" to SetConnectionKeyRequest.serializer(),
        "StartConnectionRequest" to StartConnectionRequest.serializer(),
        "TrainingInsightsResponse" to TrainingInsightsResponse.serializer(),
        "WeeklyReview" to WeeklyReview.serializer(),
        "TrainingPlan" to TrainingPlan.serializer(),
        "UpdateConsentRequest" to UpdateConsentRequest.serializer(),
        "UpdateAiSettingsRequest" to UpdateAiSettingsRequest.serializer(),
        "UpdateGoalRequest" to UpdateGoalRequest.serializer(),
        "UpdateGroceryItemRequest" to UpdateGroceryItemRequest.serializer(),
        "UpdateGroceryListRequest" to UpdateGroceryListRequest.serializer(),
        "UpdateMeRequest" to UpdateMeRequest.serializer(),
        "UpdateMealPlanRequest" to UpdateMealPlanRequest.serializer(),
        "UpdatePantryItemRequest" to UpdatePantryItemRequest.serializer(),
        "UpdatePlannedWorkoutRequest" to UpdatePlannedWorkoutRequest.serializer(),
        "SignInMethodsResponse" to SignInMethodsResponse.serializer(),
        "StartGoogleSignInRequest" to StartGoogleSignInRequest.serializer(),
        "StartGoogleSignInResponse" to StartGoogleSignInResponse.serializer(),
        "VerifyOtpRequest" to VerifyOtpRequest.serializer(),
        "VerifyOtpResponse" to VerifyOtpResponse.serializer(),
        "Workout" to Workout.serializer(),
        "WorkoutListResponse" to WorkoutListResponse.serializer()
    )

    @Test
    fun everyFixtureDecodesAndReEncodes() {
        val entries = fixtureIndex()
        assertTrue("The fixture index should not be empty", entries.isNotEmpty())
        entries.forEach { entry ->
            val serializer = requireNotNull(serializers[entry.schema]) {
                "No model registered for schema ${entry.schema}"
            }
            val text = resource("/fixtures/${entry.file}")
            val decoded = decodeFixture(serializer, text)
            val encoded = encodeFixture(serializer, decoded)
            val expected = FuelstrideJson.parseToJsonElement(text)
            val actual = FuelstrideJson.parseToJsonElement(encoded)
            assertJsonEquals("Re-encoded fixture ${entry.file} (${entry.schema})", expected, actual)
            val decodedAgain = decodeFixture(serializer, encoded)
            val reEncodedAgain = encodeFixture(serializer, decodedAgain)
            assertJsonEquals(
                "Second round trip for ${entry.file} (${entry.schema})",
                actual,
                FuelstrideJson.parseToJsonElement(reEncodedAgain)
            )
        }
    }

    @Test
    fun everyModelRejectsUnknownFields() {
        fixtureIndex().forEach { entry ->
            val serializer = serializers.getValue(entry.schema)
            val original = FuelstrideJson.parseToJsonElement(resource("/fixtures/${entry.file}"))
            val mutated = addUnknownField(original)
            val failed = runCatching {
                decodeFixture(serializer, mutated.toString())
            }.exceptionOrNull()
            assertTrue(
                "${entry.schema} accepted an unknown field",
                failed is SerializationException
            )
        }
    }

    @Test
    fun everyModelRejectsMissingRequiredFields() {
        fixtureIndex().forEach { entry ->
            val serializer = serializers.getValue(entry.schema)
            val original = FuelstrideJson.parseToJsonElement(resource("/fixtures/${entry.file}"))
            val mutated = removeFirstRequiredField(original)
            val failed = runCatching {
                decodeFixture(serializer, mutated.toString())
            }.exceptionOrNull()
            assertTrue(
                "${entry.schema} accepted a missing required field",
                failed is SerializationException
            )
        }
    }

    @Test
    fun readinessInsufficientDataDecodesAndEncodes() {
        val ready = FuelstrideJson.decodeFromString<Readiness>("{\"status\":\"insufficient_data\"}")
        assertEquals(Readiness.InsufficientData, ready)
        assertEquals(
            "{\"status\":\"insufficient_data\"}",
            FuelstrideJson.encodeToString(Readiness.serializer(), ready)
        )
    }

    @Test
    fun coachStreamDecodesEveryEventType() {
        val payload = """
            [
              {"type":"text_delta","delta":"Hello"},
              {"type":"tool_activity","tool":"get_profile","status":"started"},
              {"type":"proposal","proposal":{"id":"01936c8e-1c2a-7000-8000-000000000014","userId":"01936c8e-1c2a-7000-8000-000000000001","kind":"grocery_list","payload":{},"summary":"List","status":"pending","createdBy":"coach"}},
              {"type":"done","messageId":"01936c8e-1c2a-7000-8000-000000000023"},
              {"type":"error","error":{"code":"rate_limited","message":"Slow down"}}
            ]
        """.trimIndent()
        val events = FuelstrideJson.decodeFromString(ListSerializer(CoachStreamEvent.serializer()), payload)
        assertEquals(5, events.size)
        assertTrue(events[0] is CoachStreamEvent.TextDelta)
        assertTrue(events[1] is CoachStreamEvent.ToolActivity)
        assertTrue(events[2] is CoachStreamEvent.ProposalEvent)
        assertTrue(events[3] is CoachStreamEvent.Done)
        assertTrue(events[4] is CoachStreamEvent.ErrorEvent)
    }

    private fun fixtureIndex(): List<FixtureEntry> {
        val index = FuelstrideJson.parseToJsonElement(resource("/fixtures/index.json")).jsonObject
        return index.getValue("fixtures").jsonArray.map { element ->
            val item = element.jsonObject
            FixtureEntry(
                file = item.getValue("file").jsonPrimitive.content,
                kind = item.getValue("kind").jsonPrimitive.content,
                schema = item.getValue("schema").jsonPrimitive.content
            )
        }
    }

    private fun resource(path: String): String {
        val stream = javaClass.getResourceAsStream(path)
            ?: error("Missing test resource $path")
        return stream.bufferedReader().use { it.readText() }
    }

    private fun addUnknownField(element: JsonElement): JsonElement = when (element) {
        is JsonObject -> JsonObject(
            element + ("unexpectedContractField" to JsonPrimitive("not part of the contract"))
        )

        is JsonArray -> {
            assertTrue("Empty array fixture", element.isNotEmpty())
            JsonArray(listOf(addUnknownField(element.first())) + element.drop(1))
        }

        is JsonPrimitive -> error("Cannot add an unknown field to a primitive")
    }

    private fun removeFirstRequiredField(element: JsonElement): JsonElement = when (element) {
        is JsonObject -> {
            assertTrue("Empty object fixture", element.isNotEmpty())
            val firstKey = element.keys.first()
            JsonObject(element - firstKey)
        }

        is JsonArray -> {
            assertTrue("Empty array fixture", element.isNotEmpty())
            JsonArray(listOf(removeFirstRequiredField(element.first())) + element.drop(1))
        }

        is JsonPrimitive -> error("Cannot remove a field from a primitive")
    }

    private fun assertJsonEquals(message: String, expected: JsonElement, actual: JsonElement) {
        assertFalse(
            "$message did not match.\nExpected: $expected\nActual:   $actual",
            !jsonEquivalent(expected, actual)
        )
    }

    private fun jsonEquivalent(expected: JsonElement, actual: JsonElement): Boolean = when {
        expected is JsonObject && actual is JsonObject ->
            expected.keys == actual.keys &&
                expected.all { (key, value) -> jsonEquivalent(value, actual.getValue(key)) }

        expected is JsonArray && actual is JsonArray ->
            expected.size == actual.size &&
                expected.indices.all { index -> jsonEquivalent(expected[index], actual[index]) }

        expected is JsonPrimitive && actual is JsonPrimitive -> {
            val expectedNumber = numberOrNull(expected)
            val actualNumber = numberOrNull(actual)
            if (expectedNumber != null && actualNumber != null) {
                expectedNumber.compareTo(actualNumber) == 0
            } else {
                expected.isString == actual.isString && expected.content == actual.content
            }
        }

        else -> false
    }

    private fun numberOrNull(primitive: JsonPrimitive): BigDecimal? =
        if (primitive.isString) null else primitive.content.toBigDecimalOrNull()

    @Suppress("UNCHECKED_CAST")
    private fun decodeFixture(serializer: KSerializer<*>, text: String): Any? {
        val untyped = serializer as KSerializer<Any?>
        return FuelstrideJson.decodeFromString(untyped, text)
    }

    @Suppress("UNCHECKED_CAST")
    private fun encodeFixture(serializer: KSerializer<*>, value: Any?): String {
        val untyped = serializer as KSerializer<Any?>
        return FuelstrideJson.encodeToString(untyped, value)
    }
}
