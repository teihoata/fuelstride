@file:Suppress("LongParameterList")

package nz.fuelstride.core.model

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonClassDiscriminator
import kotlinx.serialization.json.JsonElement

@Serializable
public data class User(public val id: String, public val email: String, public val createdAt: String)

@Serializable
public data class DietaryPrefs(
    public val pattern: DietaryPattern,
    public val allergens: List<Allergen>,
    public val dislikes: List<String>,
    public val cookingSkill: CookingSkill,
    public val maxWeeknightMinutes: Int
)

@Serializable
public data class Profile(
    public val userId: String,
    public val displayName: String? = null,
    public val birthYear: Int? = null,
    public val sex: Sex? = null,
    public val heightCm: Double? = null,
    public val weightKg: Double? = null,
    public val timeZone: String,
    public val locale: String,
    public val energyUnit: EnergyUnit,
    public val dietary: DietaryPrefs,
    public val householdSize: Int,
    public val weeklyGroceryBudgetCents: Long? = null
)

@Serializable
public data class GoalAvailability(public val daysPerWeek: Int, public val minutesPerDay: List<Int>)

@Serializable
public data class Goal(
    public val id: String,
    public val userId: String,
    public val kind: GoalKind,
    public val title: String,
    public val sport: Sport? = null,
    public val targetDate: String? = null,
    public val targetValue: Double? = null,
    public val availability: GoalAvailability,
    public val constraints: List<String>,
    public val status: GoalStatus
)

@Serializable
public data class Consent(
    public val userId: String,
    public val aiProcessing: Boolean,
    public val aiSources: List<SourceId>,
    public val grantedAt: String
)

@Serializable
public data class Workout(
    public val id: String,
    public val userId: String,
    public val source: SourceId,
    public val sourceRecordId: String,
    public val originApp: String? = null,
    public val originDevice: String? = null,
    public val sport: Sport,
    public val startTime: String,
    public val endTime: String,
    public val durationS: Double,
    public val movingS: Double? = null,
    public val distanceM: Double? = null,
    public val elevationGainM: Double? = null,
    public val energyKJ: Double? = null,
    public val avgHr: Double? = null,
    public val maxHr: Double? = null,
    public val avgPowerW: Double? = null,
    public val normPowerW: Double? = null,
    public val avgCadence: Double? = null,
    public val hrZoneSeconds: List<Double>? = null,
    public val rpe: Int? = null,
    public val load: Double? = null,
    public val notes: String? = null
)

@Serializable
public data class MetricSample(
    public val id: String,
    public val userId: String,
    public val source: SourceId,
    public val sourceRecordId: String,
    public val type: MetricType,
    public val value: Double,
    public val startTime: String,
    public val endTime: String
)

@Serializable
public data class SleepStages(
    public val awake: Double,
    public val light: Double,
    public val deep: Double,
    public val rem: Double
)

@Serializable
public data class SleepSession(
    public val id: String,
    public val userId: String,
    public val source: SourceId,
    public val sourceRecordId: String,
    public val startTime: String,
    public val endTime: String,
    public val stagesS: SleepStages? = null,
    public val efficiencyPct: Double? = null
)

@Serializable
public data class ReadinessDriver(public val key: ReadinessDriverKey, public val contribution: Double)

@Serializable
@OptIn(ExperimentalSerializationApi::class)
@JsonClassDiscriminator("status")
public sealed interface Readiness {
    @Serializable
    @SerialName("insufficient_data")
    public data object InsufficientData : Readiness

    @Serializable
    @SerialName("ok")
    public data class Ok(public val score: Int, public val drivers: List<ReadinessDriver>) : Readiness
}

@Serializable
public data class DailySummary(
    public val date: String,
    public val sleepS: Double? = null,
    public val restingHr: Double? = null,
    public val hrvMs: Double? = null,
    public val steps: Long? = null,
    public val activeEnergyKJ: Double? = null,
    public val weightKg: Double? = null,
    public val load: Double,
    public val readiness: Readiness? = null
)

@Serializable
public data class WorkoutStep(
    public val description: String,
    public val durationMin: Double? = null,
    public val distanceM: Double? = null,
    public val target: String? = null,
    public val repeats: Int? = null
)

@Serializable
public data class PlannedWorkout(
    public val id: String,
    public val date: String,
    public val sport: Sport,
    public val title: String,
    public val purpose: String,
    public val durationMin: Double,
    public val intensity: WorkoutIntensity,
    public val steps: List<WorkoutStep>,
    public val status: PlannedWorkoutStatus,
    public val completedWorkoutId: String? = null
)

