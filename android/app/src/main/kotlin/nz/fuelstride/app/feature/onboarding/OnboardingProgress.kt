@file:Suppress("MagicNumber")

package nz.fuelstride.app.feature.onboarding

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import nz.fuelstride.core.model.SourceId

/** The steps of the onboarding flow, in the order they are shown. */
enum class OnboardingStep {
    WELCOME,
    SIGN_IN,
    ABOUT_YOU,
    GOAL,
    CONNECT_SOURCES,
    AI_CONSENT,
    AI_KEY,
    FIRST_SYNC,
    FIRST_PLAN
}

/**
 * Everything the onboarding flow remembers so a person can close the app and pick up where
 * they left off. Field values are stored as typed text so partially entered input survives too.
 */
data class OnboardingProgress(
    val step: OnboardingStep = OnboardingStep.WELCOME,
    val email: String = "",
    val signedIn: Boolean = false,
    val birthYear: String = "",
    val sexIndex: Int = SEX_UNSPECIFIED_INDEX,
    val heightCm: String = "",
    val weightKg: String = "",
    val goalKindIndex: Int = 0,
    val goalTitle: String = "",
    val goalSportIndex: Int = 0,
    val goalTargetDateMillis: Long? = null,
    val goalDays: Set<Int> = emptySet(),
    val goalMinutes: String = "45",
    val goalId: String? = null,
    val aiConsentOn: Boolean? = null,
    val aiSources: Set<SourceId> = emptySet(),
    val aiSourcesTouched: Boolean = false,
    val firstPlanStarted: Boolean = false,
    val completed: Boolean = false,
    /** Sign-in was shown again because the session ended, so it says why. */
    val sessionExpired: Boolean = false
) {
    companion object {
        /** Index of "Prefer not to say" in the About you sex control. */
        const val SEX_UNSPECIFIED_INDEX: Int = 2
    }
}

/** Persists [OnboardingProgress] across process death. */
interface OnboardingProgressStore {
    fun load(): OnboardingProgress

    fun save(progress: OnboardingProgress)

    fun clear()
}

/**
 * Stores onboarding progress in a private SharedPreferences file. Reads are synchronous so the
 * flow can open on the saved step straight away.
 */
class SharedPreferencesOnboardingProgressStore(context: Context) : OnboardingProgressStore {
    private val preferences = context.getSharedPreferences(FILE_NAME, Context.MODE_PRIVATE)

    override fun load(): OnboardingProgress = OnboardingProgress(
        step = readStep(),
        email = preferences.getString(KEY_EMAIL, "") ?: "",
        signedIn = preferences.getBoolean(KEY_SIGNED_IN, false),
        birthYear = preferences.getString(KEY_BIRTH_YEAR, "") ?: "",
        sexIndex = preferences.getInt(KEY_SEX_INDEX, OnboardingProgress.SEX_UNSPECIFIED_INDEX),
        heightCm = preferences.getString(KEY_HEIGHT_CM, "") ?: "",
        weightKg = preferences.getString(KEY_WEIGHT_KG, "") ?: "",
        goalKindIndex = preferences.getInt(KEY_GOAL_KIND_INDEX, 0),
        goalTitle = preferences.getString(KEY_GOAL_TITLE, "") ?: "",
        goalSportIndex = preferences.getInt(KEY_GOAL_SPORT_INDEX, 0),
        goalTargetDateMillis = preferences.getLong(KEY_GOAL_DATE, NO_DATE).takeIf { it != NO_DATE },
        goalDays = readDays(),
        goalMinutes = preferences.getString(KEY_GOAL_MINUTES, "45") ?: "45",
        goalId = preferences.getString(KEY_GOAL_ID, null),
        aiConsentOn = if (preferences.getBoolean(KEY_HAS_AI_CONSENT, false)) {
            preferences.getBoolean(KEY_AI_CONSENT, false)
        } else {
            null
        },
        aiSources = readSources(),
        aiSourcesTouched = preferences.getBoolean(KEY_AI_SOURCES_TOUCHED, false),
        firstPlanStarted = preferences.getBoolean(KEY_FIRST_PLAN_STARTED, false),
        completed = preferences.getBoolean(KEY_COMPLETED, false),
        sessionExpired = preferences.getBoolean(KEY_SESSION_EXPIRED, false)
    )

