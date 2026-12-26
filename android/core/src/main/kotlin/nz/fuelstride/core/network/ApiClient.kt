@file:Suppress(
    "TooManyFunctions",
    "LongMethod",
    "LongParameterList",
    "LargeClass",
    "CyclomaticComplexMethod",
    "ReturnCount",
    "SwallowedException"
)

package nz.fuelstride.core.network

import io.ktor.client.HttpClient
import io.ktor.client.plugins.timeout
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.request.url
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsChannel
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.encodeURLPathPart
import io.ktor.http.encodedPath
import io.ktor.http.isSuccess
import io.ktor.http.takeFrom
import io.ktor.utils.io.LineEnding
import io.ktor.utils.io.readLine
import java.io.IOException
import java.nio.channels.UnresolvedAddressException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.JsonElement
import nz.fuelstride.core.model.AcceptProposalRequest
import nz.fuelstride.core.model.AccessTokenCreateBody
import nz.fuelstride.core.model.AccessTokenCreateResponse
import nz.fuelstride.core.model.AccessTokenListResponse
import nz.fuelstride.core.model.AccountExportResponse
import nz.fuelstride.core.model.AiSettingsResponse
import nz.fuelstride.core.model.ApiError
import nz.fuelstride.core.model.AuthTokens
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.CoachThread
import nz.fuelstride.core.model.CoachThreadCreateBody
import nz.fuelstride.core.model.CoachThreadDetail
import nz.fuelstride.core.model.CoachThreadListResponse
import nz.fuelstride.core.model.CompleteGoogleSignInBody
import nz.fuelstride.core.model.CompleteGoogleSignInRequest
import nz.fuelstride.core.model.Connection
import nz.fuelstride.core.model.ConnectionCallbackRequest
import nz.fuelstride.core.model.ConnectionKeyBody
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
import nz.fuelstride.core.model.ErrorBody
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FitnessTrendResponse
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GenerateMealPlanBody
import nz.fuelstride.core.model.GenerateMealPlanRequest
import nz.fuelstride.core.model.GeneratePlanBody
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
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalCreateBody
import nz.fuelstride.core.model.GoalCurrentResponse
import nz.fuelstride.core.model.GoalKind
import nz.fuelstride.core.model.GoalListResponse
import nz.fuelstride.core.model.GoalStatus
import nz.fuelstride.core.model.GoalUpdateBody
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryItemUpdateBody
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListCreateBody
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.GroceryListUpdateBody
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.HealthResponse
import nz.fuelstride.core.model.ImportFileBody
import nz.fuelstride.core.model.ImportFileRequest
import nz.fuelstride.core.model.IngestBatchBody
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
import nz.fuelstride.core.model.LogoutBody
import nz.fuelstride.core.model.LogoutRequest
import nz.fuelstride.core.model.McpRequest
import nz.fuelstride.core.model.McpRequestBody
import nz.fuelstride.core.model.McpResponse
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.OkResponse
import nz.fuelstride.core.model.OpenApiDocument
import nz.fuelstride.core.model.PantryItem
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.PantryItemUpdateBody
import nz.fuelstride.core.model.PantryListResponse
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutMoveOptionsResponse
import nz.fuelstride.core.model.PriceObservation
import nz.fuelstride.core.model.PriceObservationCreateBody
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalKind
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.ProviderWebhookRequest
import nz.fuelstride.core.model.ReadyResponse
import nz.fuelstride.core.model.ReceiptScanBody
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.model.RefreshTokenBody
import nz.fuelstride.core.model.RefreshTokenRequest
import nz.fuelstride.core.model.RefuelGuidance
import nz.fuelstride.core.model.RejectProposalBody
import nz.fuelstride.core.model.RejectProposalRequest
import nz.fuelstride.core.model.RequestOtpBody
import nz.fuelstride.core.model.RequestOtpRequest
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.RetailerListResponse
import nz.fuelstride.core.model.ScanReceiptRequest
import nz.fuelstride.core.model.SendCoachMessageBody
import nz.fuelstride.core.model.SendCoachMessageRequest
import nz.fuelstride.core.model.SetConnectionKeyRequest
import nz.fuelstride.core.model.SignInMethodsResponse
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.Sport
import nz.fuelstride.core.model.StartConnectionRequest
import nz.fuelstride.core.model.StartGoogleSignInBody
import nz.fuelstride.core.model.StartGoogleSignInRequest
import nz.fuelstride.core.model.StartGoogleSignInResponse
import nz.fuelstride.core.model.StopTrainingPlanRequest
import nz.fuelstride.core.model.TrainingInsightsResponse
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdateAiSettingsBody
import nz.fuelstride.core.model.UpdateAiSettingsRequest
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.model.UpdateConsentRequest
import nz.fuelstride.core.model.UpdateGoalRequest
import nz.fuelstride.core.model.UpdateGroceryItemRequest
import nz.fuelstride.core.model.UpdateGroceryListRequest
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.model.UpdateMeRequest
import nz.fuelstride.core.model.UpdateMealPlanBody
import nz.fuelstride.core.model.UpdateMealPlanRequest
import nz.fuelstride.core.model.UpdatePantryItemRequest
import nz.fuelstride.core.model.UpdatePlannedWorkoutBody
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.VerifyOtpBody
import nz.fuelstride.core.model.VerifyOtpRequest
import nz.fuelstride.core.model.VerifyOtpResponse
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.session.AuthSession

