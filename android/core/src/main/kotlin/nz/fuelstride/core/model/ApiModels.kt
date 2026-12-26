@file:Suppress("LongParameterList")

package nz.fuelstride.core.model

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonClassDiscriminator
import kotlinx.serialization.json.JsonElement

@Serializable
public data class ApiError(
    public val code: ErrorCode,
    public val message: String,
    public val details: JsonElement? = null
)

@Serializable
public data class ErrorBody(public val error: ApiError)

@Serializable
public data class OkResponse(public val ok: Boolean)

@Serializable
public data class JobAcceptedResponse(public val jobId: String)

@Serializable
public data class Job(
    public val id: String,
    public val kind: String,
    public val status: JobStatus,
    public val createdAt: String,
    public val startedAt: String? = null,
    public val finishedAt: String? = null,
    public val error: ApiError? = null,
    public val result: JsonElement? = null
)

@Serializable
public data class HealthResponse(public val status: HealthStatus)

@Serializable
public data class ReadyResponse(public val status: ReadyStatus)

@Serializable
public data class OpenApiDocument(
    public val openapi: String,
    public val info: JsonElement,
    public val paths: JsonElement
)

@Serializable
public data class AuthTokens(public val accessToken: String, public val refreshToken: String)

@Serializable
public data class RequestOtpBody(public val email: String)

@Serializable
public data class VerifyOtpBody(public val email: String, public val code: String)

@Serializable
public data class RefreshTokenBody(public val refreshToken: String)

@Serializable
public data class LogoutBody(public val refreshToken: String)

@Serializable
public data class VerifyOtpResponse(
    public val accessToken: String,
    public val refreshToken: String,
    public val user: User
)

/** Which ways to sign in the server has switched on. */
@Serializable
public data class SignInMethodsResponse(public val google: Boolean, public val emailCode: Boolean)

@Serializable
public data class StartGoogleSignInBody(public val codeChallenge: String)

@Serializable
public data class StartGoogleSignInResponse(public val authorizationUrl: String, public val state: String)

@Serializable
public data class CompleteGoogleSignInBody(public val code: String, public val codeVerifier: String)

@Serializable
public data class MeResponse(public val user: User, public val profile: Profile)

@Serializable
public data class UpdateMeBody(
    public val displayName: String? = null,
    public val birthYear: Int? = null,
    public val sex: Sex? = null,
    public val heightCm: Double? = null,
    public val weightKg: Double? = null,
    public val timeZone: String? = null,
    public val locale: String? = null,
    public val energyUnit: EnergyUnit? = null,
    public val dietary: DietaryPrefs? = null,
    public val householdSize: Int? = null,
    public val weeklyGroceryBudgetCents: Long? = null
)

@Serializable
public data class UpdateConsentBody(public val aiProcessing: Boolean, public val aiSources: List<SourceId>)

@Serializable
public data class AiSettingsResponse(
    public val provider: AiProvider?,
    public val keySet: Boolean,
    public val keyHint: String?,
    public val source: AiKeySource,
    public val updatedAt: String?
)

@Serializable
public data class UpdateAiSettingsBody(public val provider: AiProvider, public val apiKey: String)

@Serializable
public data class AccountExportResponse(
    public val exportedAt: String,
    public val user: User,
    public val profile: Profile,
    public val consent: Consent,
    public val goals: List<Goal>,
    public val workouts: List<Workout>,
    public val samples: List<MetricSample>,
    public val sleepSessions: List<SleepSession>,
    public val dailySummaries: List<DailySummary>,
    public val trainingPlans: List<TrainingPlan>,
    public val mealPlans: List<MealPlan>,
    public val recipes: List<Recipe>,
    public val groceryLists: List<GroceryList>,
    public val pantryItems: List<PantryItem>,
    public val priceObservations: List<PriceObservation>,
    public val proposals: List<Proposal>
)

@Serializable
public data class IdParams(public val id: String)

@Serializable
public data class PaginationQuery(public val cursor: String? = null, public val limit: Int? = null)

@Serializable
public data class GoalParams(public val id: String)

@Serializable
public data class GoalListQuery(
    public val cursor: String? = null,
    public val limit: Int? = null,
    public val kind: GoalKind? = null,
    public val status: GoalStatus? = null
)

@Serializable
public data class GoalCreateBody(
    public val kind: GoalKind,
    public val title: String,
    public val sport: Sport? = null,
    public val targetDate: String? = null,
    public val targetValue: Double? = null,
    public val availability: GoalAvailability,
    public val constraints: List<String>
)

