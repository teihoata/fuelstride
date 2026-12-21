package nz.fuelstride.app.feature.coach

import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CoachGatingTest {
    @Test
    fun loadsHistoryAndPendingProposals() = runTest {
        val service = FakeCoachService()
        val thread = makeThread()
        val detail = makeThreadDetail(
            messages = listOf(
                TestMessage("m1", CoachMessageRole.USER, "How should I taper?"),
                TestMessage("m2", CoachMessageRole.ASSISTANT, "For race week, keep the easy runs short.")
            )
        )
        val proposal = makeProposal()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Content(makeThreadPage(listOf(thread)), isStale = false))
        service.selectedThreadStates = listOf(Loadable.Content(detail, isStale = false))
        service.proposalStates = listOf(Loadable.Content(makeProposalPage(listOf(proposal)), isStale = false))
        val model = makeModel(service)

        model.start()

        val state = model.state.value
        assertEquals(CoachScreenState.Content, state.screen)
        assertEquals("t1", state.threadId)
        assertEquals(3, state.messages.size)
        assertEquals("How should I taper?", state.messages[0].text)
        assertEquals("For race week, keep the easy runs short.", state.messages[1].text)
        assertEquals("p1", state.messages[2].proposals.first().proposal.id)
        assertFalse(state.isStale)
        assertFalse(state.messages.first().isStreaming)
    }

    @Test
    fun emptyHistoryShowsEmptyState() = runTest {
        val service = FakeCoachService()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Empty)
        service.proposalStates = listOf(Loadable.Empty)
        val model = makeModel(service)

        model.start()

        val state = model.state.value
        assertEquals(CoachScreenState.Empty, state.screen)
        assertTrue(state.messages.isEmpty())
        assertEquals(null, state.threadId)
        assertEquals(1, service.threadsCallCount)
    }

    @Test
    fun noConsentShowsAiOffState() = runTest {
        val service = FakeCoachService()
        service.consentStates = listOf(Loadable.Content(makeConsent(aiProcessing = false), isStale = false))
        val model = makeModel(service)

        model.start()

        val state = model.state.value
        assertEquals(CoachScreenState.NoConsent, state.screen)
        assertEquals(0, service.threadsCallCount)
        assertFalse(state.isComposing)
        assertFalse(state.canSend)
    }

    @Test
    fun consentRequiredOnThreadsShowsAiOffState() = runTest {
        val service = FakeCoachService()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(
            Loadable.Error(LoadErrorKind.API, ErrorCode.CONSENT_REQUIRED, "Turn on AI processing first")
        )
        val model = makeModel(service)

        model.start()

        assertEquals(CoachScreenState.NoConsent, model.state.value.screen)
    }

    @Test
    fun featureUnavailableOnConsentShowsServerOffState() = runTest {
        val service = FakeCoachService()
        service.consentStates = listOf(
            Loadable.Error(LoadErrorKind.API, ErrorCode.FEATURE_UNAVAILABLE, "AI is not configured")
        )
        val model = makeModel(service)

        model.start()

        assertEquals(CoachScreenState.ServerUnavailable, model.state.value.screen)
        assertEquals(0, service.threadsCallCount)
    }

    @Test
    fun featureUnavailableOnThreadsShowsServerOffState() = runTest {
        val service = FakeCoachService()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(
            Loadable.Error(LoadErrorKind.API, ErrorCode.FEATURE_UNAVAILABLE, "AI is not configured")
        )
        val model = makeModel(service)

        model.start()

        assertEquals(CoachScreenState.ServerUnavailable, model.state.value.screen)
    }

    @Test
    fun offlineWithoutCacheShowsOfflineError() = runTest {
        val service = FakeCoachService()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Error(LoadErrorKind.OFFLINE))
        val model = makeModel(service)

        model.start()

        assertEquals(
            CoachScreenState.Error(CoachLoadError.Offline),
            model.state.value.screen
        )
    }

    @Test
    fun apiLoadErrorWithoutMessageUsesDefaultCopy() = runTest {
        val service = FakeCoachService()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR))
        val model = makeModel(service)

        model.start()

        assertEquals(
            CoachScreenState.Error(CoachLoadError.Message(CoachCopy.LOAD_ERROR_DEFAULT)),
            model.state.value.screen
        )
    }

    @Test
    fun proposalConsentRequiredShowsAiOffState() = runTest {
        val service = FakeCoachService()
        val thread = makeThread()
        val detail = makeThreadDetail(
            messages = listOf(TestMessage("m1", CoachMessageRole.ASSISTANT, "Saved reply"))
        )
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Content(makeThreadPage(listOf(thread)), isStale = false))
        service.selectedThreadStates = listOf(Loadable.Content(detail, isStale = false))
        service.proposalStates = listOf(
            Loadable.Error(LoadErrorKind.API, ErrorCode.CONSENT_REQUIRED, "Turn on AI processing first")
        )
        val model = makeModel(service)

        model.start()

        assertEquals(CoachScreenState.NoConsent, model.state.value.screen)
    }

    @Test
    fun proposalFeatureUnavailableShowsServerOffState() = runTest {
        val service = FakeCoachService()
        val thread = makeThread()
        val detail = makeThreadDetail(
            messages = listOf(TestMessage("m1", CoachMessageRole.ASSISTANT, "Saved reply"))
        )
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Content(makeThreadPage(listOf(thread)), isStale = false))
        service.selectedThreadStates = listOf(Loadable.Content(detail, isStale = false))
        service.proposalStates = listOf(
            Loadable.Error(LoadErrorKind.API, ErrorCode.FEATURE_UNAVAILABLE, "AI is not configured")
        )
        val model = makeModel(service)

        model.start()

        assertEquals(CoachScreenState.ServerUnavailable, model.state.value.screen)
    }

    @Test
    fun staleCachedConversationIsMarkedOffline() = runTest {
        val service = FakeCoachService()
        val thread = makeThread()
        val detail = makeThreadDetail(
            messages = listOf(TestMessage("m1", CoachMessageRole.ASSISTANT, "Saved reply"))
        )
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Content(makeThreadPage(listOf(thread)), isStale = true))
        service.selectedThreadStates = listOf(Loadable.Content(detail, isStale = true))
        service.proposalStates = listOf(Loadable.Error(LoadErrorKind.OFFLINE))
        val model = makeModel(service)

        model.start()

        val state = model.state.value
        assertEquals(CoachScreenState.Content, state.screen)
        assertTrue(state.isStale)
        assertEquals("Saved reply", state.messages.first().text)
    }

    @Test
    fun createThreadFeatureUnavailableShowsGateAndKeepsInput() = runTest {
        val service = FakeCoachService()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Empty)
        service.proposalStates = listOf(Loadable.Empty)
        service.createThreadResult = ApiResult.Error(ErrorCode.FEATURE_UNAVAILABLE, "AI is not configured")
        val model = makeModel(service)
        model.start()
        model.onInputChange("Hello")

        model.send()

        assertEquals(CoachScreenState.ServerUnavailable, model.state.value.screen)
        assertEquals("Hello", model.state.value.input)
        assertTrue(model.state.value.messages.isEmpty())
    }

    @Test
    fun createThreadOfflineKeepsInputAndShowsComposerError() = runTest {
        val service = FakeCoachService()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Empty)
        service.proposalStates = listOf(Loadable.Empty)
        service.createThreadResult = ApiResult.Offline
        val model = makeModel(service)
        model.start()
        model.onInputChange("Hello")

        model.send()

        assertEquals(CoachScreenState.Empty, model.state.value.screen)
        assertEquals("Hello", model.state.value.input)
        assertEquals(CoachCopy.OFFLINE_SEND_ERROR, model.state.value.composerError)
        assertEquals(0, service.streamCallCount)
        assertFalse(model.state.value.isSending)
    }

    @Test
    fun sendButtonIsEnabledOnlyWithTextWhileComposing() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)

        assertFalse(model.state.value.canSend)
        model.onInputChange("   ")
        assertFalse(model.state.value.canSend)
        model.onInputChange("  Hello  ")
        assertTrue(model.state.value.canSend)
    }
}
