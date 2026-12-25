package nz.fuelstride.app.feature.goal

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import nz.fuelstride.core.model.CreateGoalRequest
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalCreateBody
import nz.fuelstride.core.model.GoalCurrentResponse
import nz.fuelstride.core.model.GoalParams
import nz.fuelstride.core.model.GoalUpdateBody
import nz.fuelstride.core.model.UpdateGoalRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.AccountRepository
import nz.fuelstride.core.repository.Loadable

/** The goal in use: what changing it later reads and writes. */
interface GoalGateway {
    /** The saved copy first, then the server's. */
    fun current(): Flow<Loadable<GoalCurrentResponse>>
    suspend fun freshCurrent(): ApiResult<GoalCurrentResponse>
    suspend fun create(body: GoalCreateBody): ApiResult<Goal>
    suspend fun update(id: String, body: GoalUpdateBody): ApiResult<Goal>
}

internal class CoreGoalGateway(private val account: AccountRepository, private val api: ApiClient) : GoalGateway {
    override fun current(): Flow<Loadable<GoalCurrentResponse>> = account.currentGoal()

    override suspend fun freshCurrent(): ApiResult<GoalCurrentResponse> = api.currentGoal()

    override suspend fun create(body: GoalCreateBody): ApiResult<Goal> = saved(api.createGoal(CreateGoalRequest(body)))

    override suspend fun update(id: String, body: GoalUpdateBody): ApiResult<Goal> =
        saved(api.updateGoal(UpdateGoalRequest(GoalParams(id), body)))

    private suspend fun saved(result: ApiResult<Goal>): ApiResult<Goal> {
        if (result is ApiResult.Success) account.goalChanged(result.data)
        return result
    }
}

/** Tells the tabs a goal was saved, and Train that a new plan was asked for. */
object GoalSignals {
    val revision: MutableStateFlow<Int> = MutableStateFlow(0)
    val planRequested: MutableStateFlow<Boolean> = MutableStateFlow(false)
}