@Serializable
public data class GoalUpdateBody(
    public val kind: GoalKind? = null,
    public val title: String? = null,
    public val sport: Sport? = null,
    public val targetDate: String? = null,
    public val targetValue: Double? = null,
    public val availability: GoalAvailability? = null,
    public val constraints: List<String>? = null,
    public val status: GoalStatus? = null,
    public val clear: List<GoalClearableField>? = null
)

/** The optional values of a goal that an update can remove. */
@Serializable
public enum class GoalClearableField {
    @SerialName("sport")
    SPORT,

    @SerialName("targetDate")
    TARGET_DATE,

    @SerialName("targetValue")
    TARGET_VALUE
}

/** The goal targets, meal plans and the coach work from; null when no goal is active. */
@Serializable
public data class GoalCurrentResponse(public val goal: Goal?)

@Serializable
public data class GoalListResponse(public val items: List<Goal>, public val nextCursor: String?)

@Serializable
public data class IngestDeletion(public val kind: IngestRecordKind, public val sourceRecordId: String)

@Serializable
public data class IngestBatchBody(
    public val workouts: List<Workout>? = null,
    public val samples: List<MetricSample>? = null,
    public val sleep: List<SleepSession>? = null,
    public val deletions: List<IngestDeletion>? = null
)

@Serializable
public data class IngestBatchResponse(public val workouts: Int, public val samples: Int, public val sleep: Int)

@Serializable
public data class ImportFileBody(
    public val filename: String,
    public val format: ImportFormat,
    public val contentBase64: String
)

@Serializable
public data class WorkoutListQuery(
    public val cursor: String? = null,
    public val limit: Int? = null,
    public val from: String? = null,
    public val to: String? = null,
    public val source: SourceId? = null,
    public val sport: Sport? = null
)

@Serializable
public data class WorkoutListResponse(public val items: List<Workout>, public val nextCursor: String?)

@Serializable
public data class DailyQuery(public val from: String, public val to: String)

@Serializable
public data class DailyResponse(public val from: String, public val to: String, public val days: List<DailySummary>)

@Serializable
public data class FitnessTrendDay(
    public val date: String,
    public val fitness: Double,
    public val fatigue: Double,
    public val form: Double
)

@Serializable
public data class FitnessTrendResponse(
    public val from: String,
    public val to: String,
    public val days: List<FitnessTrendDay>
)

@Serializable
public data class TrainingInsightWeek(
    public val weekStart: String,
    public val load: Double,
    public val plannedLoad: Double? = null
)

@Serializable
public data class TrainingInsightsResponse(
    public val generatedAt: String,
    public val averageWeeklyLoad: Double,
    public val weeks: List<TrainingInsightWeek>
)

@Serializable
public data class ProviderParams(public val provider: SourceId)

@Serializable
public data class Connection(
    public val provider: SourceId,
    public val status: ConnectionStatus,
    public val available: Boolean,
    public val connectMethod: ConnectMethod,
    public val attribution: String?,
    public val policyNote: String?,
    public val connectedAt: String? = null,
    public val lastSyncedAt: String? = null
)

@Serializable
public data class ConnectionKeyBody(public val apiKey: String) {
    /** Never print the key. */
    override fun toString(): String = "ConnectionKeyBody(apiKey=redacted)"
}

@Serializable
public data class ConnectionListResponse(public val items: List<Connection>, public val nextCursor: String?)

@Serializable
public data class ConnectionStartResponse(public val authorizationUrl: String, public val state: String)

@Serializable
public data class ConnectionCallbackQuery(
    public val code: String? = null,
    public val state: String,
    public val error: String? = null
)

@Serializable
public data class GeneratePlanBody(public val goalId: String)

@Serializable
public data class TrainingPlanParams(public val id: String)

@Serializable
public data class PlannedWorkoutParams(public val id: String, public val workoutId: String)

@Serializable
public data class UpdatePlannedWorkoutBody(
    public val status: PlannedWorkoutStatus? = null,
    public val date: String? = null,
    public val completedWorkoutId: String? = null
)

/** The days a planned session may move to; [message] says why there is none. */
@Serializable
public data class PlannedWorkoutMoveOptionsResponse(
    public val workoutId: String,
    public val date: String,
    public val dates: List<String>,
    public val message: String? = null
)

