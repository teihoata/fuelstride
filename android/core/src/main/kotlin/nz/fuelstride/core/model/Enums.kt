@file:Suppress("MagicNumber")

package nz.fuelstride.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
public enum class SourceId {
    @SerialName("apple_health")
    APPLE_HEALTH,

    @SerialName("health_connect")
    HEALTH_CONNECT,

    @SerialName("strava")
    STRAVA,

    @SerialName("garmin")
    GARMIN,

    @SerialName("oura")
    OURA,

    @SerialName("whoop")
    WHOOP,

    @SerialName("polar")
    POLAR,

    @SerialName("withings")
    WITHINGS,

    @SerialName("google_health")
    GOOGLE_HEALTH,

    @SerialName("file_import")
    FILE_IMPORT,

    @SerialName("manual")
    MANUAL
}

@Serializable
public enum class Sport {
    @SerialName("run")
    RUN,

    @SerialName("trail_run")
    TRAIL_RUN,

    @SerialName("ride")
    RIDE,

    @SerialName("virtual_ride")
    VIRTUAL_RIDE,

    @SerialName("swim")
    SWIM,

    @SerialName("open_water_swim")
    OPEN_WATER_SWIM,

    @SerialName("walk")
    WALK,

    @SerialName("hike")
    HIKE,

    @SerialName("row")
    ROW,

    @SerialName("strength")
    STRENGTH,

    @SerialName("yoga")
    YOGA,

    @SerialName("pilates")
    PILATES,

    @SerialName("hiit")
    HIIT,

    @SerialName("ski")
    SKI,

    @SerialName("paddle")
    PADDLE,

    @SerialName("team_sport")
    TEAM_SPORT,

    @SerialName("other")
    OTHER
}

@Serializable
public enum class MetricType {
    @SerialName("steps")
    STEPS,

    @SerialName("active_energy_kj")
    ACTIVE_ENERGY_KJ,

    @SerialName("resting_energy_kj")
    RESTING_ENERGY_KJ,

    @SerialName("resting_hr")
    RESTING_HR,

    @SerialName("heart_rate_bpm")
    HEART_RATE_BPM,

    @SerialName("hrv_rmssd_ms")
    HRV_RMSSD_MS,

    @SerialName("hrv_sdnn_ms")
    HRV_SDNN_MS,

    @SerialName("vo2max")
    VO2MAX,

    @SerialName("weight_kg")
    WEIGHT_KG,

    @SerialName("body_fat_pct")
    BODY_FAT_PCT,

    @SerialName("body_fat_mass_kg")
    BODY_FAT_MASS_KG,

    @SerialName("muscle_mass_kg")
    MUSCLE_MASS_KG,

    @SerialName("bone_mass_kg")
    BONE_MASS_KG,

    @SerialName("respiratory_rate")
    RESPIRATORY_RATE,

    @SerialName("spo2_pct")
    SPO2_PCT,

    @SerialName("readiness_score")
    READINESS_SCORE,

    @SerialName("recovery_score")
    RECOVERY_SCORE,

    @SerialName("strain_score")
    STRAIN_SCORE,

    @SerialName("body_battery")
    BODY_BATTERY,

    @SerialName("sleep_score")
    SLEEP_SCORE,

    @SerialName("skin_temp_delta_c")
    SKIN_TEMP_DELTA_C
}

@Serializable
public enum class ReadinessDriverKey {
    @SerialName("hrv")
    HRV,

    @SerialName("resting_hr")
    RESTING_HR,

    @SerialName("sleep")
    SLEEP,

    @SerialName("load")
    LOAD
}

@Serializable
public enum class Sex {
    @SerialName("female")
    FEMALE,

    @SerialName("male")
    MALE,

    @SerialName("unspecified")
    UNSPECIFIED
}

@Serializable
public enum class EnergyUnit {
    @SerialName("kJ")
    KJ,

    @SerialName("kcal")
    KCAL
}

@Serializable
public enum class DietaryPattern {
    @SerialName("omnivore")
    OMNIVORE,

    @SerialName("vegetarian")
    VEGETARIAN,

    @SerialName("vegan")
    VEGAN,

    @SerialName("pescatarian")
    PESCATARIAN
}

@Serializable
public enum class Allergen {
    @SerialName("gluten")
    GLUTEN,

    @SerialName("crustaceans")
    CRUSTACEANS,

    @SerialName("egg")
    EGG,

    @SerialName("fish")
    FISH,

    @SerialName("peanuts")
    PEANUTS,

    @SerialName("soybeans")
    SOYBEANS,

    @SerialName("milk")
    MILK,

    @SerialName("tree_nuts")
    TREE_NUTS,

