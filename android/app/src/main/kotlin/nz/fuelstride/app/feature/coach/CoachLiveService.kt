package nz.fuelstride.app.feature.coach

import kotlinx.coroutines.flow.Flow
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.CoachThread
import nz.fuelstride.core.model.CoachThreadCreateBody
import nz.fuelstride.core.model.CoachThreadDetail
import nz.fuelstride.core.model.CoachThreadListResponse
import nz.fuelstride.core.model.CoachThreadParams
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.CreateCoachThreadRequest
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalListQuery
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.SendCoachMessageBody
import nz.fuelstride.core.model.SendCoachMessageRequest
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.AccountRepository
import nz.fuelstride.core.repository.CoachRepository
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.core.repository.TrainingRepository

/** The live service: cached-first repositories over the session API client. */
internal class CoachLiveService(
    private val coach: CoachRepository,
    private val account: AccountRepository,
    private val training: TrainingRepository
) : CoachServicing {
    override fun planChanges(): Flow<Unit> = training.planChanges

    override fun consent(): Flow<Loadable<Consent>> = account.consent()

    override fun threads(): Flow<Loadable<CoachThreadListResponse>> = coach.threads()

    override fun thread(id: String): Flow<Loadable<CoachThreadDetail>> = coach.thread(id)

    override fun pendingProposals(): Flow<Loadable<ProposalListResponse>> =
        coach.proposals(ProposalListQuery(status = ProposalStatus.PENDING))

    override suspend fun createThread(body: CoachThreadCreateBody): ApiResult<CoachThread> =
        coach.createThread(CreateCoachThreadRequest(body))

    override suspend fun sendMessage(threadId: String, content: String): ApiResult<Flow<CoachStreamEvent>> =
        coach.sendMessage(
            SendCoachMessageRequest(
                params = CoachThreadParams(threadId),
                body = SendCoachMessageBody(content)
            )
        )

    override suspend fun acceptProposal(id: String): ApiResult<Proposal> = coach.acceptProposal(id)

    override suspend fun rejectProposal(id: String): ApiResult<Proposal> = coach.rejectProposal(id)
}
