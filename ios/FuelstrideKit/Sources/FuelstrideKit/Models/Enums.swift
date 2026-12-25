import Foundation

public enum SourceId: String, Codable, CaseIterable, Sendable {
    case appleHealth = "apple_health"
    case healthConnect = "health_connect"
    case strava
    case garmin
    case oura
    case whoop
    case polar
    case withings
    case googleHealth = "google_health"
    case fileImport = "file_import"
    case manual
}

public enum Sport: String, Codable, CaseIterable, Sendable {
    case run
    case trailRun = "trail_run"
    case ride
    case virtualRide = "virtual_ride"
    case swim
    case openWaterSwim = "open_water_swim"
    case walk
    case hike
    case row
    case strength
    case yoga
    case pilates
    case hiit
    case ski
    case paddle
    case teamSport = "team_sport"
    case other
}

public enum MetricType: String, Codable, CaseIterable, Sendable {
    case steps
    case activeEnergyKJ = "active_energy_kj"
    case restingEnergyKJ = "resting_energy_kj"
    case restingHr = "resting_hr"
    case heartRateBpm = "heart_rate_bpm"
    case hrvRmssdMs = "hrv_rmssd_ms"
    case hrvSdnnMs = "hrv_sdnn_ms"
    case vo2max
    case weightKg = "weight_kg"
    case bodyFatPct = "body_fat_pct"
    case bodyFatMassKg = "body_fat_mass_kg"
    case muscleMassKg = "muscle_mass_kg"
    case boneMassKg = "bone_mass_kg"
    case respiratoryRate = "respiratory_rate"
    case spo2Pct = "spo2_pct"
    case readinessScore = "readiness_score"
    case recoveryScore = "recovery_score"
    case strainScore = "strain_score"
    case bodyBattery = "body_battery"
    case sleepScore = "sleep_score"
    case skinTempDeltaC = "skin_temp_delta_c"
}

public enum Sex: String, Codable, CaseIterable, Sendable {
    case female
    case male
    case unspecified
}

public enum EnergyUnit: String, Codable, CaseIterable, Sendable {
    case kJ
    case kcal
}

public enum DietaryPattern: String, Codable, CaseIterable, Sendable {
    case omnivore
    case vegetarian
    case vegan
    case pescatarian
}

public enum Allergen: String, Codable, CaseIterable, Sendable {
    case gluten
    case crustaceans
    case egg
    case fish
    case peanuts
    case soybeans
    case milk
    case treeNuts = "tree_nuts"
    case sesame
    case lupin
    case molluscs
    case sulphites
}

public enum CookingSkill: String, Codable, CaseIterable, Sendable {
    case basic
    case confident
    case advanced
}

public enum GoalKind: String, Codable, CaseIterable, Sendable {
    case event
    case weight
    case performance
    case generalFitness = "general_fitness"
    case strength
}

public enum GoalStatus: String, Codable, CaseIterable, Sendable {
    case active
    case achieved
    case archived
}

public enum TrainingPlanStatus: String, Codable, CaseIterable, Sendable {
    case proposed
    case active
    case archived
}

public enum WorkoutIntensity: String, Codable, CaseIterable, Sendable {
    case recovery
    case easy
    case steady
    case tempo
    case threshold
    case vo2
    case strength
}

public enum PlannedWorkoutStatus: String, Codable, CaseIterable, Sendable {
    case planned
    case done
    case skipped
    case moved
}

public enum RefuelEffort: String, Codable, CaseIterable, Sendable {
    case easy
    case moderate
    case hard
}

public enum DayType: String, Codable, CaseIterable, Sendable {
    case rest
    case easy
    case hard
    case long
}

public enum MealSlot: String, Codable, CaseIterable, Sendable {
    case breakfast
    case lunch
    case dinner
    case snack
}

public enum RecipeOrigin: String, Codable, CaseIterable, Sendable {
    case ai
    case library
    case user
}

public enum MealPlanStatus: String, Codable, CaseIterable, Sendable {
    case proposed
    case active
    case archived
}

