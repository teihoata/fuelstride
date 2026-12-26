package nz.fuelstride.app.feature.train

import java.time.LocalDate
import kotlinx.serialization.json.encodeToJsonElement
import nz.fuelstride.core.model.Aisle
import nz.fuelstride.core.model.ConnectMethod
import nz.fuelstride.core.model.Connection
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.CookingSkill
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.DailySummary
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.DietaryPattern
import nz.fuelstride.core.model.DietaryPrefs
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.FitnessTrendDay
import nz.fuelstride.core.model.FitnessTrendResponse
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GeneratedBy
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalAvailability
import nz.fuelstride.core.model.GoalCurrentResponse
import nz.fuelstride.core.model.GoalKind
import nz.fuelstride.core.model.GoalStatus
import nz.fuelstride.core.model.Ingredient
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.MealPlanDay
import nz.fuelstride.core.model.MealPlanMeal
import nz.fuelstride.core.model.MealPlanStatus
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.Nutrition
import nz.fuelstride.core.model.NutritionTargets
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.PlanWeek
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.Profile
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalCreator
import nz.fuelstride.core.model.ProposalKind
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.model.Readiness
import nz.fuelstride.core.model.ReadinessDriver
import nz.fuelstride.core.model.ReadinessDriverKey
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.model.RecipeOrigin
import nz.fuelstride.core.model.RefuelAmounts
import nz.fuelstride.core.model.RefuelEffort
import nz.fuelstride.core.model.RefuelGuidance
import nz.fuelstride.core.model.RefuelMeal
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.Sport
import nz.fuelstride.core.model.TrainingInsightWeek
import nz.fuelstride.core.model.TrainingInsightsResponse
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.TrainingPlanStatus
import nz.fuelstride.core.model.User
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.model.WorkoutIntensity
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.model.WorkoutStep

internal object SampleData {
    const val USER_ID: String = "01936c8e-1c2a-7000-8000-000000000001"
    const val TODAY: String = "2026-12-21"

    val profile: Profile = Profile(
        userId = USER_ID,
        displayName = "Alex Tane",
        birthYear = 1990,
        sex = nz.fuelstride.core.model.Sex.UNSPECIFIED,
        heightCm = 175.0,
        weightKg = 72.5,
        timeZone = "Pacific/Auckland",
        locale = "en-NZ",
        energyUnit = EnergyUnit.KJ,
        dietary = DietaryPrefs(
            pattern = DietaryPattern.OMNIVORE,
            allergens = emptyList(),
            dislikes = emptyList(),
            cookingSkill = CookingSkill.CONFIDENT,
            maxWeeknightMinutes = 30
        ),
        householdSize = 2
    )

    val me: MeResponse = MeResponse(
        user = User(id = USER_ID, email = "alex.tane@example.test", createdAt = "2026-12-01T08:00:00Z"),
        profile = profile
    )

    val workout: Workout = Workout(
        id = "01936c8e-1c2a-7000-8000-000000000003",
        userId = USER_ID,
        source = SourceId.GARMIN,
        sourceRecordId = "garmin-activity-10001",
        originApp = "Garmin Connect",
        originDevice = "Forerunner 265",
        sport = Sport.RUN,
        startTime = "2026-12-20T18:00:00Z",
        endTime = "2026-12-20T18:52:00Z",
        durationS = 3120.0,
        movingS = 3060.0,
        distanceM = 10000.0,
        elevationGainM = 85.0,
        energyKJ = 2600.0,
        avgHr = 152.0,
        maxHr = 174.0,
        avgPowerW = 245.0,
        normPowerW = 252.0,
        avgCadence = 176.0,
        hrZoneSeconds = listOf(600.0, 1200.0, 900.0, 300.0, 0.0),
        rpe = 6,
        load = 85.0,
        notes = "Felt strong on the hills."
    )

    /** [workout] ended at 7:52 am, so its window closes at 9:52 am. */
    val refuel: RefuelGuidance = RefuelGuidance(
        workoutId = workout.id,
        sport = Sport.RUN,
        durationMin = 52.0,
        effort = RefuelEffort.HARD,
        finishedAt = "2026-12-20T18:52:00Z",
        eatBy = "2026-12-20T20:52:00Z",
        amounts = RefuelAmounts(carbsG = 75.0, proteinG = 20.0, fluidMl = 600.0),
        weightKnown = true,
        anotherSessionToday = false,
        nextMeal = RefuelMeal(
            slot = MealSlot.BREAKFAST,
            recipeId = "01936c8e-1c2a-7000-8000-000000000009",
            title = "Overnight oats with berries",
            servings = 1.0,
            carbsG = 78.0,
            proteinG = 24.0
        ),
        nextMealCovers = true
    )