private enum class AuthMode {
    NONE,
    SESSION,
    ACCESS_TOKEN,
    WEBHOOK
}

private sealed interface RefreshOutcome {
    data object Refreshed : RefreshOutcome

    data object Rejected : RefreshOutcome

    data object Offline : RefreshOutcome
}

/**
 * Ktor client for every route in `contracts/openapi.json`.
 *
 * Every call returns an [ApiResult]: [ApiResult.Success] with the decoded response model,
 * [ApiResult.Error] with the API's typed error code, or [ApiResult.Offline] when there was no
 * HTTP response. Session routes send the bearer access token and, on a 401, refresh it once
 * through a single-flight refresh before retrying the request.
 */
public class ApiClient(private val httpClient: HttpClient, baseUrl: String, private val session: AuthSession?) {
    private val baseUrl: String = baseUrl.trimEnd('/')
    private val refreshMutex: Mutex = Mutex()

    // Auth

    public suspend fun requestOtp(request: RequestOtpRequest): ApiResult<OkResponse> = send(
        method = HttpMethod.Post,
        path = "/v1/auth/otp/request",
        body = encode(RequestOtpBody.serializer(), request.body),
        auth = AuthMode.NONE,
        serializer = OkResponse.serializer()
    )

    public suspend fun verifyOtp(request: VerifyOtpRequest): ApiResult<VerifyOtpResponse> = send(
        method = HttpMethod.Post,
        path = "/v1/auth/otp/verify",
        body = encode(VerifyOtpBody.serializer(), request.body),
        auth = AuthMode.NONE,
        serializer = VerifyOtpResponse.serializer()
    )

    public suspend fun getSignInMethods(): ApiResult<SignInMethodsResponse> = send(
        method = HttpMethod.Get,
        path = "/v1/auth/methods",
        auth = AuthMode.NONE,
        serializer = SignInMethodsResponse.serializer()
    )

    public suspend fun startGoogleSignIn(request: StartGoogleSignInRequest): ApiResult<StartGoogleSignInResponse> =
        send(
            method = HttpMethod.Post,
            path = "/v1/auth/google/start",
            body = encode(StartGoogleSignInBody.serializer(), request.body),
            auth = AuthMode.NONE,
            serializer = StartGoogleSignInResponse.serializer()
        )

    public suspend fun completeGoogleSignIn(request: CompleteGoogleSignInRequest): ApiResult<VerifyOtpResponse> = send(
        method = HttpMethod.Post,
        path = "/v1/auth/google/complete",
        body = encode(CompleteGoogleSignInBody.serializer(), request.body),
        auth = AuthMode.NONE,
        serializer = VerifyOtpResponse.serializer()
    )

    public suspend fun refreshToken(request: RefreshTokenRequest): ApiResult<AuthTokens> = send(
        method = HttpMethod.Post,
        path = "/v1/auth/refresh",
        body = encode(RefreshTokenBody.serializer(), request.body),
        auth = AuthMode.NONE,
        serializer = AuthTokens.serializer()
    )

    public suspend fun logout(request: LogoutRequest): ApiResult<OkResponse> = send(
        method = HttpMethod.Post,
        path = "/v1/auth/logout",
        body = encode(LogoutBody.serializer(), request.body),
        auth = AuthMode.NONE,
        serializer = OkResponse.serializer()
    )

    // Account

    public suspend fun getMe(): ApiResult<MeResponse> = getSession("/v1/me", MeResponse.serializer())