@Serializable
public data class GetPlannedWorkoutMoveOptionsRequest(public val params: PlannedWorkoutParams)

@Serializable
public data class NutritionTargetsQuery(public val from: String, public val to: String)

@Serializable
public data class NutritionTargetsResponse(
    public val from: String,
    public val to: String,
    public val targets: List<NutritionTargets>
)

@Serializable
public data class GenerateMealPlanBody(public val weekStart: String)

@Serializable
public data class MealPlanParams(public val id: String)

@Serializable
public data class UpdateMealPlanBody(
    public val date: String,
    public val slot: MealSlot,
    public val recipeId: String? = null,
    public val servings: Double? = null
)

@Serializable
public data class RecipeListQuery(
    public val cursor: String? = null,
    public val limit: Int? = null,
    public val tag: String? = null,
    public val search: String? = null
)

@Serializable
public data class RecipeListResponse(public val items: List<Recipe>, public val nextCursor: String?)

@Serializable
public data class RetailerInfo(
    public val id: Retailer,
    public val displayName: String,
    public val hasMemberPricing: Boolean,
    public val searchUrlTemplate: String? = null
)

@Serializable
public data class GroceryListCreateBody(
    public val title: String,
    public val mealPlanId: String? = null,
    public val retailer: Retailer? = null,
    public val mealPlan: MealPlan? = null,
    public val recipes: List<Recipe>? = null
)

@Serializable
public data class GroceryListUpdateBody(public val title: String? = null, public val retailer: Retailer? = null)

@Serializable
public data class GroceryListParams(public val id: String)

@Serializable
public data class GroceryItemParams(public val id: String, public val itemId: String)

@Serializable
public data class GroceryItemUpdateBody(
    public val version: Int,
    public val checked: Boolean? = null,
    public val quantity: Double? = null
)

@Serializable
public data class GroceryListItemEstimate(
    public val itemId: String,
    public val estimate: PriceEstimate,
    public val ageDays: Int? = null
)

@Serializable
public data class EstimateCounts(
    public val ownPrice: Int,
    public val feed: Int,
    public val nationalAverage: Int,
    public val none: Int
)

@Serializable
public data class RetailerEstimate(
    public val retailer: Retailer,
    public val totalCents: Long,
    public val pricedCount: Int,
    public val estimatedCount: Int,
    public val noPriceCount: Int,
    public val counts: EstimateCounts,
    public val items: List<GroceryListItemEstimate>
)

@Serializable
public data class GroceryListEstimateResponse(
    public val listId: String,
    public val totalCents: Long,
    public val items: List<GroceryListItemEstimate>,
    public val retailers: List<RetailerEstimate>
)

@Serializable
public data class GroceryListEstimateQuery(public val retailer: Retailer? = null)

@Serializable
public data class GroceryListsResponse(public val items: List<GroceryList>, public val nextCursor: String?)

@Serializable
public data class PantryItemCreateBody(
    public val name: String,
    public val quantity: Double,
    public val unit: QuantityUnit,
    public val expiresOn: String? = null
)

@Serializable
public data class PantryItemUpdateBody(
    public val name: String? = null,
    public val quantity: Double? = null,
    public val unit: QuantityUnit? = null,
    public val expiresOn: String? = null
)

@Serializable
public data class PantryListResponse(public val items: List<PantryItem>, public val nextCursor: String?)

@Serializable
public data class PriceObservationCreateBody(
    public val name: String,
    public val brand: String? = null,
    public val barcode: String? = null,
    public val retailer: Retailer,
    public val storeName: String? = null,
    public val packSize: Double,
    public val packUnit: String,
    public val priceCents: Long,
    public val unitPriceCents: Long,
    public val unitPriceBasis: UnitPriceBasis,
    public val memberPriceCents: Long? = null,
    public val multiBuy: MultiBuy? = null,
    public val isSpecial: Boolean,
    public val validFrom: String? = null,
    public val validTo: String? = null,
    public val origin: PriceOrigin? = null,
    public val observedAt: String? = null
)

@Serializable
public data class ReceiptScanBody(
    public val imageBase64: String,
    public val mediaType: ReceiptMediaType,
    public val retailer: Retailer? = null,
    public val storeName: String? = null
)

@Serializable
public data class RetailerListResponse(public val items: List<RetailerInfo>, public val nextCursor: String?)

@Serializable
public data class CoachThreadParams(public val id: String)