    @SerialName("sesame")
    SESAME,

    @SerialName("lupin")
    LUPIN,

    @SerialName("molluscs")
    MOLLUSCS,

    @SerialName("sulphites")
    SULPHITES
}

@Serializable
public enum class CookingSkill {
    @SerialName("basic")
    BASIC,

    @SerialName("confident")
    CONFIDENT,

    @SerialName("advanced")
    ADVANCED
}

@Serializable
public enum class GoalKind {
    @SerialName("event")
    EVENT,

    @SerialName("weight")
    WEIGHT,

    @SerialName("performance")
    PERFORMANCE,

    @SerialName("general_fitness")
    GENERAL_FITNESS,

    @SerialName("strength")
    STRENGTH
}

@Serializable
public enum class GoalStatus {
    @SerialName("active")
    ACTIVE,

    @SerialName("achieved")
    ACHIEVED,

    @SerialName("archived")
    ARCHIVED
}

@Serializable
public enum class TrainingPlanStatus {
    @SerialName("proposed")
    PROPOSED,

    @SerialName("active")
    ACTIVE,

    @SerialName("archived")
    ARCHIVED
}

@Serializable
public enum class WorkoutIntensity {
    @SerialName("recovery")
    RECOVERY,

    @SerialName("easy")
    EASY,

    @SerialName("steady")
    STEADY,

    @SerialName("tempo")
    TEMPO,

    @SerialName("threshold")
    THRESHOLD,

    @SerialName("vo2")
    VO2,

    @SerialName("strength")
    STRENGTH
}

@Serializable
public enum class PlannedWorkoutStatus {
    @SerialName("planned")
    PLANNED,

    @SerialName("done")
    DONE,

    @SerialName("skipped")
    SKIPPED,

    @SerialName("moved")
    MOVED
}

@Serializable
public enum class RefuelEffort {
    @SerialName("easy")
    EASY,

    @SerialName("moderate")
    MODERATE,

    @SerialName("hard")
    HARD
}

@Serializable
public enum class DayType {
    @SerialName("rest")
    REST,

    @SerialName("easy")
    EASY,

    @SerialName("hard")
    HARD,

    @SerialName("long")
    LONG
}

@Serializable
public enum class MealSlot {
    @SerialName("breakfast")
    BREAKFAST,

    @SerialName("lunch")
    LUNCH,

    @SerialName("dinner")
    DINNER,

    @SerialName("snack")
    SNACK
}

@Serializable
public enum class RecipeOrigin {
    @SerialName("ai")
    AI,

    @SerialName("library")
    LIBRARY,

    @SerialName("user")
    USER
}

@Serializable
public enum class MealPlanStatus {
    @SerialName("proposed")
    PROPOSED,

    @SerialName("active")
    ACTIVE,

    @SerialName("archived")
    ARCHIVED
}

@Serializable
public enum class QuantityUnit {
    @SerialName("g")
    G,

    @SerialName("ml")
    ML,

    @SerialName("each")
    EACH,

    @SerialName("tsp")
    TSP,

    @SerialName("tbsp")
    TBSP,

    @SerialName("cup")
    CUP
}

@Serializable
public enum class Retailer {
    @SerialName("woolworths_nz")
    WOOLWORTHS_NZ,

    @SerialName("new_world")
    NEW_WORLD,

    @SerialName("paknsave")
    PAKNSAVE,

    @SerialName("four_square")
    FOUR_SQUARE,

    @SerialName("freshchoice")
    FRESHCHOICE,

    @SerialName("supervalue")
    SUPERVALUE,

    @SerialName("the_warehouse")
    THE_WAREHOUSE,

    @SerialName("costco_nz")
    COSTCO_NZ,

    @SerialName("other")
    OTHER
}

@Serializable
public enum class Aisle {
    @SerialName("produce")
    PRODUCE,

    @SerialName("bakery")
    BAKERY,

    @SerialName("meat_seafood")
    MEAT_SEAFOOD,

    @SerialName("dairy_eggs")
    DAIRY_EGGS,

    @SerialName("chilled")
    CHILLED,

    @SerialName("frozen")
    FROZEN,

    @SerialName("pantry")
    PANTRY,

    @SerialName("drinks")
    DRINKS,

    @SerialName("health")
    HEALTH,

    @SerialName("household")
    HOUSEHOLD,

    @SerialName("other")
    OTHER
}

@Serializable
public enum class UnitPriceBasis {
    @SerialName("kg")
    KG,

    @SerialName("100g")
    HUNDRED_G,

    @SerialName("l")
    L,

    @SerialName("100ml")
    HUNDRED_ML,

