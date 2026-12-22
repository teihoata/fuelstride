@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.core.model.SourceId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class OnboardingProgressStoreTest {
    private lateinit var store: SharedPreferencesOnboardingProgressStore

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        context.getSharedPreferences("onboarding_progress", Context.MODE_PRIVATE).edit().clear().commit()
        store = SharedPreferencesOnboardingProgressStore(context)
    }

    @Test
    fun emptyStoreStartsAtWelcome() {
        val progress = store.load()

        assertEquals(OnboardingStep.WELCOME, progress.step)
        assertEquals(OnboardingProgress.SEX_UNSPECIFIED_INDEX, progress.sexIndex)
        assertEquals("45", progress.goalMinutes)
        assertNull(progress.aiConsentOn)
        assertNull(progress.goalTargetDateMillis)
    }

    @Test
    fun roundTripsEveryField() {
        val progress = OnboardingProgress(
            step = OnboardingStep.AI_CONSENT,
            email = "alex.tane@example.test",
            signedIn = true,
            birthYear = "1990",
            sexIndex = 1,
            heightCm = "175",
            weightKg = "72.5",
            goalKindIndex = 2,
            goalTitle = "Auckland Half Marathon",
            goalSportIndex = 1,
            goalTargetDateMillis = 1_808_000_000_000L,
            goalDays = setOf(0, 2, 4, 5),
            goalMinutes = "50",
            goalId = "goal-1",
            aiConsentOn = true,
            aiSources = setOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT),
            firstPlanStarted = true,
            completed = true
        )

        store.save(progress)

        assertEquals(progress, store.load())
    }

    @Test
    fun keepsAnExplicitNoToAiConsent() {
        store.save(OnboardingProgress(step = OnboardingStep.FIRST_SYNC, aiConsentOn = false))

        val loaded = store.load()

        assertEquals(OnboardingStep.FIRST_SYNC, loaded.step)
        assertEquals(false, loaded.aiConsentOn)
    }

    @Test
    fun clearResetsToTheBeginning() {
        store.save(
            OnboardingProgress(
                step = OnboardingStep.FIRST_PLAN,
                email = "alex.tane@example.test",
                aiConsentOn = true
            )
        )

        store.clear()

        assertEquals(OnboardingProgress(), store.load())
    }

    @Test
    fun unknownSavedValuesFallBackSafely() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        context.getSharedPreferences("onboarding_progress", Context.MODE_PRIVATE)
            .edit()
            .putString("step", "NOT_A_STEP")
            .putString("goal_days", "0,8,2,bad")
            .putString("ai_sources", "oura,not_a_source,file_import")
            .putLong("goal_date", -1L)
            .commit()

        val loaded = store.load()

        assertEquals(OnboardingStep.WELCOME, loaded.step)
        assertEquals(setOf(0, 2), loaded.goalDays)
        assertEquals(setOf(SourceId.OURA, SourceId.FILE_IMPORT), loaded.aiSources)
        assertNull(loaded.goalTargetDateMillis)
    }
}
