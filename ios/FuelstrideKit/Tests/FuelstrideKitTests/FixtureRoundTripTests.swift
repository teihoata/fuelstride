import Foundation
import Testing
@testable import FuelstrideKit

protocol FixtureRoundTrip: Codable {
    static func roundTrip(_ data: Data) throws -> Data
}

extension FixtureRoundTrip {
    static func roundTrip(_ data: Data) throws -> Data {
        let model = try StrictJSONDecoder().decode(Self.self, from: data)
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return try encoder.encode(model)
    }
}

extension Array: FixtureRoundTrip where Element: Codable {}

extension User: FixtureRoundTrip {}
extension DietaryPrefs: FixtureRoundTrip {}
extension Profile: FixtureRoundTrip {}
extension GoalAvailability: FixtureRoundTrip {}
extension Goal: FixtureRoundTrip {}
extension Consent: FixtureRoundTrip {}
extension Workout: FixtureRoundTrip {}
extension MetricSample: FixtureRoundTrip {}
extension SleepStages: FixtureRoundTrip {}
extension SleepSession: FixtureRoundTrip {}
extension ReadinessDriver: FixtureRoundTrip {}
extension Readiness: FixtureRoundTrip {}
extension DailySummary: FixtureRoundTrip {}
extension WorkoutStep: FixtureRoundTrip {}
extension PlannedWorkout: FixtureRoundTrip {}
extension PlannedWorkoutMoveOptionsResponse: FixtureRoundTrip {}
extension PlanWeek: FixtureRoundTrip {}
extension PlanGenerator: FixtureRoundTrip {}
extension TrainingPlan: FixtureRoundTrip {}
extension NutritionTargets: FixtureRoundTrip {}
extension Nutrition: FixtureRoundTrip {}
extension Ingredient: FixtureRoundTrip {}
extension Recipe: FixtureRoundTrip {}
extension RefuelGuidance: FixtureRoundTrip {}
extension WeeklyReview: FixtureRoundTrip {}
extension MealEntry: FixtureRoundTrip {}
extension MealPlanDay: FixtureRoundTrip {}
extension MealPlan: FixtureRoundTrip {}
extension PriceEstimate: FixtureRoundTrip {}
extension GroceryItem: FixtureRoundTrip {}
extension GroceryList: FixtureRoundTrip {}
extension PantryItem: FixtureRoundTrip {}
extension MultiBuy: FixtureRoundTrip {}
extension PriceObservation: FixtureRoundTrip {}
extension Proposal: FixtureRoundTrip {}
extension RequestOtpBody: FixtureRoundTrip {}
extension VerifyOtpBody: FixtureRoundTrip {}
extension SignInMethodsResponse: FixtureRoundTrip {}
extension StartGoogleSignInBody: FixtureRoundTrip {}
extension StartGoogleSignInResponse: FixtureRoundTrip {}
extension CompleteGoogleSignInBody: FixtureRoundTrip {}
extension RefreshTokenBody: FixtureRoundTrip {}
extension LogoutBody: FixtureRoundTrip {}
extension AuthTokens: FixtureRoundTrip {}
extension VerifyOtpResponse: FixtureRoundTrip {}
extension MeResponse: FixtureRoundTrip {}
extension UpdateMeBody: FixtureRoundTrip {}
extension UpdateConsentBody: FixtureRoundTrip {}
extension UpdateAiSettingsBody: FixtureRoundTrip {}
extension AiSettingsResponse: FixtureRoundTrip {}
extension GoalCurrentResponse: FixtureRoundTrip {}
extension AccountExportResponse: FixtureRoundTrip {}
extension GoalCreateBody: FixtureRoundTrip {}
extension GoalUpdateBody: FixtureRoundTrip {}
extension IngestBatchBody: FixtureRoundTrip {}
extension IngestDeletion: FixtureRoundTrip {}
extension IngestRecordKind: FixtureRoundTrip {}
extension IngestBatchResponse: FixtureRoundTrip {}
extension ImportFileBody: FixtureRoundTrip {}
extension DailyResponse: FixtureRoundTrip {}
extension TrainingInsightWeek: FixtureRoundTrip {}
extension TrainingInsightsResponse: FixtureRoundTrip {}
extension FitnessTrendDay: FixtureRoundTrip {}
extension FitnessTrendResponse: FixtureRoundTrip {}
extension Connection: FixtureRoundTrip {}
extension ConnectionStartResponse: FixtureRoundTrip {}
extension GeneratePlanBody: FixtureRoundTrip {}
extension UpdatePlannedWorkoutBody: FixtureRoundTrip {}
extension GenerateMealPlanBody: FixtureRoundTrip {}
extension UpdateMealPlanBody: FixtureRoundTrip {}
extension NutritionTargetsResponse: FixtureRoundTrip {}
extension GroceryListCreateBody: FixtureRoundTrip {}
extension GroceryListUpdateBody: FixtureRoundTrip {}
extension GroceryItemUpdateBody: FixtureRoundTrip {}
extension GroceryEstimateItem: FixtureRoundTrip {}
extension GroceryListEstimateResponse: FixtureRoundTrip {}
extension PantryItemCreateBody: FixtureRoundTrip {}
extension PantryItemUpdateBody: FixtureRoundTrip {}
extension PriceObservationCreateBody: FixtureRoundTrip {}
extension ReceiptScanBody: FixtureRoundTrip {}
extension CoachThread: FixtureRoundTrip {}
extension CoachMessage: FixtureRoundTrip {}
extension CoachThreadDetail: FixtureRoundTrip {}
extension CoachThreadCreateBody: FixtureRoundTrip {}
extension SendCoachMessageBody: FixtureRoundTrip {}
extension RejectProposalBody: FixtureRoundTrip {}
extension CoachStreamEvent: FixtureRoundTrip {}
extension AccessToken: FixtureRoundTrip {}
extension AccessTokenCreateBody: FixtureRoundTrip {}
extension AccessTokenCreateResponse: FixtureRoundTrip {}
extension McpRequestID: FixtureRoundTrip {}
extension McpResponseID: FixtureRoundTrip {}
extension McpRequestBody: FixtureRoundTrip {}
extension McpError: FixtureRoundTrip {}
extension McpResponse: FixtureRoundTrip {}
extension OkResponse: FixtureRoundTrip {}
extension JobAcceptedResponse: FixtureRoundTrip {}
extension Job: FixtureRoundTrip {}
extension HealthResponse: FixtureRoundTrip {}
extension ReadyResponse: FixtureRoundTrip {}
extension OpenApiDocument: FixtureRoundTrip {}
extension Page: FixtureRoundTrip {}
extension Empty: FixtureRoundTrip {}
extension IdParams: FixtureRoundTrip {}
extension ProviderParams: FixtureRoundTrip {}
extension PlannedWorkoutParams: FixtureRoundTrip {}
extension GroceryItemParams: FixtureRoundTrip {}
extension PaginationQuery: FixtureRoundTrip {}
extension GoalListQuery: FixtureRoundTrip {}
extension WorkoutListQuery: FixtureRoundTrip {}
extension DailyQuery: FixtureRoundTrip {}
extension NutritionTargetsQuery: FixtureRoundTrip {}
extension RecipeListQuery: FixtureRoundTrip {}
extension ProposalListQuery: FixtureRoundTrip {}
extension ConnectionCallbackQuery: FixtureRoundTrip {}
extension RouteRequest: FixtureRoundTrip {}
extension APIErrorDetail: FixtureRoundTrip {}
extension APIErrorBody: FixtureRoundTrip {}
extension EmptyResponse: FixtureRoundTrip {}