public enum QuantityUnit: String, Codable, CaseIterable, Sendable {
    case gram = "g"
    case ml
    case each
    case tsp
    case tbsp
    case cup
}

public enum Retailer: String, Codable, CaseIterable, Sendable {
    case woolworthsNZ = "woolworths_nz"
    case newWorld = "new_world"
    case paknsave
    case fourSquare = "four_square"
    case freshchoice
    case supervalue
    case theWarehouse = "the_warehouse"
    case costcoNZ = "costco_nz"
    case other
}

public enum Aisle: String, Codable, CaseIterable, Sendable {
    case produce
    case bakery
    case meatSeafood = "meat_seafood"
    case dairyEggs = "dairy_eggs"
    case chilled
    case frozen
    case pantry
    case drinks
    case health
    case household
    case other
}

public enum UnitPriceBasis: String, Codable, CaseIterable, Sendable {
    case kg
    case oneHundredGrams = "100g"
    case litre = "l"
    case oneHundredMillilitres = "100ml"
    case each
}

public enum PriceOrigin: String, Codable, CaseIterable, Sendable {
    case receipt
    case manual
    case statsNZ = "stats_nz"
    case feed
}

public enum PriceEstimateBasis: String, Codable, CaseIterable, Sendable {
    case ownPrice = "own_price"
    case nationalAverage = "national_average"
    case feed
    case none
}

public enum ProposalKind: String, Codable, CaseIterable, Sendable {
    case trainingPlan = "training_plan"
    case mealPlan = "meal_plan"
    case groceryList = "grocery_list"
    case planAdjustment = "plan_adjustment"
}

public enum ProposalStatus: String, Codable, CaseIterable, Sendable {
    case pending
    case accepted
    case rejected
}

public enum ProposalCreator: String, Codable, CaseIterable, Sendable {
    case coach
    case generator
}

public enum JobStatus: String, Codable, CaseIterable, Sendable {
    case queued
    case running
    case succeeded
    case failed
}

public enum ReadyStatus: String, Codable, CaseIterable, Sendable {
    case ok
    case unavailable
}

public enum ConnectMethod: String, Codable, CaseIterable, Sendable {
    case oauth
    case apiKey = "api_key"
    case none
}

public enum ConnectionStatus: String, Codable, CaseIterable, Sendable {
    case connected
    case disconnected
    case error
    case needsReauth = "needs_reauth"
}

public enum ImportFormat: String, Codable, CaseIterable, Sendable {
    case fit
    case gpx
    case tcx
}

public enum CoachMessageRole: String, Codable, CaseIterable, Sendable {
    case user
    case assistant
}

public enum ToolActivityStatus: String, Codable, CaseIterable, Sendable {
    case started
    case completed
}

public enum AccessTokenScope: String, Codable, CaseIterable, Sendable {
    case readTraining = "read:training"
    case readRecovery = "read:recovery"
    case readNutrition = "read:nutrition"
    case readGrocery = "read:grocery"
}

public enum AiProvider: String, Codable, CaseIterable, Sendable {
    case anthropic
    case gemini
}

public enum AiKeySource: String, Codable, CaseIterable, Sendable {
    case personal
    case operatorKey = "operator"
    case none
}

public enum ReadinessDriverKey: String, Codable, CaseIterable, Sendable {
    case hrv
    case restingHr = "resting_hr"
    case sleep
    case load
}

public enum ReceiptMediaType: String, Codable, CaseIterable, Sendable {
    case jpeg = "image/jpeg"
    case png = "image/png"
    case webp = "image/webp"
}

/// Every error code the API returns in its error body (`ErrorCode` in core).
public enum APIErrorCode: String, Codable, CaseIterable, Sendable {
    case validationError = "validation_error"
    case unauthorized
    case forbidden
    case consentRequired = "consent_required"
    case notFound = "not_found"
    case conflict
    case payloadTooLarge = "payload_too_large"
    case unsupportedMediaType = "unsupported_media_type"
    case rateLimited = "rate_limited"
    case featureUnavailable = "feature_unavailable"
    case upstreamError = "upstream_error"
    case internalError = "internal_error"
}