    @SerialName("each")
    EACH
}

@Serializable
public enum class PriceOrigin {
    @SerialName("receipt")
    RECEIPT,

    @SerialName("manual")
    MANUAL,

    @SerialName("stats_nz")
    STATS_NZ,

    @SerialName("feed")
    FEED
}

@Serializable
public enum class PriceEstimateBasis {
    @SerialName("own_price")
    OWN_PRICE,

    @SerialName("national_average")
    NATIONAL_AVERAGE,

    @SerialName("feed")
    FEED,

    @SerialName("none")
    NONE
}

@Serializable
public enum class ProposalKind {
    @SerialName("training_plan")
    TRAINING_PLAN,

    @SerialName("meal_plan")
    MEAL_PLAN,

    @SerialName("grocery_list")
    GROCERY_LIST,

    @SerialName("plan_adjustment")
    PLAN_ADJUSTMENT
}

@Serializable
public enum class ProposalStatus {
    @SerialName("pending")
    PENDING,

    @SerialName("accepted")
    ACCEPTED,

    @SerialName("rejected")
    REJECTED
}

@Serializable
public enum class ProposalCreator {
    @SerialName("coach")
    COACH,

    @SerialName("generator")
    GENERATOR
}

@Serializable
public enum class ConnectMethod {
    @SerialName("oauth")
    OAUTH,

    @SerialName("api_key")
    API_KEY,

    @SerialName("none")
    NONE
}

@Serializable
public enum class ConnectionStatus {
    @SerialName("connected")
    CONNECTED,

    @SerialName("disconnected")
    DISCONNECTED,

    @SerialName("error")
    ERROR,

    @SerialName("needs_reauth")
    NEEDS_REAUTH
}

@Serializable
public enum class JobStatus {
    @SerialName("queued")
    QUEUED,

    @SerialName("running")
    RUNNING,

    @SerialName("succeeded")
    SUCCEEDED,

    @SerialName("failed")
    FAILED
}

@Serializable
public enum class IngestRecordKind {
    @SerialName("workout")
    WORKOUT,

    @SerialName("sample")
    SAMPLE,

    @SerialName("sleep")
    SLEEP
}

@Serializable
public enum class ImportFormat {
    @SerialName("fit")
    FIT,

    @SerialName("gpx")
    GPX,

    @SerialName("tcx")
    TCX
}

@Serializable
public enum class CoachMessageRole {
    @SerialName("user")
    USER,

    @SerialName("assistant")
    ASSISTANT
}

@Serializable
public enum class ToolActivityStatus {
    @SerialName("started")
    STARTED,

    @SerialName("completed")
    COMPLETED
}

@Serializable
public enum class AiProvider {
    @SerialName("anthropic")
    ANTHROPIC,

    @SerialName("gemini")
    GEMINI
}

@Serializable
public enum class AiKeySource {
    @SerialName("personal")
    PERSONAL,

    @SerialName("operator")
    OPERATOR,

    @SerialName("none")
    NONE
}

@Serializable
public enum class AccessTokenScope {
    @SerialName("read:training")
    READ_TRAINING,

    @SerialName("read:recovery")
    READ_RECOVERY,

    @SerialName("read:nutrition")
    READ_NUTRITION,

    @SerialName("read:grocery")
    READ_GROCERY
}

@Serializable
public enum class ReceiptMediaType {
    @SerialName("image/jpeg")
    JPEG,

    @SerialName("image/png")
    PNG,

    @SerialName("image/webp")
    WEBP
}

@Serializable
public enum class ErrorCode {
    @SerialName("validation_error")
    VALIDATION_ERROR,

    @SerialName("unauthorized")
    UNAUTHORIZED,

    @SerialName("forbidden")
    FORBIDDEN,

    @SerialName("consent_required")
    CONSENT_REQUIRED,

    @SerialName("not_found")
    NOT_FOUND,

    @SerialName("conflict")
    CONFLICT,

    @SerialName("payload_too_large")
    PAYLOAD_TOO_LARGE,

    @SerialName("unsupported_media_type")
    UNSUPPORTED_MEDIA_TYPE,

    @SerialName("rate_limited")
    RATE_LIMITED,

    @SerialName("feature_unavailable")
    FEATURE_UNAVAILABLE,

    @SerialName("upstream_error")
    UPSTREAM_ERROR,

    @SerialName("internal_error")
    INTERNAL_ERROR
}

@Serializable
public enum class HealthStatus {
    @SerialName("ok")
    OK
}

@Serializable
public enum class ReadyStatus {
    @SerialName("ok")
    OK,

    @SerialName("unavailable")
    UNAVAILABLE
}