@Suite struct FixtureRoundTripTests {
    static var registry: [String: any FixtureRoundTrip.Type] { [
        "AcceptProposalRequest": AcceptProposalRequest.self,
        "AccessTokenCreateResponse": AccessTokenCreateResponse.self,
        "AiSettingsResponse": AiSettingsResponse.self,
        "AccessTokenListResponse": AccessTokenListResponse.self,
        "AccountExportResponse": AccountExportResponse.self,
        "AuthTokens": AuthTokens.self,
        "CoachStreamEvents": CoachStreamEvents.self,
        "CoachThread": CoachThread.self,
        "CoachThreadDetail": CoachThreadDetail.self,
        "CoachThreadListResponse": CoachThreadListResponse.self,
        "CompleteGoogleSignInRequest": CompleteGoogleSignInRequest.self,
        "Connection": Connection.self,
        "ConnectionCallbackRequest": ConnectionCallbackRequest.self,
        "ConnectionListResponse": ConnectionListResponse.self,
        "ConnectionStartResponse": ConnectionStartResponse.self,
        "Consent": Consent.self,
        "CreateAccessTokenRequest": CreateAccessTokenRequest.self,
        "CreateCoachThreadRequest": CreateCoachThreadRequest.self,
        "CreateGoalRequest": CreateGoalRequest.self,
        "CreateGroceryListRequest": CreateGroceryListRequest.self,
        "CreatePantryItemRequest": CreatePantryItemRequest.self,
        "CreatePriceRequest": CreatePriceRequest.self,
        "DailyResponse": DailyResponse.self,
        "DeleteAccessTokenRequest": DeleteAccessTokenRequest.self,
        "DeleteConnectionRequest": DeleteConnectionRequest.self,
        "DeleteGoalRequest": DeleteGoalRequest.self,
        "DeletePantryItemRequest": DeletePantryItemRequest.self,
        "GenerateMealPlanRequest": GenerateMealPlanRequest.self,
        "GenerateTrainingPlanRequest": GenerateTrainingPlanRequest.self,
        "GetCoachThreadRequest": GetCoachThreadRequest.self,
        "GetDailyRequest": GetDailyRequest.self,
        "GetFitnessTrendRequest": GetFitnessTrendRequest.self,
        "GetWeeklyReviewRequest": GetWeeklyReviewRequest.self,
        "GetGroceryEstimateRequest": GetGroceryEstimateRequest.self,
        "GetGroceryListRequest": GetGroceryListRequest.self,
        "GetJobRequest": GetJobRequest.self,
        "GetNutritionTargetsRequest": GetNutritionTargetsRequest.self,
        "GetRecipeRequest": GetRecipeRequest.self,
        "GetTrainingPlanRequest": GetTrainingPlanRequest.self,
        "StopTrainingPlanRequest": StopTrainingPlanRequest.self,
        "GetPlannedWorkoutMoveOptionsRequest": GetPlannedWorkoutMoveOptionsRequest.self,
        "GetWorkoutRequest": GetWorkoutRequest.self,
        "Goal": Goal.self,
        "GoalListResponse": GoalListResponse.self,
        "GoalCurrentResponse": GoalCurrentResponse.self,
        "GroceryItem": GroceryItem.self,
        "GroceryList": GroceryList.self,
        "GroceryListEstimateResponse": GroceryListEstimateResponse.self,
        "GroceryListsResponse": GroceryListsResponse.self,
        "HealthResponse": HealthResponse.self,
        "ImportFileRequest": ImportFileRequest.self,
        "IngestBatchRequest": IngestBatchRequest.self,
        "IngestBatchResponse": IngestBatchResponse.self,
        "Job": Job.self,
        "JobAcceptedResponse": JobAcceptedResponse.self,
        "ListAccessTokensRequest": ListAccessTokensRequest.self,
        "ListCoachThreadsRequest": ListCoachThreadsRequest.self,
        "ListConnectionsRequest": ListConnectionsRequest.self,
        "ListGoalsRequest": ListGoalsRequest.self,
        "ListGroceryListsRequest": ListGroceryListsRequest.self,
        "ListPantryRequest": ListPantryRequest.self,
        "ListProposalsRequest": ListProposalsRequest.self,
        "ListRecipesRequest": ListRecipesRequest.self,
        "ListRetailersRequest": ListRetailersRequest.self,
        "ListWorkoutsRequest": ListWorkoutsRequest.self,
        "LogoutRequest": LogoutRequest.self,
        "McpRequest": McpRequest.self,
        "McpResponse": McpResponse.self,
        "MeResponse": MeResponse.self,
        "MealPlan": MealPlan.self,
        "NutritionTargetsResponse": NutritionTargetsResponse.self,
        "OkResponse": OkResponse.self,
        "OpenApiDocument": OpenApiDocument.self,
        "PantryItem": PantryItem.self,
        "PantryListResponse": PantryListResponse.self,
        "PlannedWorkout": PlannedWorkout.self,
        "PlannedWorkoutMoveOptionsResponse": PlannedWorkoutMoveOptionsResponse.self,
        "PriceObservation": PriceObservation.self,
        "Proposal": Proposal.self,
        "ProposalListResponse": ProposalListResponse.self,
        "ProviderWebhookRequest": ProviderWebhookRequest.self,
        "ReadyResponse": ReadyResponse.self,
        "Recipe": Recipe.self,
        "RefuelGuidance": RefuelGuidance.self,
        "WeeklyReview": WeeklyReview.self,
        "RecipeListResponse": RecipeListResponse.self,
        "RefreshTokenRequest": RefreshTokenRequest.self,
        "RejectProposalRequest": RejectProposalRequest.self,
        "RequestOtpRequest": RequestOtpRequest.self,
        "RetailerListResponse": RetailerListResponse.self,
        "ScanReceiptRequest": ScanReceiptRequest.self,
        "SendCoachMessageRequest": SendCoachMessageRequest.self,
        "SignInMethodsResponse": SignInMethodsResponse.self,
        "SetConnectionKeyRequest": SetConnectionKeyRequest.self,
        "StartConnectionRequest": StartConnectionRequest.self,
        "StartGoogleSignInRequest": StartGoogleSignInRequest.self,
        "StartGoogleSignInResponse": StartGoogleSignInResponse.self,
        "TrainingInsightsResponse": TrainingInsightsResponse.self,
        "FitnessTrendResponse": FitnessTrendResponse.self,
        "TrainingPlan": TrainingPlan.self,
        "UpdateAiSettingsRequest": UpdateAiSettingsRequest.self,
        "UpdateConsentRequest": UpdateConsentRequest.self,
        "UpdateGoalRequest": UpdateGoalRequest.self,
        "UpdateGroceryItemRequest": UpdateGroceryItemRequest.self,
        "UpdateGroceryListRequest": UpdateGroceryListRequest.self,
        "UpdateMeRequest": UpdateMeRequest.self,
        "UpdateMealPlanRequest": UpdateMealPlanRequest.self,
        "UpdatePantryItemRequest": UpdatePantryItemRequest.self,
        "UpdatePlannedWorkoutRequest": UpdatePlannedWorkoutRequest.self,
        "VerifyOtpRequest": VerifyOtpRequest.self,
        "VerifyOtpResponse": VerifyOtpResponse.self,
        "Workout": Workout.self,
        "WorkoutListResponse": WorkoutListResponse.self
    ] }

