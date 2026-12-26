package nz.fuelstride.core.testing

import java.math.BigDecimal
import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import nz.fuelstride.core.model.AcceptProposalRequest
import nz.fuelstride.core.model.AccessTokenCreateResponse
import nz.fuelstride.core.model.AccessTokenListResponse
import nz.fuelstride.core.model.AccountExportResponse
import nz.fuelstride.core.model.AiSettingsResponse
import nz.fuelstride.core.model.AuthTokens
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.CoachThread
import nz.fuelstride.core.model.CoachThreadDetail
import nz.fuelstride.core.model.CoachThreadListResponse
import nz.fuelstride.core.model.CompleteGoogleSignInRequest
import nz.fuelstride.core.model.Connection
import nz.fuelstride.core.model.ConnectionCallbackRequest
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.ConnectionStartResponse
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.CreateAccessTokenRequest
import nz.fuelstride.core.model.CreateCoachThreadRequest
import nz.fuelstride.core.model.CreateGoalRequest
import nz.fuelstride.core.model.CreateGroceryListRequest
import nz.fuelstride.core.model.CreatePantryItemRequest
import nz.fuelstride.core.model.CreatePriceRequest
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.DeleteAccessTokenRequest
import nz.fuelstride.core.model.DeleteConnectionRequest
import nz.fuelstride.core.model.DeleteGoalRequest
import nz.fuelstride.core.model.DeletePantryItemRequest
import nz.fuelstride.core.model.FitnessTrendResponse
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
import nz.fuelstride.core.model.GetRecipeRequest
import nz.fuelstride.core.model.GetTrainingPlanRequest
import nz.fuelstride.core.model.GetWeeklyReviewRequest
import nz.fuelstride.core.model.GetWorkoutRequest
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalCurrentResponse
import nz.fuelstride.core.model.GoalListResponse
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.HealthResponse
import nz.fuelstride.core.model.ImportFileRequest
import nz.fuelstride.core.model.IngestBatchRequest
import nz.fuelstride.core.model.IngestBatchResponse
import nz.fuelstride.core.model.Job
import nz.fuelstride.core.model.JobAcceptedResponse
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
import nz.fuelstride.core.model.McpResponse
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.OkResponse
import nz.fuelstride.core.model.OpenApiDocument
import nz.fuelstride.core.model.PantryItem
import nz.fuelstride.core.model.PantryListResponse
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutMoveOptionsResponse
import nz.fuelstride.core.model.PriceObservation
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProviderWebhookRequest
import nz.fuelstride.core.model.ReadyResponse
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.model.RefreshTokenRequest
import nz.fuelstride.core.model.RefuelGuidance
import nz.fuelstride.core.model.RejectProposalRequest
import nz.fuelstride.core.model.RequestOtpRequest
import nz.fuelstride.core.model.RetailerListResponse
import nz.fuelstride.core.model.ScanReceiptRequest
import nz.fuelstride.core.model.SendCoachMessageRequest
import nz.fuelstride.core.model.SetConnectionKeyRequest
import nz.fuelstride.core.model.SignInMethodsResponse
import nz.fuelstride.core.model.StartConnectionRequest
import nz.fuelstride.core.model.StartGoogleSignInRequest
import nz.fuelstride.core.model.StartGoogleSignInResponse
import nz.fuelstride.core.model.TrainingInsightsResponse
import nz.fuelstride.core.model.TrainingPlan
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
import nz.fuelstride.core.model.VerifyOtpResponse
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.session.AuthSession
import org.junit.Assert.assertFalse

data class FixtureInfo(
    val file: String,
    val route: String,
    val method: String,
    val path: String,
    val kind: String,
    val schema: String
)

object ContractFixtures {
    fun index(): List<FixtureInfo> {
        val root = FuelstrideJson.parseToJsonElement(text("index.json")).jsonObject
        return root.getValue("fixtures").jsonArray.map { element ->
            val item = element.jsonObject
            FixtureInfo(
                file = item.getValue("file").jsonPrimitive.content,
                route = item.getValue("route").jsonPrimitive.content,
                method = item.getValue("method").jsonPrimitive.content,
                path = item.getValue("path").jsonPrimitive.content,
                kind = item.getValue("kind").jsonPrimitive.content,
                schema = item.getValue("schema").jsonPrimitive.content
            )
        }
    }

    fun text(file: String): String {
        val stream = javaClass.getResourceAsStream("/fixtures/$file")
            ?: error("Missing fixture resource /fixtures/$file")
        return stream.bufferedReader().use { it.readText() }
    }

    fun json(file: String): JsonElement = FuelstrideJson.parseToJsonElement(text(file))
}

object ContractSerializers {
    val byName: Map<String, KSerializer<*>> = mapOf(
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
        "SignInMethodsResponse" to SignInMethodsResponse.serializer(),
        "SetConnectionKeyRequest" to SetConnectionKeyRequest.serializer(),
        "StartConnectionRequest" to StartConnectionRequest.serializer(),
        "StartGoogleSignInRequest" to StartGoogleSignInRequest.serializer(),
        "StartGoogleSignInResponse" to StartGoogleSignInResponse.serializer(),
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
        "VerifyOtpRequest" to VerifyOtpRequest.serializer(),
        "VerifyOtpResponse" to VerifyOtpResponse.serializer(),
        "Workout" to Workout.serializer(),
        "WorkoutListResponse" to WorkoutListResponse.serializer()
    )

    @Suppress("UNCHECKED_CAST")
    fun encodeJson(schema: String, value: Any?): JsonElement {
        val serializer = requireNotNull(byName[schema]) { "No serializer for schema $schema" } as KSerializer<Any?>
        return FuelstrideJson.encodeToJsonElement(serializer, value)
    }

    @Suppress("UNCHECKED_CAST")
    fun decodeJson(schema: String, text: String): Any? {
        val serializer = requireNotNull(byName[schema]) { "No serializer for schema $schema" } as KSerializer<Any?>
        return FuelstrideJson.decodeFromString(serializer, text)
    }
}

fun assertJsonEquivalent(message: String, expected: JsonElement, actual: JsonElement) {
    assertFalse(
        "$message did not match.\nExpected: $expected\nActual:   $actual",
        !jsonEquivalent(expected, actual)
    )
}

fun assertJsonEquivalent(message: String, expectedText: String, actual: JsonElement) {
    assertJsonEquivalent(message, FuelstrideJson.parseToJsonElement(expectedText), actual)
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

class FakeAuthSession(access: String?, refresh: String? = "test-refresh-token") : AuthSession {
    @Volatile
    public var accessTokenValue: String? = access

    @Volatile
    public var refreshTokenValue: String? = refresh

    public var updateCount: Int = 0
        private set

    public var clearCount: Int = 0
        private set

    override suspend fun accessToken(): String? = accessTokenValue

    override suspend fun refreshToken(): String? = refreshTokenValue

    override suspend fun updateTokens(tokens: AuthTokens) {
        accessTokenValue = tokens.accessToken
        refreshTokenValue = tokens.refreshToken
        updateCount += 1
    }

    override suspend fun clearTokens() {
        accessTokenValue = null
        refreshTokenValue = null
        clearCount += 1
    }
}
