package nz.fuelstride.app.feature.review

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.Flow
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.core.repository.TrainingRepository

/** What the weekly review reads, and which week's was last opened. */
interface ReviewGateway {
    /** The newest finished week, or the one starting on the Monday [weekStart]. */
    fun review(weekStart: String? = null): Flow<Loadable<WeeklyReview>>

    /** The Monday of the newest review opened on this phone. */
    fun openedWeek(): String?
    fun markOpened(weekStart: String)
}

internal class CoreReviewGateway(private val training: TrainingRepository, private val marks: ReviewMarkStore) :
    ReviewGateway {
    override fun review(weekStart: String?): Flow<Loadable<WeeklyReview>> = training.weeklyReview(weekStart)

    override fun openedWeek(): String? = marks.openedWeek()

    override fun markOpened(weekStart: String) {
        // Looking back at an older week does not bring the newest one back to Today.
        if (weekStart > openedWeek().orEmpty()) marks.markOpened(weekStart)
    }
}

/** Kept on this phone, like the refuel mark: opening a review changes nothing on the server. */
internal class ReviewMarkStore(context: Context) {
    private val preferences: SharedPreferences =
        context.applicationContext.getSharedPreferences(FILE_NAME, Context.MODE_PRIVATE)

    fun openedWeek(): String? = preferences.getString(KEY_OPENED_WEEK, null)

    fun markOpened(weekStart: String) {
        preferences.edit().putString(KEY_OPENED_WEEK, weekStart).apply()
    }

    private companion object {
        private const val FILE_NAME = "fuelstride_review"
        private const val KEY_OPENED_WEEK = "opened_week"
    }
}
