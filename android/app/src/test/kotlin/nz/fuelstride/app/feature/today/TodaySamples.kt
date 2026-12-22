package nz.fuelstride.app.feature.today

import java.time.LocalDate
import nz.fuelstride.app.feature.train.SampleData
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.ReadinessDriverKey

/** Invented Today content for each kind of day. */
internal object TodaySamples {
    private val oats = MealUi(MealSlot.LUNCH, "Chicken rice bowl", 1.0)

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
            planned = SampleData.plannedToday,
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
        notice = null
    )

    val easyDay: TodayContent = hardDay.copy(
        statement = "Easy day. Keep it easy.",
        dayType = DayType.EASY,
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

    val done: TodayContent = hardDay.copy(
        statement = "Done. Refuel.",
        workout = TodayWorkoutUi(
            planId = SampleData.plan.id,
            planned = SampleData.plannedToday.copy(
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

    val nothingYet: TodayContent = hardDay.copy(
        statement = "No plan yet. Set a goal.",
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