    val plannedToday: PlannedWorkout = PlannedWorkout(
        id = "01936c8e-1c2a-7000-8000-000000000007",
        date = TODAY,
        sport = Sport.RUN,
        title = "Easy run",
        purpose = "Build aerobic base",
        durationMin = 40.0,
        intensity = WorkoutIntensity.EASY,
        steps = listOf(
            WorkoutStep(description = "Warm up", durationMin = 10.0),
            WorkoutStep(description = "Easy run", durationMin = 25.0, target = "Conversational pace"),
            WorkoutStep(description = "Cool down", durationMin = 5.0)
        ),
        status = PlannedWorkoutStatus.PLANNED
    )

    val plannedIntervals: PlannedWorkout = PlannedWorkout(
        id = "01936c8e-1c2a-7000-8000-000000000008",
        date = "2026-12-22",
        sport = Sport.RUN,
        title = "Threshold intervals",
        purpose = "Build lactate threshold",
        durationMin = 50.0,
        intensity = WorkoutIntensity.THRESHOLD,
        steps = listOf(
            WorkoutStep(
                description = "Threshold intervals",
                durationMin = 8.0,
                distanceM = 1600.0,
                target = "4:20-4:30 /km",
                repeats = 4
            )
        ),
        status = PlannedWorkoutStatus.PLANNED
    )

    val plan: TrainingPlan = TrainingPlan(
        id = "01936c8e-1c2a-7000-8000-000000000006",
        userId = USER_ID,
        goalId = "01936c8e-1c2a-7000-8000-000000000002",
        status = TrainingPlanStatus.ACTIVE,
        startDate = TODAY,
        weeks = listOf(
            PlanWeek(
                index = 1,
                focus = "Base building",
                plannedLoad = 320.0,
                days = listOf(plannedToday, plannedIntervals)
            ),
            PlanWeek(index = 2, focus = "Build", plannedLoad = 360.0, days = emptyList())
        ),
        rationale = "A progressive four-week build with a cutback every fourth week.",
        generatedBy = GeneratedBy(model = "claude-opus-5-5", at = "2026-12-20T09:00:00Z")
    )

    val goal: Goal = Goal(
        id = "01936c8e-1c2a-7000-8000-000000000002",
        userId = USER_ID,
        kind = GoalKind.EVENT,
        title = "Auckland Half Marathon",
        sport = Sport.RUN,
        targetDate = "2027-04-18",
        availability = GoalAvailability(
            daysPerWeek = 4,
            minutesPerDay = listOf(45, 0, 60, 0, 45, 90, 0)
        ),
        constraints = listOf("Keep long runs on Saturdays"),
        status = GoalStatus.ACTIVE
    )

    val currentGoal: GoalCurrentResponse = GoalCurrentResponse(goal)

    val proposal: Proposal = Proposal(
        id = "01936c8e-1c2a-7000-8000-000000000014",
        userId = USER_ID,
        kind = ProposalKind.TRAINING_PLAN,
        payload = FuelstrideJson.encodeToJsonElement(TrainingPlan.serializer(), plan),
        summary = "A four-week threshold block with a cutback week.",
        status = ProposalStatus.PENDING,
        createdBy = ProposalCreator.COACH
    )

    val proposals: ProposalListResponse = ProposalListResponse(items = listOf(proposal), nextCursor = null)

    val daily: DailyResponse = DailyResponse(
        from = TODAY,
        to = TODAY,
        days = listOf(
            DailySummary(
                date = TODAY,
                sleepS = 28800.0,
                restingHr = 48.0,
                hrvMs = 62.0,
                steps = 8420,
                activeEnergyKJ = 3200.0,
                weightKg = 72.4,
                load = 85.0,
                readiness = Readiness.Ok(
                    score = 78,
                    drivers = listOf(
                        ReadinessDriver(key = ReadinessDriverKey.HRV, contribution = 15.0),
                        ReadinessDriver(key = ReadinessDriverKey.RESTING_HR, contribution = 10.0),
                        ReadinessDriver(key = ReadinessDriverKey.SLEEP, contribution = 8.0),
                        ReadinessDriver(key = ReadinessDriverKey.LOAD, contribution = -5.0)
                    )
                )
            )
        )
    )

