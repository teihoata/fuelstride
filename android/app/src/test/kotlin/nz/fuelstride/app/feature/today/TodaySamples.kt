package nz.fuelstride.app.feature.today

import java.time.LocalDate
import nz.fuelstride.app.feature.train.SampleData
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.ReadinessDriverKey
import nz.fuelstride.core.model.WorkoutIntensity
import nz.fuelstride.design.Energy

/** Invented Today content for each kind of day. */
internal object TodaySamples {
    private val oats = MealUi(MealSlot.LUNCH, "Chicken rice bowl", 1.0)

    private val threshold = SampleData.plannedToday.copy(
        title = "Threshold intervals",
        intensity = WorkoutIntensity.THRESHOLD,
        durationMin = 50.0
    )

    private val stats = listOf(
        HeroStat("Sleep", "7 h 42", "Sleep 7 hours 42 minutes."),
        HeroStat("HRV", "+6 ms", "HRV 6 milliseconds above your recent average.")
    )

    val hardDay: TodayContent = TodayContent(
        date = LocalDate.of(2026, 12, 21),
        initials = "AT",
        statement = "Hard day. Eat for it.",
        dayType = DayType.HARD,
        shop = TodayShopUi(itemsLeft = 14, totalCents = 8640),
        nextMeal = oats,
        energyUnit = EnergyUnit.KJ,
        readiness = ReadinessUi.Ready(
            score = 78,
            drivers = listOf(
                DriverUi(ReadinessDriverKey.HRV, "HRV", 15.0),
                DriverUi(ReadinessDriverKey.RESTING_HR, "Resting heart rate", 10.0),
                DriverUi(ReadinessDriverKey.SLEEP, "Sleep", 8.0),
                DriverUi(ReadinessDriverKey.LOAD, "Recent load", -5.0)
            )
        ),
        workout = TodayWorkoutUi(
            planId = SampleData.plan.id,
            planned = threshold,
            completed = null,
            completedToday = emptyList(),
            isSubmitting = false
        ),
        fuel = FuelUi(
            targets = SampleData.targets.targets.first(),
            dayType = DayType.HARD,
            meals = listOf(oats),
            hasMealPlan = true
        ),
        waitingProposals = listOf(SampleData.proposal),
        lastSyncLabel = "Last synced 21/12/2026 10:00",
        notice = null,
        heroStats = stats
    )

    val review: TodayContent = hardDay.copy(
        review = TodayReviewUi(
            eyebrow = "Week of 14/12/2026",
            headline = "Every session done.",
            detail = "4 planned sessions, done. 3 h 25 min recorded in all.",
            energy = Energy.Stride
        )
    )

    val easyDay: TodayContent = hardDay.copy(
        statement = "Easy day. Keep it easy.",
        dayType = DayType.EASY,
        workout = hardDay.workout.copy(planned = SampleData.plannedToday),
        waitingProposals = emptyList()
    )

    val restDay: TodayContent = easyDay.copy(
        statement = "Rest. You earned it.",
        dayType = DayType.REST,
        workout = TodayWorkoutUi(
            planId = SampleData.plan.id,
            planned = null,
            completed = null,
            completedToday = emptyList(),
            isSubmitting = false
        )
    )

    val noPlan: TodayContent = restDay.copy(
        statement = "No plan yet. Set a goal.",
        dayType = null,
        workout = TodayWorkoutUi(
            planId = null,
            planned = null,
            completed = null,
            completedToday = emptyList(),
            isSubmitting = false,
            noPlan = true
        )
    )

    val done: TodayContent = hardDay.copy(
        statement = "Done. Recover well.",
        isDone = true,
        workout = TodayWorkoutUi(
            planId = SampleData.plan.id,
            planned = threshold.copy(
                status = PlannedWorkoutStatus.DONE,
                completedWorkoutId = SampleData.workout.id
            ),
            completed = SampleData.workout,
            completedToday = listOf(SampleData.workout),
            isSubmitting = false
        ),
        waitingProposals = emptyList(),
        notice = "Workout marked done."
    )

    /** Straight after the session, with breakfast planned that covers it. */
    val refuel: TodayContent = done.copy(
        statement = "Done. Refuel.",
        notice = null,
        nextMeal = MealUi(MealSlot.BREAKFAST, "Overnight oats with berries", 1.0),
        refuel = RefuelUi(
            eyebrow = "Eat by 9:52 am",
            amounts = RefuelAmountsUi(carbsG = 75, proteinG = 20, fluid = "600 ml"),
            reason = "After your hard 52 min run.",
            mealLine = "Breakfast covers it: Overnight oats with berries.",
            weightLine = null,
            step = RefuelStep.OPEN_FUEL
        )
    )

    /** The longest card: a second session today, a meal that falls short and no weight. */
    val refuelShort: TodayContent = refuel.copy(
        nextMeal = MealUi(MealSlot.LUNCH, "Tuna and bean salad", 1.0),
        refuel = RefuelUi(
            eyebrow = "Eat by 12:15 pm",
            amounts = RefuelAmountsUi(carbsG = 120, proteinG = 40, fluid = "1.0 L"),
            reason = "After your hard 2 h 10 min ride. You train again today, so eat soon.",
            mealLine = "Lunch falls short: Tuna and bean salad has 45 g carbs and 32 g protein.",
            weightLine = "Based on a typical weight. Add yours in Settings.",
            step = RefuelStep.ASK_COACH
        )
    )

    /** A short easy session. */
    val refuelLight: TodayContent = refuel.copy(
        statement = "Done. Eat as usual.",
        nextMeal = oats,
        refuel = RefuelUi(
            eyebrow = "Refuel",
            amounts = null,
            reason = "After your easy 30 min run.",
            mealLine = "Next: lunch, Chicken rice bowl.",
            weightLine = null,
            step = RefuelStep.OPEN_FUEL
        )
    )

    val nothingYet: TodayContent = hardDay.copy(
        statement = "No plan yet. Set a goal.",
        heroStats = emptyList(),
        dayType = null,
        initials = null,
        shop = null,
        nextMeal = null,
        readiness = ReadinessUi.NotEnough(
            missing = listOf("sleep", "HRV", "resting heart rate"),
            needsSevenDays = false
        ),
        workout = TodayWorkoutUi(null, null, null, emptyList(), false),
        fuel = FuelUi(targets = null, dayType = null, meals = emptyList(), hasMealPlan = false),
        waitingProposals = emptyList(),
        lastSyncLabel = "Not synced yet"
    )
}