@Serializable
public data class PlanWeek(
    public val index: Int,
    public val focus: String,
    public val plannedLoad: Double,
    public val days: List<PlannedWorkout>
)

@Serializable
public data class GeneratedBy(public val model: String, public val at: String)

@Serializable
public data class TrainingPlan(
    public val id: String,
    public val userId: String,
    public val goalId: String,
    public val status: TrainingPlanStatus,
    public val startDate: String,
    public val weeks: List<PlanWeek>,
    public val rationale: String,
    public val generatedBy: GeneratedBy
)

@Serializable
public data class NutritionTargets(
    public val date: String,
    public val dayType: DayType,
    public val energyKJ: Double,
    public val proteinG: Double,
    public val carbsG: Double,
    public val fatG: Double,
    public val fibreG: Double,
    public val fluidMl: Double
)

/** One of today's planned meals as one person eats it: every amount counts [servings]. */
@Serializable
public data class RefuelMeal(
    public val slot: MealSlot,
    public val recipeId: String,
    public val title: String,
    public val servings: Double,
    public val carbsG: Double,
    public val proteinG: Double
)

@Serializable
public data class RefuelAmounts(public val carbsG: Double, public val proteinG: Double, public val fluidMl: Double)

/** What to eat and drink after the workout just finished. No [amounts] means the next meal covers it. */
@Serializable
public data class RefuelGuidance(
    public val workoutId: String,
    public val sport: Sport,
    public val durationMin: Double,
    public val effort: RefuelEffort,
    public val finishedAt: String,
    public val eatBy: String,
    public val amounts: RefuelAmounts? = null,
    public val weightKnown: Boolean,
    public val anotherSessionToday: Boolean,
    public val nextMeal: RefuelMeal? = null,
    public val nextMealCovers: Boolean
)

@Serializable
public data class Nutrition(
    public val energyKJ: Double,
    public val proteinG: Double,
    public val carbsG: Double,
    public val fatG: Double,
    public val fibreG: Double
)

@Serializable
public data class Ingredient(
    public val name: String,
    public val quantity: Double,
    public val unit: QuantityUnit,
    public val grams: Double,
    public val category: Aisle,
    public val foodId: String? = null
)

@Serializable
public data class Recipe(
    public val id: String,
    public val title: String,
    public val servings: Int,
    public val timeMin: Double,
    public val ingredients: List<Ingredient>,
    public val steps: List<String>,
    public val perServing: Nutrition,
    public val tags: List<String>,
    public val origin: RecipeOrigin
)

@Serializable
public data class MealPlanMeal(public val slot: MealSlot, public val recipeId: String, public val servings: Double)

@Serializable
public data class MealPlanDay(public val date: String, public val meals: List<MealPlanMeal>)

@Serializable
public data class MealPlan(
    public val id: String,
    public val userId: String,
    public val weekStart: String,
    public val status: MealPlanStatus,
    public val days: List<MealPlanDay>
)

@Serializable
public data class PriceEstimate(
    public val cents: Long,
    public val basis: PriceEstimateBasis,
    public val observedAt: String? = null,
    public val retailer: Retailer? = null
)

@Serializable
public data class GroceryItem(
    public val id: String,
    public val name: String,
    public val quantity: Double,
    public val unit: QuantityUnit,
    public val grams: Double? = null,
    public val aisle: Aisle,
    public val checked: Boolean,
    public val fromRecipeIds: List<String>,
    public val version: Int,
    public val estimate: PriceEstimate? = null
)

@Serializable
public data class GroceryList(
    public val id: String,
    public val userId: String,
    public val mealPlanId: String? = null,
    public val title: String,
    public val retailer: Retailer? = null,
    public val items: List<GroceryItem>
)

@Serializable
public data class PantryItem(
    public val id: String,
    public val userId: String,
    public val name: String,
    public val quantity: Double,
    public val unit: QuantityUnit,
    public val expiresOn: String? = null
)

@Serializable
public data class MultiBuy(public val quantity: Int, public val totalCents: Long)

@Serializable
public data class PriceObservation(
    public val id: String,
    public val userId: String? = null,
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
    public val observedAt: String,
    public val origin: PriceOrigin
)

@Serializable
public data class Proposal(
    public val id: String,
    public val userId: String,
    public val kind: ProposalKind,
    public val payload: JsonElement,
    public val summary: String,
    public val status: ProposalStatus,
    public val createdBy: ProposalCreator
)
