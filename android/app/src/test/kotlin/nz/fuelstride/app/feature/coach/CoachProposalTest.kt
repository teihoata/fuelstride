package nz.fuelstride.app.feature.coach

import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CoachProposalTest {
    @Test
    fun acceptingAndRejectingProposalsUpdatesCards() = runTest {
        val service = FakeCoachService()
        val pending = makeProposal(id = "p1")
        val second = makeProposal(id = "p2", summary = "Swap Wednesday dinner to pasta.")
        service.acceptResult = ApiResult.Success(makeProposal(id = "p1", status = ProposalStatus.ACCEPTED))
        service.rejectResult = ApiResult.Success(makeProposal(id = "p2", status = ProposalStatus.REJECTED))
        val model = makeLoadedConversationModel(service, proposals = listOf(pending, second))

        model.acceptProposal("p1")
        model.rejectProposal("p2")

        assertEquals(listOf("p1"), service.acceptedIds)
        assertEquals(listOf("p2"), service.rejectedIds)
        val cards = model.state.value.messages.flatMap { it.proposals }
        assertEquals(ProposalStatus.ACCEPTED, cards.first { it.proposal.id == "p1" }.proposal.status)
        assertEquals(ProposalStatus.REJECTED, cards.first { it.proposal.id == "p2" }.proposal.status)
        assertTrue(cards.all { !it.isBusy && it.errorMessage == null })
    }

    @Test
    fun proposalOfflineFailureShowsCardError() = runTest {
        val service = FakeCoachService()
        service.acceptResult = ApiResult.Offline
        val model = makeLoadedConversationModel(service, proposals = listOf(makeProposal(id = "p1")))

        model.acceptProposal("p1")

        val card = model.state.value.messages.flatMap { it.proposals }.first()
        assertEquals(ProposalStatus.PENDING, card.proposal.status)
        assertFalse(card.isBusy)
        assertEquals(CoachCopy.OFFLINE_PROPOSAL_ERROR, card.errorMessage)
    }

    @Test
    fun proposalFailureMessageIsShownOnCard() = runTest {
        val service = FakeCoachService()
        service.rejectResult = ApiResult.Error(ErrorCode.NOT_FOUND, "That proposal no longer exists.")
        val model = makeLoadedConversationModel(service, proposals = listOf(makeProposal(id = "p1")))

        model.rejectProposal("p1")

        val card = model.state.value.messages.flatMap { it.proposals }.first()
        assertEquals(ProposalStatus.PENDING, card.proposal.status)
        assertFalse(card.isBusy)
        assertEquals("That proposal no longer exists.", card.errorMessage)
    }

    @Test
    fun proposalConsentRequiredShowsAiOffState() = runTest {
        val service = FakeCoachService()
        service.acceptResult = ApiResult.Error(ErrorCode.CONSENT_REQUIRED, "Turn on AI processing first")
        val model = makeLoadedConversationModel(service, proposals = listOf(makeProposal(id = "p1")))

        model.acceptProposal("p1")

        assertEquals(CoachScreenState.NoConsent, model.state.value.screen)
        val card = model.state.value.messages.flatMap { it.proposals }.first()
        assertFalse(card.isBusy)
    }

    @Test
    fun streamedProposalIsShownInlineAndDeduplicated() = runTest {
        val service = FakeCoachService()
        val proposal = makeProposal(id = "p1")
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(
            StreamScript.Events(
                listOf(
                    CoachStreamEvent.TextDelta("Here is a change."),
                    CoachStreamEvent.ProposalEvent(proposal),
                    CoachStreamEvent.ProposalEvent(proposal),
                    CoachStreamEvent.Done("m9")
                )
            )
        )
        model.onInputChange("Change my plan")

        model.send()

        assertEquals(1, service.streamCallCount)
        val assistant = model.state.value.messages.last()
        assertEquals("Here is a change.", assistant.text)
        assertEquals(1, assistant.proposals.size)
        assertEquals("p1", assistant.proposals.first().proposal.id)
        assertEquals(CoachMessageRole.ASSISTANT, assistant.role)
        assertFalse(assistant.isStreaming)
    }
}
