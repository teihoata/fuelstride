import Foundation

/// Placeholder type for request envelopes that carry no params, query or body.
public struct Empty: Codable, Equatable, Sendable {
    public init() {}
}

/// The `{ params?, query?, body? }` envelope every request fixture has.
public struct RouteRequest<
    Params: Codable & Equatable & Sendable,
    Query: Codable & Equatable & Sendable,
    Body: Codable & Equatable & Sendable
>: Codable, Equatable, Sendable {
    public let params: Params?
    public let query: Query?
    public let body: Body?

    public init(params: Params? = nil, query: Query? = nil, body: Body? = nil) {
        self.params = params
        self.query = query
        self.body = body
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case params, query, body
    }
}

public struct IdParams: Codable, Equatable, Sendable {
    public let id: String

    public init(id: String) {
        self.id = id
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id
    }
}

public struct ProviderParams: Codable, Equatable, Sendable {
    public let provider: SourceId

    public init(provider: SourceId) {
        self.provider = provider
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case provider
    }
}

public struct PlannedWorkoutParams: Codable, Equatable, Sendable {
    public let id: String
    public let workoutId: String

    public init(id: String, workoutId: String) {
        self.id = id
        self.workoutId = workoutId
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, workoutId
    }
}

public struct GroceryItemParams: Codable, Equatable, Sendable {
    public let id: String
    public let itemId: String

    public init(id: String, itemId: String) {
        self.id = id
        self.itemId = itemId
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, itemId
    }
}

public struct PaginationQuery: Codable, Equatable, Sendable {
    public let cursor: String?
    public let limit: Int?

    public init(cursor: String? = nil, limit: Int? = nil) {
        self.cursor = cursor
        self.limit = limit
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case cursor, limit
    }
}

public struct GroceryListEstimateQuery: Codable, Equatable, Sendable {
    public let retailer: Retailer?

    public init(retailer: Retailer? = nil) {
        self.retailer = retailer
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case retailer
    }
}

public struct GoalListQuery: Codable, Equatable, Sendable {
    public let cursor: String?
    public let limit: Int?
    public let kind: GoalKind?
    public let status: GoalStatus?

    public init(cursor: String? = nil, limit: Int? = nil, kind: GoalKind? = nil, status: GoalStatus? = nil) {
        self.cursor = cursor
        self.limit = limit
        self.kind = kind
        self.status = status
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case cursor, limit, kind, status
    }
}

public struct WorkoutListQuery: Codable, Equatable, Sendable {
    public let cursor: String?
    public let limit: Int?
    public let from: String?
    public let to: String?
    public let source: SourceId?
    public let sport: Sport?

    public init(
        cursor: String? = nil,
        limit: Int? = nil,
        from: String? = nil,
        to: String? = nil,
        source: SourceId? = nil,
        sport: Sport? = nil
    ) {
        self.cursor = cursor
        self.limit = limit
        self.from = from
        self.to = to
        self.source = source
        self.sport = sport
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case cursor, limit, from, to, source, sport
    }
}

/// `weekStart` is a Monday; without one the answer is the newest finished week.
public struct WeeklyReviewQuery: Codable, Equatable, Sendable {
    public let weekStart: String?

    public init(weekStart: String? = nil) {
        self.weekStart = weekStart
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case weekStart
    }
}

public struct DailyQuery: Codable, Equatable, Sendable {
    public let from: String
    public let to: String

    public init(from: String, to: String) {
        self.from = from
        self.to = to
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case from, to
    }
}

public struct NutritionTargetsQuery: Codable, Equatable, Sendable {
    public let from: String
    public let to: String

    public init(from: String, to: String) {
        self.from = from
        self.to = to
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case from, to
    }
}

public struct RecipeListQuery: Codable, Equatable, Sendable {
    public let cursor: String?
    public let limit: Int?
    public let tag: String?
    public let search: String?

