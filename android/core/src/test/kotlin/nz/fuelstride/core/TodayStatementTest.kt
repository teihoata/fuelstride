package nz.fuelstride.core

import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.Sport
import nz.fuelstride.core.model.WorkoutIntensity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TodayStatementTest {
    private fun planned(
        minutes: Double = 40.0,
        intensity: WorkoutIntensity = WorkoutIntensity.EASY,
        status: PlannedWorkoutStatus = PlannedWorkoutStatus.PLANNED
    ) = PlannedWorkout(
        id = "w",
        date = "2026-12-22",
        sport = Sport.RUN,
        title = "Run",
        purpose = "",
        durationMin = minutes,
        intensity = intensity,
        steps = emptyList(),
        status = status
    )

    @Test
    fun doneWinsOverEverything() {
        assertEquals("Done. Recover well.", todayStatement(true, DayType.REST, true, 10))
        assertEquals("Done. Recover well.", todayStatement(true, DayType.HARD, false, 10))
    }

    @Test
    fun refuellingWinsWhileItsCardIsShown() {
        assertEquals("Done. Refuel.", todayStatement(true, DayType.HARD, true, 10, RefuelStage.AMOUNTS))
        // A second session is still to come, so the day is not done.
        assertEquals("Done. Refuel.", todayStatement(false, DayType.HARD, true, 80, RefuelStage.AMOUNTS))
        assertEquals("Done. Eat as usual.", todayStatement(true, null, false, null, RefuelStage.NEXT_MEAL))
    }

    @Test
    fun anyFinishedWorkoutIsDoneUnlessASessionIsStillToCome() {
        assertTrue(isTodayDone(emptyList(), hasFinishedWorkout = true))
        assertFalse(isTodayDone(emptyList(), hasFinishedWorkout = false))
        assertTrue(isTodayDone(listOf(planned(status = PlannedWorkoutStatus.DONE)), hasFinishedWorkout = false))
        assertTrue(isTodayDone(listOf(planned(status = PlannedWorkoutStatus.SKIPPED)), hasFinishedWorkout = true))
        assertFalse(isTodayDone(listOf(planned(status = PlannedWorkoutStatus.SKIPPED)), hasFinishedWorkout = false))
        val twoADay = listOf(planned(status = PlannedWorkoutStatus.DONE), planned())
        assertFalse(isTodayDone(twoADay, hasFinishedWorkout = true))
    }

    @Test
    fun restDayInAPlan() {
        assertEquals("Rest. You earned it.", todayStatement(false, DayType.REST, true, 90))
    }

    @Test
    fun hardDayWithLowReadinessGoesByFeel() {
        assertEquals("Hard day planned. Go by feel.", todayStatement(false, DayType.HARD, true, 49))
        assertEquals("Hard day planned. Go by feel.", todayStatement(false, DayType.LONG, true, 0))
    }

    @Test
    fun hardDayEatsForIt() {
        assertEquals("Hard day. Eat for it.", todayStatement(false, DayType.HARD, true, 50))
        assertEquals("Hard day. Eat for it.", todayStatement(false, DayType.LONG, true, null))
    }

    @Test
    fun easyDay() {
        assertEquals("Easy day. Keep it easy.", todayStatement(false, DayType.EASY, true, 20))
    }

    @Test
    fun noActivePlan() {
        assertEquals("No plan yet. Set a goal.", todayStatement(false, null, false, 80))
        assertEquals("No plan yet. Set a goal.", todayStatement(false, DayType.REST, false, 80))
    }

    @Test
    fun anythingElse() {
        assertEquals("Ready when you are.", todayStatement(false, null, true, null))
    }

    @Test
    fun thePlannedSessionDecidesOverTheFuelDayType() {
        assertEquals(DayType.EASY, todayDayType(DayType.HARD, planned(), true))
        assertEquals(DayType.HARD, todayDayType(DayType.EASY, planned(intensity = WorkoutIntensity.VO2), true))
    }

    @Test
    fun withNoSessionTheFuelDayTypeDecides() {
        assertEquals(DayType.LONG, todayDayType(DayType.LONG, null, true))
        assertEquals(
            DayType.HARD,
            todayDayType(DayType.HARD, planned(status = PlannedWorkoutStatus.SKIPPED), true)
        )
        assertEquals(DayType.REST, todayDayType(null, null, true))
        assertNull(todayDayType(null, null, false))
        assertNull(todayDayType(DayType.REST, null, false))
        assertEquals(DayType.REST, todayDayType(DayType.REST, null, true))
        // A recorded workout gives a day without a plan its own type.
        assertEquals(DayType.EASY, todayDayType(DayType.EASY, null, false))
    }

    @Test
    fun dayTypeFromThePlannedWorkout() {
        assertEquals(DayType.EASY, todayDayType(null, planned(), true))
        assertEquals(DayType.EASY, todayDayType(null, planned(intensity = WorkoutIntensity.STEADY), true))
        assertEquals(DayType.HARD, todayDayType(null, planned(intensity = WorkoutIntensity.THRESHOLD), true))
        assertEquals(DayType.HARD, todayDayType(null, planned().copy(title = "Race day"), true))
        assertEquals(DayType.EASY, todayDayType(null, planned().copy(title = "Embrace the hills"), true))
        assertEquals(DayType.LONG, todayDayType(null, planned(minutes = 90.0), true))
    }
}