    val targets: NutritionTargetsResponse = NutritionTargetsResponse(
        from = TODAY,
        to = TODAY,
        targets = listOf(
            NutritionTargets(
                date = TODAY,
                dayType = DayType.HARD,
                energyKJ = 11500.0,
                proteinG = 135.0,
                carbsG = 420.0,
                fatG = 95.0,
                fibreG = 35.0,
                fluidMl = 3000.0
            )
        )
    )

    val recipe: Recipe = Recipe(
        id = "01936c8e-1c2a-7000-8000-000000000008",
        title = "Overnight oats with berries",
        servings = 2,
        timeMin = 10.0,
        ingredients = listOf(
            Ingredient(
                name = "Rolled oats",
                quantity = 80.0,
                unit = QuantityUnit.G,
                grams = 80.0,
                category = Aisle.PANTRY
            )
        ),
        steps = listOf("Combine oats and milk in a jar.", "Chill overnight and top with berries."),
        perServing = Nutrition(energyKJ = 1850.0, proteinG = 24.0, carbsG = 68.0, fatG = 18.0, fibreG = 9.0),
        tags = listOf("breakfast", "high-carb"),
        origin = RecipeOrigin.LIBRARY
    )

    val recipes: RecipeListResponse = RecipeListResponse(items = listOf(recipe), nextCursor = null)

    val mealPlan: MealPlan = MealPlan(
        id = "01936c8e-1c2a-7000-8000-000000000009",
        userId = USER_ID,
        weekStart = TODAY,
        status = MealPlanStatus.ACTIVE,
        days = listOf(
            MealPlanDay(
                date = TODAY,
                meals = listOf(
                    MealPlanMeal(slot = MealSlot.BREAKFAST, recipeId = recipe.id, servings = 1.0),
                    MealPlanMeal(slot = MealSlot.SNACK, recipeId = recipe.id, servings = 1.0)
                )
            )
        )
    )

    val insights: TrainingInsightsResponse = TrainingInsightsResponse(
        generatedAt = "2026-12-21T07:00:00Z",
        averageWeeklyLoad = 310.0,
        weeks = listOf(
            TrainingInsightWeek(weekStart = "2026-12-07", load = 280.0, plannedLoad = 300.0),
            TrainingInsightWeek(weekStart = "2026-12-14", load = 320.0, plannedLoad = 320.0)
        )
    )

    /** Six invented weeks of the server's fitness and fatigue. */
    val fitness: FitnessTrendResponse = FitnessTrendResponse(
        from = "2026-11-10",
        to = "2026-12-21",
        days = (0 until 42).map { index ->
            val fitness = 38.0 + index * 0.45
            val fatigue = 40.0 + index * 0.4 + (index % 7) * 4.0
            FitnessTrendDay(
                date = LocalDate.of(2026, 11, 10).plusDays(index.toLong()).toString(),
                fitness = fitness,
                fatigue = fatigue,
                form = fitness - fatigue
            )
        }
    )

    /** Eight invented weeks with nights and weigh-ins missing, so the gaps show. */
    val trendDays: DailyResponse = DailyResponse(
        from = "2026-10-27",
        to = "2026-12-21",
        days = (55 downTo 0).map { back ->
            DailySummary(
                date = LocalDate.of(2026, 12, 21).minusDays(back.toLong()).toString(),
                sleepS = if (back % 9 == 4 || back % 9 == 5) null else 25_200.0 + (back * 977) % 5_400,
                hrvMs = if (back % 11 == 6) null else 55.0 + (back * 7) % 17,
                weightKg = if (back % 3 == 0 || back < 3) 72.0 + back / 40.0 else null,
                load = 0.0
            )
        }
    )

    val workouts: WorkoutListResponse = WorkoutListResponse(items = listOf(workout), nextCursor = null)

    val connections: ConnectionListResponse = ConnectionListResponse(
        items = listOf(
            Connection(
                provider = SourceId.OURA,
                status = ConnectionStatus.CONNECTED,
                available = true,
                connectMethod = ConnectMethod.OAUTH,
                attribution = null,
                policyNote = null,
                connectedAt = "2026-12-01T09:00:00Z",
                lastSyncedAt = "2026-12-20T21:00:00Z"
            )
        ),
        nextCursor = null
    )
}