    public suspend fun updateMe(request: UpdateMeRequest): ApiResult<MeResponse> = send(
        method = HttpMethod.Patch,
        path = "/v1/me",
        body = encode(UpdateMeBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = MeResponse.serializer()
    )

    public suspend fun getConsent(): ApiResult<Consent> = getSession("/v1/me/consent", Consent.serializer())

    public suspend fun updateConsent(request: UpdateConsentRequest): ApiResult<Consent> = send(
        method = HttpMethod.Put,
        path = "/v1/me/consent",
        body = encode(UpdateConsentBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = Consent.serializer()
    )

    public suspend fun exportAccount(): ApiResult<AccountExportResponse> =
        getSession("/v1/me/export", AccountExportResponse.serializer())

    public suspend fun deleteAccount(): ApiResult<Unit> = sendUnit(HttpMethod.Delete, "/v1/me", AuthMode.SESSION)

    public suspend fun getAiSettings(): ApiResult<AiSettingsResponse> =
        getSession("/v1/settings/ai", AiSettingsResponse.serializer())

    public suspend fun updateAiSettings(request: UpdateAiSettingsRequest): ApiResult<AiSettingsResponse> = send(
        method = HttpMethod.Put,
        path = "/v1/settings/ai",
        body = encode(UpdateAiSettingsBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = AiSettingsResponse.serializer()
    )

    public suspend fun deleteAiSettings(): ApiResult<Unit> =
        sendUnit(HttpMethod.Delete, "/v1/settings/ai", AuthMode.SESSION)

    // Goals

    public suspend fun listGoals(request: ListGoalsRequest): ApiResult<GoalListResponse> {
        val query = request.query
        val params = listOfNotNull(
            query.cursor?.let { "cursor" to it },
            query.limit?.let { "limit" to it.toString() },
            query.kind?.let { "kind" to wire(GoalKind.serializer(), it) },
            query.status?.let { "status" to wire(GoalStatus.serializer(), it) }
        )
        return send(
            method = HttpMethod.Get,
            path = "/v1/goals",
            query = params,
            auth = AuthMode.SESSION,
            serializer = GoalListResponse.serializer()
        )
    }

    public suspend fun currentGoal(): ApiResult<GoalCurrentResponse> =
        getSession("/v1/goals/current", GoalCurrentResponse.serializer())

    public suspend fun createGoal(request: CreateGoalRequest): ApiResult<Goal> = send(
        method = HttpMethod.Post,
        path = "/v1/goals",
        body = encode(GoalCreateBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = Goal.serializer()
    )

    public suspend fun updateGoal(request: UpdateGoalRequest): ApiResult<Goal> = send(
        method = HttpMethod.Patch,
        path = path("v1", "goals", request.params.id),
        body = encode(GoalUpdateBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = Goal.serializer()
    )

    public suspend fun deleteGoal(request: DeleteGoalRequest): ApiResult<Unit> =
        sendUnit(HttpMethod.Delete, path("v1", "goals", request.params.id), AuthMode.SESSION)

    // Ingest

    public suspend fun ingestBatch(
        request: IngestBatchRequest,
        idempotencyKey: String? = null
    ): ApiResult<IngestBatchResponse> = send(
        method = HttpMethod.Post,
        path = "/v1/ingest/batch",
        body = encode(IngestBatchBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = IngestBatchResponse.serializer(),
        extraHeaders = idempotencyKey?.let { listOf(IDEMPOTENCY_KEY_HEADER to it) }.orEmpty()
    )

    public suspend fun importFile(request: ImportFileRequest): ApiResult<JobAcceptedResponse> = send(
        method = HttpMethod.Post,
        path = "/v1/imports/file",
        body = encode(ImportFileBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = JobAcceptedResponse.serializer()
    )

    // Data

    public suspend fun listWorkouts(request: ListWorkoutsRequest): ApiResult<WorkoutListResponse> {
        val query = request.query
        val params = listOfNotNull(
            query.cursor?.let { "cursor" to it },
            query.limit?.let { "limit" to it.toString() },
            query.from?.let { "from" to it },
            query.to?.let { "to" to it },
            query.source?.let { "source" to wire(SourceId.serializer(), it) },
            query.sport?.let { "sport" to wire(Sport.serializer(), it) }
        )
        return send(
            method = HttpMethod.Get,
            path = "/v1/workouts",
            query = params,
            auth = AuthMode.SESSION,
            serializer = WorkoutListResponse.serializer()
        )
    }

    public suspend fun getWorkout(request: GetWorkoutRequest): ApiResult<Workout> =
        getSession(path("v1", "workouts", request.params.id), Workout.serializer())

    public suspend fun getDaily(request: GetDailyRequest): ApiResult<DailyResponse> = send(
        method = HttpMethod.Get,
        path = "/v1/daily",
        query = listOf("from" to request.query.from, "to" to request.query.to),
        auth = AuthMode.SESSION,
        serializer = DailyResponse.serializer()
    )

    public suspend fun getFitnessTrend(request: GetFitnessTrendRequest): ApiResult<FitnessTrendResponse> = send(
        method = HttpMethod.Get,
        path = "/v1/insights/fitness",
        query = listOf("from" to request.query.from, "to" to request.query.to),
        auth = AuthMode.SESSION,
        serializer = FitnessTrendResponse.serializer()
    )

    public suspend fun getTrainingInsights(): ApiResult<TrainingInsightsResponse> =
        getSession("/v1/insights/training", TrainingInsightsResponse.serializer())

    /** The newest finished week, or the one asked for. */
    public suspend fun getWeeklyReview(request: GetWeeklyReviewRequest): ApiResult<WeeklyReview> = send(
        method = HttpMethod.Get,
        path = "/v1/insights/weekly-review",
        query = listOfNotNull(request.query.weekStart?.let { "weekStart" to it }),
        auth = AuthMode.SESSION,
        serializer = WeeklyReview.serializer()
    )

    // Connections

    public suspend fun listConnections(request: ListConnectionsRequest): ApiResult<ConnectionListResponse> = send(
        method = HttpMethod.Get,
        path = "/v1/connections",
        query = paginationQuery(request.query.cursor, request.query.limit),
        auth = AuthMode.SESSION,
        serializer = ConnectionListResponse.serializer()
    )

    public suspend fun startConnection(request: StartConnectionRequest): ApiResult<ConnectionStartResponse> = send(
        method = HttpMethod.Post,
        path = path("v1", "connections", request.params.provider.wire(), "start"),
        auth = AuthMode.SESSION,
        serializer = ConnectionStartResponse.serializer()
    )

    public suspend fun setConnectionKey(request: SetConnectionKeyRequest): ApiResult<Connection> = send(
        method = HttpMethod.Put,
        path = path("v1", "connections", request.params.provider.wire(), "key"),
        body = encode(ConnectionKeyBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = Connection.serializer()
    )

    public suspend fun connectionCallback(request: ConnectionCallbackRequest): ApiResult<Connection> {
        val query = request.query
        val params = listOfNotNull(
            query.code?.let { "code" to it },
            "state" to query.state,
            query.error?.let { "error" to it }
        )
        return send(
            method = HttpMethod.Get,
            path = path("v1", "connections", request.params.provider.wire(), "callback"),
            query = params,
            auth = AuthMode.NONE,
            serializer = Connection.serializer()
        )
    }

    public suspend fun deleteConnection(request: DeleteConnectionRequest): ApiResult<Unit> = sendUnit(
        HttpMethod.Delete,
        path("v1", "connections", request.params.provider.wire()),
        AuthMode.SESSION
    )

    public suspend fun providerWebhook(request: ProviderWebhookRequest, signature: String): ApiResult<OkResponse> {
        val bodySerializer = MapSerializer(String.serializer(), JsonElement.serializer())
        return send(
            method = HttpMethod.Post,
            path = path("v1", "webhooks", request.params.provider.wire()),
            body = encode(bodySerializer, request.body),
            auth = AuthMode.WEBHOOK,
            tokenOverride = signature,
            serializer = OkResponse.serializer()
        )
    }

    // Training

    public suspend fun generateTrainingPlan(request: GenerateTrainingPlanRequest): ApiResult<JobAcceptedResponse> =
        send(
            method = HttpMethod.Post,
            path = "/v1/plans/generate",
            body = encode(GeneratePlanBody.serializer(), request.body),
            auth = AuthMode.SESSION,
            serializer = JobAcceptedResponse.serializer()
        )

    public suspend fun getActivePlan(): ApiResult<TrainingPlan> =
        getSession("/v1/plans/active", TrainingPlan.serializer())

    public suspend fun getTrainingPlan(request: GetTrainingPlanRequest): ApiResult<TrainingPlan> =
        getSession(path("v1", "plans", request.params.id), TrainingPlan.serializer())

    public suspend fun stopTrainingPlan(request: StopTrainingPlanRequest): ApiResult<OkResponse> = send(
        method = HttpMethod.Post,
        path = path("v1", "plans", request.params.id, "stop"),
        auth = AuthMode.SESSION,
        serializer = OkResponse.serializer()
    )

    public suspend fun getPlannedWorkoutMoveOptions(
        request: GetPlannedWorkoutMoveOptionsRequest
    ): ApiResult<PlannedWorkoutMoveOptionsResponse> = getSession(
        path("v1", "plans", request.params.id, "workouts", request.params.workoutId, "move-options"),
        PlannedWorkoutMoveOptionsResponse.serializer()
    )

    public suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout> = send(
        method = HttpMethod.Patch,
        path = path("v1", "plans", request.params.id, "workouts", request.params.workoutId),
        body = encode(UpdatePlannedWorkoutBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = PlannedWorkout.serializer()
    )

    // Nutrition

    public suspend fun getNutritionTargets(request: GetNutritionTargetsRequest): ApiResult<NutritionTargetsResponse> =
        send(
            method = HttpMethod.Get,
            path = "/v1/nutrition/targets",
            query = listOf("from" to request.query.from, "to" to request.query.to),
            auth = AuthMode.SESSION,
            serializer = NutritionTargetsResponse.serializer()
        )

    public suspend fun getRefuel(): ApiResult<RefuelGuidance> =
        getSession("/v1/nutrition/refuel", RefuelGuidance.serializer())

    public suspend fun generateMealPlan(request: GenerateMealPlanRequest): ApiResult<JobAcceptedResponse> = send(
        method = HttpMethod.Post,
        path = "/v1/meal-plans/generate",
        body = encode(GenerateMealPlanBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = JobAcceptedResponse.serializer()
    )

    public suspend fun getCurrentMealPlan(): ApiResult<MealPlan> =
        getSession("/v1/meal-plans/current", MealPlan.serializer())

    public suspend fun getNextMealPlan(): ApiResult<MealPlan> = getSession("/v1/meal-plans/next", MealPlan.serializer())

    public suspend fun updateMealPlan(request: UpdateMealPlanRequest): ApiResult<MealPlan> = send(
        method = HttpMethod.Patch,
        path = path("v1", "meal-plans", request.params.id, "meals"),
        body = encode(UpdateMealPlanBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = MealPlan.serializer()
    )

    public suspend fun getRecipe(request: GetRecipeRequest): ApiResult<Recipe> =
        getSession(path("v1", "recipes", request.params.id), Recipe.serializer())

    public suspend fun listRecipes(request: ListRecipesRequest): ApiResult<RecipeListResponse> {
        val query = request.query
        val params = listOfNotNull(
            query.cursor?.let { "cursor" to it },
            query.limit?.let { "limit" to it.toString() },
            query.tag?.let { "tag" to it },
            query.search?.let { "search" to it }
        )
        return send(
            method = HttpMethod.Get,
            path = "/v1/recipes",
            query = params,
            auth = AuthMode.SESSION,
            serializer = RecipeListResponse.serializer()
        )
    }

    // Grocery

    public suspend fun listGroceryLists(request: ListGroceryListsRequest): ApiResult<GroceryListsResponse> = send(
        method = HttpMethod.Get,
        path = "/v1/grocery-lists",
        query = paginationQuery(request.query.cursor, request.query.limit),
        auth = AuthMode.SESSION,
        serializer = GroceryListsResponse.serializer()
    )

    public suspend fun createGroceryList(request: CreateGroceryListRequest): ApiResult<GroceryList> = send(
        method = HttpMethod.Post,
        path = "/v1/grocery-lists",
        body = encode(GroceryListCreateBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = GroceryList.serializer()
    )

    public suspend fun getGroceryList(request: GetGroceryListRequest): ApiResult<GroceryList> =
        getSession(path("v1", "grocery-lists", request.params.id), GroceryList.serializer())

    public suspend fun updateGroceryList(request: UpdateGroceryListRequest): ApiResult<GroceryList> = send(
        method = HttpMethod.Patch,
        path = path("v1", "grocery-lists", request.params.id),
        body = encode(GroceryListUpdateBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = GroceryList.serializer()
    )

    public suspend fun updateGroceryItem(request: UpdateGroceryItemRequest): ApiResult<GroceryItem> = send(
        method = HttpMethod.Patch,
        path = path("v1", "grocery-lists", request.params.id, "items", request.params.itemId),
        body = encode(GroceryItemUpdateBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = GroceryItem.serializer()
    )

    public suspend fun getGroceryEstimate(request: GetGroceryEstimateRequest): ApiResult<GroceryListEstimateResponse> {
        val query = listOfNotNull(
            request.query.retailer?.let { "retailer" to wire(Retailer.serializer(), it) }
        )
        return send(
            method = HttpMethod.Get,
            path = path("v1", "grocery-lists", request.params.id, "estimate"),
            query = query,
            auth = AuthMode.SESSION,
            serializer = GroceryListEstimateResponse.serializer()
        )
    }

    public suspend fun listPantry(request: ListPantryRequest): ApiResult<PantryListResponse> = send(
        method = HttpMethod.Get,
        path = "/v1/pantry",
        query = paginationQuery(request.query.cursor, request.query.limit),
        auth = AuthMode.SESSION,
        serializer = PantryListResponse.serializer()
    )

    public suspend fun createPantryItem(request: CreatePantryItemRequest): ApiResult<PantryItem> = send(
        method = HttpMethod.Post,
        path = "/v1/pantry",
        body = encode(PantryItemCreateBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = PantryItem.serializer()
    )

    public suspend fun updatePantryItem(request: UpdatePantryItemRequest): ApiResult<PantryItem> = send(
        method = HttpMethod.Patch,
        path = path("v1", "pantry", request.params.id),
        body = encode(PantryItemUpdateBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = PantryItem.serializer()
    )

    public suspend fun deletePantryItem(request: DeletePantryItemRequest): ApiResult<Unit> =
        sendUnit(HttpMethod.Delete, path("v1", "pantry", request.params.id), AuthMode.SESSION)

    public suspend fun createPrice(request: CreatePriceRequest): ApiResult<PriceObservation> = send(
        method = HttpMethod.Post,
        path = "/v1/prices",
        body = encode(PriceObservationCreateBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = PriceObservation.serializer()
    )

    public suspend fun scanReceipt(request: ScanReceiptRequest): ApiResult<JobAcceptedResponse> = send(
        method = HttpMethod.Post,
        path = "/v1/receipts",
        body = encode(ReceiptScanBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = JobAcceptedResponse.serializer()
    )

    public suspend fun listRetailers(request: ListRetailersRequest): ApiResult<RetailerListResponse> = send(
        method = HttpMethod.Get,
        path = "/v1/retailers",
        query = paginationQuery(request.query.cursor, request.query.limit),
        auth = AuthMode.SESSION,
        serializer = RetailerListResponse.serializer()
    )

    // Coach

    public suspend fun listCoachThreads(request: ListCoachThreadsRequest): ApiResult<CoachThreadListResponse> = send(
        method = HttpMethod.Get,
        path = "/v1/coach/threads",
        query = paginationQuery(request.query.cursor, request.query.limit),
        auth = AuthMode.SESSION,
        serializer = CoachThreadListResponse.serializer()
    )

    public suspend fun createCoachThread(request: CreateCoachThreadRequest): ApiResult<CoachThread> = send(
        method = HttpMethod.Post,
        path = "/v1/coach/threads",
        body = encode(CoachThreadCreateBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = CoachThread.serializer()
    )

    public suspend fun getCoachThread(request: GetCoachThreadRequest): ApiResult<CoachThreadDetail> =
        getSession(path("v1", "coach", "threads", request.params.id), CoachThreadDetail.serializer())

    /**
     * Starts the coach reply stream. The returned flow emits one [CoachStreamEvent] per SSE
     * `data:` frame as it arrives.
     */
    public suspend fun sendCoachMessage(request: SendCoachMessageRequest): ApiResult<Flow<CoachStreamEvent>> {
        val activeSession = session ?: return unauthorized()
        val token = activeSession.accessToken() ?: return unauthorized()
        val routePath = path("v1", "coach", "threads", request.params.id, "messages")
        val body = encode(SendCoachMessageBody.serializer(), request.body)
        return try {
            var response = performRaw(
                HttpMethod.Post,
                routePath,
                emptyList(),
                body,
                AuthMode.SESSION,
                token,
                streaming = true
            )
            if (response.status == HttpStatusCode.Unauthorized) {
                val failedBody = response.bodyAsText()
                when (refreshSession(token)) {
                    RefreshOutcome.Offline -> return ApiResult.Offline

                    RefreshOutcome.Rejected -> return parseError(response.status, failedBody)

                    RefreshOutcome.Refreshed -> {
                        val newToken = activeSession.accessToken() ?: return unauthorized()
                        response = performRaw(
                            HttpMethod.Post,
                            routePath,
                            emptyList(),
                            body,
                            AuthMode.SESSION,
                            newToken,
                            streaming = true
                        )
                    }
                }
            }
            if (!response.status.isSuccess()) {
                return parseError(response.status, response.bodyAsText())
            }
            ApiResult.Success(sseEvents(response))
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            ApiResult.Offline
        } catch (e: UnresolvedAddressException) {
            ApiResult.Offline
        } catch (e: SerializationException) {
            ApiResult.Error(ErrorCode.INTERNAL_ERROR, e.message ?: "Unexpected response format")
        }
    }

    public suspend fun listProposals(request: ListProposalsRequest): ApiResult<ProposalListResponse> {
        val query = request.query
        val params = listOfNotNull(
            query.cursor?.let { "cursor" to it },
            query.limit?.let { "limit" to it.toString() },
            query.kind?.let { "kind" to wire(ProposalKind.serializer(), it) },
            query.status?.let { "status" to wire(ProposalStatus.serializer(), it) }
        )
        return send(
            method = HttpMethod.Get,
            path = "/v1/proposals",
            query = params,
            auth = AuthMode.SESSION,
            serializer = ProposalListResponse.serializer()
        )
    }

    public suspend fun acceptProposal(request: AcceptProposalRequest): ApiResult<Proposal> = send(
        method = HttpMethod.Post,
        path = path("v1", "proposals", request.params.id, "accept"),
        auth = AuthMode.SESSION,
        serializer = Proposal.serializer()
    )

    public suspend fun rejectProposal(request: RejectProposalRequest): ApiResult<Proposal> = send(
        method = HttpMethod.Post,
        path = path("v1", "proposals", request.params.id, "reject"),
        body = encode(RejectProposalBody.serializer(), request.body),
        auth = AuthMode.SESSION,
        serializer = Proposal.serializer()
    )

    // Agents

    public suspend fun listAccessTokens(request: ListAccessTokensRequest): ApiResult<AccessTokenListResponse> = send(
        method = HttpMethod.Get,
        path = "/v1/access-tokens",
        query = paginationQuery(request.query.cursor, request.query.limit),
        auth = AuthMode.SESSION,
        serializer = AccessTokenListResponse.serializer()
    )

    public suspend fun createAccessToken(request: CreateAccessTokenRequest): ApiResult<AccessTokenCreateResponse> =
        send(
            method = HttpMethod.Post,
            path = "/v1/access-tokens",
            body = encode(AccessTokenCreateBody.serializer(), request.body),
            auth = AuthMode.SESSION,
            serializer = AccessTokenCreateResponse.serializer()
        )

    public suspend fun deleteAccessToken(request: DeleteAccessTokenRequest): ApiResult<Unit> =
        sendUnit(HttpMethod.Delete, path("v1", "access-tokens", request.params.id), AuthMode.SESSION)

    public suspend fun mcp(request: McpRequest, accessToken: String): ApiResult<McpResponse> = send(
        method = HttpMethod.Post,
        path = "/mcp",
        body = encode(McpRequestBody.serializer(), request.body),
        auth = AuthMode.ACCESS_TOKEN,
        tokenOverride = accessToken,
        serializer = McpResponse.serializer()
    )

    // System

    public suspend fun healthz(): ApiResult<HealthResponse> = send(
        method = HttpMethod.Get,
        path = "/healthz",
        auth = AuthMode.NONE,
        serializer = HealthResponse.serializer()
    )

    public suspend fun readyz(): ApiResult<ReadyResponse> = send(
        method = HttpMethod.Get,
        path = "/readyz",
        auth = AuthMode.NONE,
        serializer = ReadyResponse.serializer()
    )

    public suspend fun openapi(): ApiResult<OpenApiDocument> = send(
        method = HttpMethod.Get,
        path = "/v1/openapi.json",
        auth = AuthMode.NONE,
        serializer = OpenApiDocument.serializer()
    )

    public suspend fun getJob(request: GetJobRequest): ApiResult<Job> =
        getSession(path("v1", "jobs", request.params.id), Job.serializer())

    // Plumbing

    private suspend fun <R> getSession(routePath: String, serializer: KSerializer<R>): ApiResult<R> = send(
        method = HttpMethod.Get,
        path = routePath,
        auth = AuthMode.SESSION,
        serializer = serializer
    )

    private suspend fun <R> send(
        method: HttpMethod,
        path: String,
        auth: AuthMode,
        serializer: KSerializer<R>,
        query: List<Pair<String, String>> = emptyList(),
        body: String? = null,
        tokenOverride: String? = null,
        extraHeaders: List<Pair<String, String>> = emptyList()
    ): ApiResult<R> {
        val text = when (
            val result = execute(method, path, query, body, auth, tokenOverride, extraHeaders)
        ) {
            is ApiResult.Success -> result.data
            is ApiResult.Error -> return result
            is ApiResult.Offline -> return ApiResult.Offline
        }
        return try {
            ApiResult.Success(decode(serializer, text))
        } catch (e: SerializationException) {
            ApiResult.Error(ErrorCode.INTERNAL_ERROR, e.message ?: "Unexpected response format")
        } catch (e: IllegalArgumentException) {
            ApiResult.Error(ErrorCode.INTERNAL_ERROR, e.message ?: "Unexpected response format")
        }
    }

    private suspend fun sendUnit(method: HttpMethod, path: String, auth: AuthMode): ApiResult<Unit> =
        when (val result = execute(method, path, emptyList(), null, auth, null)) {
            is ApiResult.Success -> ApiResult.Success(Unit)
            is ApiResult.Error -> result
            is ApiResult.Offline -> ApiResult.Offline
        }

    private suspend fun execute(
        method: HttpMethod,
        path: String,
        query: List<Pair<String, String>>,
        body: String?,
        auth: AuthMode,
        tokenOverride: String?,
        extraHeaders: List<Pair<String, String>> = emptyList()
    ): ApiResult<String> {
        val token = when (auth) {
            AuthMode.SESSION -> session?.accessToken() ?: return unauthorized()
            AuthMode.ACCESS_TOKEN, AuthMode.WEBHOOK -> tokenOverride
            AuthMode.NONE -> null
        }
        return try {
            var response = performRaw(method, path, query, body, auth, token, extraHeaders = extraHeaders)
            if (auth == AuthMode.SESSION && response.status == HttpStatusCode.Unauthorized) {
                val failedBody = response.bodyAsText()
                when (refreshSession(token)) {
                    RefreshOutcome.Offline -> return ApiResult.Offline

                    RefreshOutcome.Rejected -> return parseError(response.status, failedBody)

                    RefreshOutcome.Refreshed -> {
                        val refreshedToken = session?.accessToken() ?: return unauthorized()
                        response = performRaw(
                            method,
                            path,
                            query,
                            body,
                            auth,
                            refreshedToken,
                            extraHeaders = extraHeaders
                        )
                    }
                }
            }
            if (response.status.isSuccess()) {
                val text = if (response.status == HttpStatusCode.NoContent) "" else response.bodyAsText()
                ApiResult.Success(text)
            } else {
                parseError(response.status, response.bodyAsText())
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            ApiResult.Offline
        } catch (e: UnresolvedAddressException) {
            ApiResult.Offline
        }
    }

    private suspend fun performRaw(
        method: HttpMethod,
        routePath: String,
        query: List<Pair<String, String>>,
        body: String?,
        auth: AuthMode,
        token: String?,
        streaming: Boolean = false,
        extraHeaders: List<Pair<String, String>> = emptyList()
    ): HttpResponse = httpClient.request {
        this.method = method
        url {
            takeFrom(baseUrl)
            encodedPath = encodedPath.trimEnd('/') + routePath
            query.forEach { (name, value) -> parameters.append(name, value) }
        }
        if (streaming) {
            timeout {
                requestTimeoutMillis = STREAM_TIMEOUT_MS
                socketTimeoutMillis = STREAM_TIMEOUT_MS
            }
        }
        if (body != null) {
            headers.append(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            setBody(body)
        }
        when (auth) {
            AuthMode.NONE -> Unit

            AuthMode.SESSION, AuthMode.ACCESS_TOKEN ->
                if (token != null) headers.append(HttpHeaders.Authorization, "Bearer $token")

            AuthMode.WEBHOOK ->
                if (token != null) headers.append("X-Webhook-Signature", token)
        }
        extraHeaders.forEach { (name, value) -> headers.append(name, value) }
    }

    private suspend fun refreshSession(failedAccessToken: String?): RefreshOutcome = refreshMutex.withLock {
        val activeSession = session ?: return@withLock RefreshOutcome.Rejected
        val currentToken = activeSession.accessToken()
        if (currentToken != null && currentToken != failedAccessToken) {
            return@withLock RefreshOutcome.Refreshed
        }
        val refreshToken = activeSession.refreshToken() ?: return@withLock RefreshOutcome.Rejected
        val body = encode(RefreshTokenBody.serializer(), RefreshTokenBody(refreshToken))
        try {
            val response = performRaw(
                HttpMethod.Post,
                "/v1/auth/refresh",
                emptyList(),
                body,
                AuthMode.NONE,
                null
            )
            if (response.status.isSuccess()) {
                val tokens = decode(AuthTokens.serializer(), response.bodyAsText())
                activeSession.updateTokens(tokens)
                RefreshOutcome.Refreshed
            } else {
                response.bodyAsText()
                if (response.status == HttpStatusCode.Unauthorized) {
                    activeSession.clearTokens()
                }
                RefreshOutcome.Rejected
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            RefreshOutcome.Offline
        } catch (e: UnresolvedAddressException) {
            RefreshOutcome.Offline
        } catch (e: SerializationException) {
            RefreshOutcome.Rejected
        } catch (e: IllegalArgumentException) {
            RefreshOutcome.Rejected
        }
    }

    private suspend fun parseError(status: HttpStatusCode, text: String): ApiResult.Error = try {
        val errorBody = decode(ErrorBody.serializer(), text)
        ApiResult.Error(errorBody.error.code, errorBody.error.message, errorBody.error.details)
    } catch (e: SerializationException) {
        ApiResult.Error(ErrorCode.INTERNAL_ERROR, "HTTP ${status.value}")
    } catch (e: IllegalArgumentException) {
        ApiResult.Error(ErrorCode.INTERNAL_ERROR, "HTTP ${status.value}")
    }

    private fun sseEvents(response: HttpResponse): Flow<CoachStreamEvent> = flow {
        try {
            val channel = response.bodyAsChannel()
            val data = StringBuilder()
            while (!channel.isClosedForRead) {
                val line = channel.readLine(LineEnding.Lenient) ?: break
                when {
                    line.isEmpty() -> {
                        if (data.isNotEmpty()) {
                            emit(decode(CoachStreamEvent.serializer(), data.toString()))
                            data.clear()
                        }
                    }

                    line.startsWith("data:") -> {
                        val value = line.removePrefix("data:").removePrefix(" ")
                        if (data.isNotEmpty()) data.append('\n')
                        data.append(value)
                    }

                    line.startsWith(":") -> Unit
                }
            }
            if (data.isNotEmpty()) {
                emit(decode(CoachStreamEvent.serializer(), data.toString()))
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: SerializationException) {
            emit(
                CoachStreamEvent.ErrorEvent(
                    ApiError(ErrorCode.INTERNAL_ERROR, "Unexpected response format")
                )
            )
        } catch (e: IllegalArgumentException) {
            emit(
                CoachStreamEvent.ErrorEvent(
                    ApiError(ErrorCode.INTERNAL_ERROR, "Unexpected response format")
                )
            )
        } catch (e: IOException) {
            emit(
                CoachStreamEvent.ErrorEvent(
                    ApiError(ErrorCode.INTERNAL_ERROR, "The coach reply was interrupted")
                )
            )
        } catch (e: UnresolvedAddressException) {
            emit(
                CoachStreamEvent.ErrorEvent(
                    ApiError(ErrorCode.INTERNAL_ERROR, "The coach reply was interrupted")
                )
            )
        }
    }

    /** Sends one stored offline write with session auth and single-flight refresh. */
    public suspend fun replay(
        method: String,
        path: String,
        body: String?,
        idempotencyKey: String? = null
    ): ApiResult<Unit> {
        val httpMethod = when (method.uppercase()) {
            "GET" -> HttpMethod.Get

            "POST" -> HttpMethod.Post

            "PUT" -> HttpMethod.Put

            "PATCH" -> HttpMethod.Patch

            "DELETE" -> HttpMethod.Delete

            else -> return ApiResult.Error(
                ErrorCode.VALIDATION_ERROR,
                "Unsupported outbox method $method"
            )
        }
        val extraHeaders = idempotencyKey?.let { listOf(IDEMPOTENCY_KEY_HEADER to it) }.orEmpty()
        return when (
            val result = execute(httpMethod, path, emptyList(), body, AuthMode.SESSION, null, extraHeaders)
        ) {
            is ApiResult.Success -> ApiResult.Success(Unit)
            is ApiResult.Error -> result
            is ApiResult.Offline -> ApiResult.Offline
        }
    }

    private fun unauthorized(): ApiResult.Error = ApiResult.Error(ErrorCode.UNAUTHORIZED, "Not signed in")

    private fun <T> encode(serializer: KSerializer<T>, value: T): String =
        FuelstrideJson.encodeToString(serializer, value)

    private fun <T> decode(serializer: KSerializer<T>, text: String): T =
        FuelstrideJson.decodeFromString(serializer, text)

    private fun <T> wire(serializer: KSerializer<T>, value: T): String =
        FuelstrideJson.encodeToString(serializer, value).trim('"')

    private fun paginationQuery(cursor: String?, limit: Int?): List<Pair<String, String>> = listOfNotNull(
        cursor?.let { "cursor" to it },
        limit?.let { "limit" to it.toString() }
    )

    private fun path(vararg segments: String): String =
        segments.joinToString(separator = "/", prefix = "/") { it.encodeURLPathPart() }

    private fun SourceId.wire(): String = wire(SourceId.serializer(), this)

    private companion object {
        private const val STREAM_TIMEOUT_MS: Long = 300_000
        private const val IDEMPOTENCY_KEY_HEADER: String = "Idempotency-Key"
    }
}