@Serializable
public data class CoachMessage(
    public val id: String,
    public val threadId: String,
    public val role: CoachMessageRole,
    public val content: String,
    public val createdAt: String
)

@Serializable
public data class CoachThread(
    public val id: String,
    public val userId: String,
    public val title: String,
    public val createdAt: String,
    public val updatedAt: String
)

@Serializable
public data class CoachThreadDetail(
    public val id: String,
    public val userId: String,
    public val title: String,
    public val createdAt: String,
    public val updatedAt: String,
    public val messages: List<CoachMessage>
)

@Serializable
public data class CoachThreadCreateBody(public val title: String? = null)

@Serializable
public data class CoachThreadListResponse(public val items: List<CoachThread>, public val nextCursor: String?)

@Serializable
public data class SendCoachMessageBody(public val content: String)

@Serializable
@OptIn(ExperimentalSerializationApi::class)
@JsonClassDiscriminator("type")
public sealed interface CoachStreamEvent {
    @Serializable
    @SerialName("text_delta")
    public data class TextDelta(public val delta: String) : CoachStreamEvent

    @Serializable
    @SerialName("tool_activity")
    public data class ToolActivity(
        public val tool: String,
        public val status: ToolActivityStatus,
        public val summary: String? = null
    ) : CoachStreamEvent

    @Serializable
    @SerialName("proposal")
    public data class ProposalEvent(public val proposal: Proposal) : CoachStreamEvent

    @Serializable
    @SerialName("done")
    public data class Done(public val messageId: String) : CoachStreamEvent

    @Serializable
    @SerialName("error")
    public data class ErrorEvent(public val error: ApiError) : CoachStreamEvent
}

@Serializable
public data class ProposalListQuery(
    public val cursor: String? = null,
    public val limit: Int? = null,
    public val kind: ProposalKind? = null,
    public val status: ProposalStatus? = null
)

@Serializable
public data class ProposalListResponse(public val items: List<Proposal>, public val nextCursor: String?)

@Serializable
public data class ProposalParams(public val id: String)

@Serializable
public data class RejectProposalBody(public val reason: String? = null)

@Serializable
public data class AccessToken(
    public val id: String,
    public val name: String,
    public val scopes: List<AccessTokenScope>,
    public val createdAt: String,
    public val lastUsedAt: String? = null
)

@Serializable
public data class AccessTokenListResponse(public val items: List<AccessToken>, public val nextCursor: String?)

@Serializable
public data class AccessTokenCreateBody(public val name: String, public val scopes: List<AccessTokenScope>)

@Serializable
public data class AccessTokenCreateResponse(public val token: AccessToken, public val secret: String)

@Serializable
public data class AccessTokenParams(public val id: String)

@Serializable
public data class McpRequestBody(
    public val jsonrpc: String,
    public val id: JsonElement? = null,
    public val method: String,
    public val params: JsonElement? = null
)

@Serializable
public data class McpError(public val code: Int, public val message: String, public val data: JsonElement? = null)

@Serializable
public data class McpResponse(
    public val jsonrpc: String,
    public val id: JsonElement,
    public val result: JsonElement? = null,
    public val error: McpError? = null
)

@Serializable
public data class RequestOtpRequest(public val body: RequestOtpBody)

@Serializable
public data class VerifyOtpRequest(public val body: VerifyOtpBody)

@Serializable
public data class StartGoogleSignInRequest(public val body: StartGoogleSignInBody)

@Serializable
public data class CompleteGoogleSignInRequest(public val body: CompleteGoogleSignInBody)

@Serializable
public data class RefreshTokenRequest(public val body: RefreshTokenBody)

@Serializable
public data class LogoutRequest(public val body: LogoutBody)

@Serializable
public data class UpdateMeRequest(public val body: UpdateMeBody)

@Serializable
public data class UpdateConsentRequest(public val body: UpdateConsentBody)

@Serializable
public data class UpdateAiSettingsRequest(public val body: UpdateAiSettingsBody)

@Serializable
public data class ListGoalsRequest(public val query: GoalListQuery)

@Serializable
public data class CreateGoalRequest(public val body: GoalCreateBody)

@Serializable
public data class UpdateGoalRequest(public val params: GoalParams, public val body: GoalUpdateBody)

@Serializable
public data class DeleteGoalRequest(public val params: GoalParams)

@Serializable
public data class IngestBatchRequest(public val body: IngestBatchBody)