    public init(cursor: String? = nil, limit: Int? = nil, tag: String? = nil, search: String? = nil) {
        self.cursor = cursor
        self.limit = limit
        self.tag = tag
        self.search = search
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case cursor, limit, tag, search
    }
}

public struct ProposalListQuery: Codable, Equatable, Sendable {
    public let cursor: String?
    public let limit: Int?
    public let kind: ProposalKind?
    public let status: ProposalStatus?

    public init(
        cursor: String? = nil,
        limit: Int? = nil,
        kind: ProposalKind? = nil,
        status: ProposalStatus? = nil
    ) {
        self.cursor = cursor
        self.limit = limit
        self.kind = kind
        self.status = status
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case cursor, limit, kind, status
    }
}

public struct ConnectionCallbackQuery: Codable, Equatable, Sendable {
    public let code: String?
    public let state: String
    public let error: String?

    public init(code: String? = nil, state: String, error: String? = nil) {
        self.code = code
        self.state = state
        self.error = error
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case code, state, error
    }
}

public typealias GoalListResponse = Page<Goal>
public typealias WorkoutListResponse = Page<Workout>
public typealias ConnectionListResponse = Page<Connection>
public typealias RecipeListResponse = Page<Recipe>
public typealias GroceryListsResponse = Page<GroceryList>
public typealias PantryListResponse = Page<PantryItem>
public typealias RetailerListResponse = Page<RetailerInfo>
public typealias CoachThreadListResponse = Page<CoachThread>
public typealias ProposalListResponse = Page<Proposal>
public typealias AccessTokenListResponse = Page<AccessToken>