    @Test func registryCoversEveryIndexEntry() throws {
        let index = try FixtureLoader.index()
        let schemaNames = Set(index.fixtures.map(\.schema))
        #expect(Set(Self.registry.keys) == schemaNames)
    }

    @Test func everyFixtureDecodesAndReencodes() throws {
        let index = try FixtureLoader.index()
        var checked = 0
        for entry in index.fixtures {
            guard let type = Self.registry[entry.schema] else {
                Issue.record("No model registered for schema \(entry.schema) (\(entry.file))")
                continue
            }
            let data = try FixtureLoader.data(named: entry.file)
            let encoded = try type.roundTrip(data)
            let original = try JSONDecoder().decode(JSONValue.self, from: data)
            let roundTripped = try JSONDecoder().decode(JSONValue.self, from: encoded)
            #expect(original == roundTripped, "Fixture \(entry.file) did not round-trip")
            checked += 1
        }
        #expect(checked == index.fixtures.count)
    }

    @Test func bundledFixturesMatchRepositoryContracts() throws {
        let index = try FixtureLoader.index()
        let repositoryRoot = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
        let sourceDirectory = repositoryRoot.appendingPathComponent("contracts/fixtures")
        guard FileManager.default.fileExists(atPath: sourceDirectory.appendingPathComponent("index.json").path) else {
            return
        }
        for entry in index.fixtures {
            let bundled = try FixtureLoader.data(named: entry.file)
            let source = try Data(contentsOf: sourceDirectory.appendingPathComponent(entry.file))
            #expect(bundled == source, "Bundled fixture \(entry.file) differs from contracts/fixtures")
        }
    }
}