@Serializable
public data class ImportFileRequest(public val body: ImportFileBody)

@Serializable
public data class ListWorkoutsRequest(public val query: WorkoutListQuery)

@Serializable
public data class GetWorkoutRequest(public val params: IdParams)

@Serializable
public data class GetDailyRequest(public val query: DailyQuery)

@Serializable
public data class GetFitnessTrendRequest(public val query: DailyQuery)

@Serializable
public data class ListConnectionsRequest(public val query: PaginationQuery)

@Serializable
public data class SetConnectionKeyRequest(public val params: ProviderParams, public val body: ConnectionKeyBody)

@Serializable
public data class StartConnectionRequest(public val params: ProviderParams)

@Serializable
public data class ConnectionCallbackRequest(
    public val params: ProviderParams,
    public val query: ConnectionCallbackQuery
)

@Serializable
public data class DeleteConnectionRequest(public val params: ProviderParams)

@Serializable
public data class ProviderWebhookRequest(public val params: ProviderParams, public val body: Map<String, JsonElement>)

@Serializable
public data class GenerateTrainingPlanRequest(public val body: GeneratePlanBody)

@Serializable
public data class GetTrainingPlanRequest(public val params: TrainingPlanParams)

@Serializable
public data class StopTrainingPlanRequest(public val params: TrainingPlanParams)

@Serializable
public data class UpdatePlannedWorkoutRequest(
    public val params: PlannedWorkoutParams,
    public val body: UpdatePlannedWorkoutBody
)

@Serializable
public data class GetNutritionTargetsRequest(public val query: NutritionTargetsQuery)

@Serializable
public data class GenerateMealPlanRequest(public val body: GenerateMealPlanBody)

@Serializable
public data class UpdateMealPlanRequest(public val params: MealPlanParams, public val body: UpdateMealPlanBody)

@Serializable
public data class GetRecipeRequest(public val params: IdParams)

@Serializable
public data class ListRecipesRequest(public val query: RecipeListQuery)

@Serializable
public data class ListGroceryListsRequest(public val query: PaginationQuery)

@Serializable
public data class CreateGroceryListRequest(public val body: GroceryListCreateBody)

@Serializable
public data class GetGroceryListRequest(public val params: GroceryListParams)

@Serializable
public data class UpdateGroceryListRequest(public val params: GroceryListParams, public val body: GroceryListUpdateBody)

@Serializable
public data class UpdateGroceryItemRequest(public val params: GroceryItemParams, public val body: GroceryItemUpdateBody)

@Serializable
public data class GetGroceryEstimateRequest(
    public val params: GroceryListParams,
    public val query: GroceryListEstimateQuery = GroceryListEstimateQuery()
)

@Serializable
public data class ListPantryRequest(public val query: PaginationQuery)

@Serializable
public data class CreatePantryItemRequest(public val body: PantryItemCreateBody)

@Serializable
public data class UpdatePantryItemRequest(public val params: IdParams, public val body: PantryItemUpdateBody)

@Serializable
public data class DeletePantryItemRequest(public val params: IdParams)

@Serializable
public data class CreatePriceRequest(public val body: PriceObservationCreateBody)

@Serializable
public data class ScanReceiptRequest(public val body: ReceiptScanBody)

@Serializable
public data class ListRetailersRequest(public val query: PaginationQuery)

@Serializable
public data class ListCoachThreadsRequest(public val query: PaginationQuery)

@Serializable
public data class CreateCoachThreadRequest(public val body: CoachThreadCreateBody)

@Serializable
public data class GetCoachThreadRequest(public val params: CoachThreadParams)

@Serializable
public data class SendCoachMessageRequest(public val params: CoachThreadParams, public val body: SendCoachMessageBody)

@Serializable
public data class ListProposalsRequest(public val query: ProposalListQuery)

@Serializable
public data class AcceptProposalRequest(public val params: ProposalParams)

@Serializable
public data class RejectProposalRequest(public val params: ProposalParams, public val body: RejectProposalBody)

@Serializable
public data class ListAccessTokensRequest(public val query: PaginationQuery)

@Serializable
public data class CreateAccessTokenRequest(public val body: AccessTokenCreateBody)

@Serializable
public data class DeleteAccessTokenRequest(public val params: AccessTokenParams)

@Serializable
public data class McpRequest(public val body: McpRequestBody)

@Serializable
public data class GetJobRequest(public val params: IdParams)