    override fun save(progress: OnboardingProgress) {
        preferences.edit()
            .putString(KEY_STEP, progress.step.name)
            .putString(KEY_EMAIL, progress.email)
            .putBoolean(KEY_SIGNED_IN, progress.signedIn)
            .putString(KEY_BIRTH_YEAR, progress.birthYear)
            .putInt(KEY_SEX_INDEX, progress.sexIndex)
            .putString(KEY_HEIGHT_CM, progress.heightCm)
            .putString(KEY_WEIGHT_KG, progress.weightKg)
            .putInt(KEY_GOAL_KIND_INDEX, progress.goalKindIndex)
            .putString(KEY_GOAL_TITLE, progress.goalTitle)
            .putInt(KEY_GOAL_SPORT_INDEX, progress.goalSportIndex)
            .putLong(KEY_GOAL_DATE, progress.goalTargetDateMillis ?: NO_DATE)
            .putString(KEY_GOAL_DAYS, progress.goalDays.joinToString(","))
            .putString(KEY_GOAL_MINUTES, progress.goalMinutes)
            .putString(KEY_GOAL_ID, progress.goalId)
            .putBoolean(KEY_AI_CONSENT, progress.aiConsentOn ?: false)
            .putBoolean(KEY_HAS_AI_CONSENT, progress.aiConsentOn != null)
            .putString(KEY_AI_SOURCES, progress.aiSources.joinToString(",") { it.name })
            .putBoolean(KEY_AI_SOURCES_TOUCHED, progress.aiSourcesTouched)
            .putBoolean(KEY_FIRST_PLAN_STARTED, progress.firstPlanStarted)
            .putBoolean(KEY_COMPLETED, progress.completed)
            .putBoolean(KEY_SESSION_EXPIRED, progress.sessionExpired)
            .apply()
    }

    override fun clear() {
        preferences.edit().clear().apply()
    }

    private fun readStep(): OnboardingStep {
        val name = preferences.getString(KEY_STEP, null) ?: return OnboardingStep.WELCOME
        return OnboardingStep.entries.firstOrNull { it.name == name } ?: OnboardingStep.WELCOME
    }

    private fun readDays(): Set<Int> {
        val raw = preferences.getString(KEY_GOAL_DAYS, "") ?: ""
        return raw.split(',').mapNotNull { it.toIntOrNull() }.filter { it in 0..6 }.toSet()
    }

    private fun readSources(): Set<SourceId> {
        val raw = preferences.getString(KEY_AI_SOURCES, "") ?: ""
        return raw.split(',').mapNotNull { name ->
            SourceId.entries.firstOrNull { it.name.equals(name, ignoreCase = true) }
        }.toSet()
    }

    private companion object {
        const val FILE_NAME: String = "onboarding_progress"
        const val KEY_STEP: String = "step"
        const val KEY_EMAIL: String = "email"
        const val KEY_SIGNED_IN: String = "signed_in"
        const val KEY_BIRTH_YEAR: String = "birth_year"
        const val KEY_SEX_INDEX: String = "sex_index"
        const val KEY_HEIGHT_CM: String = "height_cm"
        const val KEY_WEIGHT_KG: String = "weight_kg"
        const val KEY_GOAL_KIND_INDEX: String = "goal_kind_index"
        const val KEY_GOAL_TITLE: String = "goal_title"
        const val KEY_GOAL_SPORT_INDEX: String = "goal_sport_index"
        const val KEY_GOAL_DATE: String = "goal_date"
        const val KEY_GOAL_DAYS: String = "goal_days"
        const val KEY_GOAL_MINUTES: String = "goal_minutes"
        const val KEY_GOAL_ID: String = "goal_id"
        const val KEY_AI_CONSENT: String = "ai_consent"
        const val KEY_HAS_AI_CONSENT: String = "has_ai_consent"
        const val KEY_AI_SOURCES: String = "ai_sources"
        const val KEY_AI_SOURCES_TOUCHED: String = "ai_sources_touched"
        const val KEY_FIRST_PLAN_STARTED: String = "first_plan_started"
        const val KEY_COMPLETED: String = "completed"
        const val KEY_SESSION_EXPIRED: String = "session_expired"
        const val NO_DATE: Long = -1L
    }
}

/** Holds the current onboarding progress and writes every change straight to the store. */
class OnboardingProgressRepository(private val store: OnboardingProgressStore) {
    private val mutableProgress = MutableStateFlow(store.load())

    val progress: StateFlow<OnboardingProgress> = mutableProgress.asStateFlow()

    fun update(transform: (OnboardingProgress) -> OnboardingProgress) {
        val next = transform(mutableProgress.value)
        mutableProgress.value = next
        store.save(next)
    }

    /** Marks onboarding finished so the next launch opens the main tabs. */
    fun complete() {
        update { OnboardingProgress(completed = true) }
    }

    /**
     * Goes back to sign in after the session ended, keeping what was typed. Does nothing for
     * someone who has not got past sign in.
     */
    fun returnToSignIn(): Boolean {
        val current = mutableProgress.value
        if (!current.completed && current.step <= OnboardingStep.SIGN_IN) return false
        update {
            it.copy(
                step = OnboardingStep.SIGN_IN,
                signedIn = false,
                completed = false,
                sessionExpired = true
            )
        }
        return true
    }

    fun reset() {
        store.clear()
        mutableProgress.value = OnboardingProgress()
    }
}