public typealias AcceptProposalRequest = RouteRequest<IdParams, Empty, Empty>
public typealias ConnectionCallbackRequest = RouteRequest<ProviderParams, ConnectionCallbackQuery, Empty>
public typealias CreateAccessTokenRequest = RouteRequest<Empty, Empty, AccessTokenCreateBody>
public typealias CreateCoachThreadRequest = RouteRequest<Empty, Empty, CoachThreadCreateBody>
public typealias CreateGoalRequest = RouteRequest<Empty, Empty, GoalCreateBody>
public typealias CreateGroceryListRequest = RouteRequest<Empty, Empty, GroceryListCreateBody>
public typealias CreatePantryItemRequest = RouteRequest<Empty, Empty, PantryItemCreateBody>
public typealias CreatePriceRequest = RouteRequest<Empty, Empty, PriceObservationCreateBody>
public typealias DeleteAccessTokenRequest = RouteRequest<IdParams, Empty, Empty>
public typealias DeleteConnectionRequest = RouteRequest<ProviderParams, Empty, Empty>
public typealias DeleteGoalRequest = RouteRequest<IdParams, Empty, Empty>
public typealias DeletePantryItemRequest = RouteRequest<IdParams, Empty, Empty>
public typealias GenerateMealPlanRequest = RouteRequest<Empty, Empty, GenerateMealPlanBody>
public typealias GenerateTrainingPlanRequest = RouteRequest<Empty, Empty, GeneratePlanBody>
public typealias GetCoachThreadRequest = RouteRequest<IdParams, Empty, Empty>
public typealias GetDailyRequest = RouteRequest<Empty, DailyQuery, Empty>
public typealias GetFitnessTrendRequest = RouteRequest<Empty, DailyQuery, Empty>
public typealias GetGroceryEstimateRequest = RouteRequest<IdParams, GroceryListEstimateQuery, Empty>
public typealias GetGroceryListRequest = RouteRequest<IdParams, Empty, Empty>
public typealias GetJobRequest = RouteRequest<IdParams, Empty, Empty>
public typealias GetNutritionTargetsRequest = RouteRequest<Empty, NutritionTargetsQuery, Empty>
public typealias GetRecipeRequest = RouteRequest<IdParams, Empty, Empty>
public typealias GetTrainingPlanRequest = RouteRequest<IdParams, Empty, Empty>
public typealias StopTrainingPlanRequest = RouteRequest<IdParams, Empty, Empty>
public typealias GetWeeklyReviewRequest = RouteRequest<Empty, WeeklyReviewQuery, Empty>
public typealias GetWorkoutRequest = RouteRequest<IdParams, Empty, Empty>
public typealias ImportFileRequest = RouteRequest<Empty, Empty, ImportFileBody>
public typealias IngestBatchRequest = RouteRequest<Empty, Empty, IngestBatchBody>
public typealias ListAccessTokensRequest = RouteRequest<Empty, PaginationQuery, Empty>
public typealias ListCoachThreadsRequest = RouteRequest<Empty, PaginationQuery, Empty>
public typealias ListConnectionsRequest = RouteRequest<Empty, PaginationQuery, Empty>
public typealias ListGoalsRequest = RouteRequest<Empty, GoalListQuery, Empty>
public typealias ListGroceryListsRequest = RouteRequest<Empty, PaginationQuery, Empty>
public typealias ListPantryRequest = RouteRequest<Empty, PaginationQuery, Empty>
public typealias ListProposalsRequest = RouteRequest<Empty, ProposalListQuery, Empty>
public typealias ListRecipesRequest = RouteRequest<Empty, RecipeListQuery, Empty>
public typealias ListRetailersRequest = RouteRequest<Empty, PaginationQuery, Empty>
public typealias ListWorkoutsRequest = RouteRequest<Empty, WorkoutListQuery, Empty>
public typealias LogoutRequest = RouteRequest<Empty, Empty, LogoutBody>
public typealias McpRequest = RouteRequest<Empty, Empty, McpRequestBody>
public typealias ProviderWebhookRequest = RouteRequest<ProviderParams, Empty, [String: JSONValue]>
public typealias RefreshTokenRequest = RouteRequest<Empty, Empty, RefreshTokenBody>
public typealias RejectProposalRequest = RouteRequest<IdParams, Empty, RejectProposalBody>
public typealias CompleteGoogleSignInRequest = RouteRequest<Empty, Empty, CompleteGoogleSignInBody>
public typealias RequestOtpRequest = RouteRequest<Empty, Empty, RequestOtpBody>
public typealias ScanReceiptRequest = RouteRequest<Empty, Empty, ReceiptScanBody>
public typealias SendCoachMessageRequest = RouteRequest<IdParams, Empty, SendCoachMessageBody>
public typealias SetConnectionKeyRequest = RouteRequest<ProviderParams, Empty, ConnectionKeyBody>
public typealias StartConnectionRequest = RouteRequest<ProviderParams, Empty, Empty>
public typealias StartGoogleSignInRequest = RouteRequest<Empty, Empty, StartGoogleSignInBody>
public typealias UpdateAiSettingsRequest = RouteRequest<Empty, Empty, UpdateAiSettingsBody>
public typealias UpdateConsentRequest = RouteRequest<Empty, Empty, UpdateConsentBody>
public typealias UpdateGoalRequest = RouteRequest<IdParams, Empty, GoalUpdateBody>
public typealias UpdateGroceryItemRequest = RouteRequest<GroceryItemParams, Empty, GroceryItemUpdateBody>
public typealias UpdateGroceryListRequest = RouteRequest<IdParams, Empty, GroceryListUpdateBody>
public typealias UpdateMeRequest = RouteRequest<Empty, Empty, UpdateMeBody>
public typealias UpdateMealPlanRequest = RouteRequest<IdParams, Empty, UpdateMealPlanBody>
public typealias UpdatePantryItemRequest = RouteRequest<IdParams, Empty, PantryItemUpdateBody>
public typealias GetPlannedWorkoutMoveOptionsRequest = RouteRequest<PlannedWorkoutParams, Empty, Empty>
public typealias UpdatePlannedWorkoutRequest = RouteRequest<PlannedWorkoutParams, Empty, UpdatePlannedWorkoutBody>
public typealias VerifyOtpRequest = RouteRequest<Empty, Empty, VerifyOtpBody>
