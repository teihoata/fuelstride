package nz.fuelstride.app.feature.goal

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import nz.fuelstride.app.feature.train.SampleData
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalCreateBody
import nz.fuelstride.core.model.GoalCurrentResponse
import nz.fuelstride.core.model.GoalUpdateBody
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable

internal class FakeGoalGateway(
    var saved: Goal? = SampleData.goal,
    var updates: List<Loadable<GoalCurrentResponse>>? = null
) : GoalGateway {
    val created = mutableListOf<GoalCreateBody>()
    val changed = mutableListOf<Pair<String, GoalUpdateBody>>()
    var fresh: ApiResult<GoalCurrentResponse>? = null
    var saveResult: ApiResult<Goal> = ApiResult.Success(SampleData.goal)

    override fun current(): Flow<Loadable<GoalCurrentResponse>> {
        val answers = updates ?: listOf(Loadable.Content(GoalCurrentResponse(saved), isStale = false))
        return flowOf(*answers.toTypedArray())
    }

    override suspend fun freshCurrent(): ApiResult<GoalCurrentResponse> =
        fresh ?: ApiResult.Success(GoalCurrentResponse(saved))

    override suspend fun create(body: GoalCreateBody): ApiResult<Goal> {
        created += body
        return saveResult
    }

    override suspend fun update(id: String, body: GoalUpdateBody): ApiResult<Goal> {
        changed += id to body
        return saveResult
    }
}
