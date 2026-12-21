package nz.fuelstride.app.feature.coach

import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.ToolActivityStatus
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CoachStreamingTest {
    @Test
    fun streamsTextAndToolActivityIntoDraft() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        val channel = Channel<CoachStreamEvent>(Channel.UNLIMITED)
        service.enqueueStream(StreamScript.FromFlow { channel.receiveAsFlow() })
        model.onInputChange("How is my training?")
        val sendJob = launch { model.send() }
        advanceUntilIdle()

        var state = model.state.value
        assertEquals(3, state.messages.size)
        assertTrue(state.isSending)
        assertTrue(state.messages.last().isStreaming)

        channel.send(
            CoachStreamEvent.ToolActivity(
                tool = "get_training_summary",
                status = ToolActivityStatus.STARTED,
                summary = null
            )
        )
        advanceUntilIdle()
        state = model.state.value
        assertEquals(1, state.messages.last().toolActivities.size)
        assertEquals(ToolActivityStatus.STARTED, state.messages.last().toolActivities.first().status)
        assertEquals(
            "Looking at your recent training",
            state.messages.last().toolActivities.first().label
        )

        channel.send(CoachStreamEvent.TextDelta("Your load"))
        advanceUntilIdle()
        assertEquals("Your load", model.state.value.messages.last().text)

        channel.send(
            CoachStreamEvent.ToolActivity(
                tool = "get_training_summary",
                status = ToolActivityStatus.COMPLETED,
                summary = "Looking at your last 4 weeks"
            )
        )
        advanceUntilIdle()
        state = model.state.value
        assertEquals(1, state.messages.last().toolActivities.size)
        assertEquals(ToolActivityStatus.COMPLETED, state.messages.last().toolActivities.first().status)
        assertEquals("Looking at your last 4 weeks", state.messages.last().toolActivities.first().label)

        channel.send(CoachStreamEvent.TextDelta(" is steady."))
        channel.send(CoachStreamEvent.Done("m9"))
        advanceUntilIdle()
        sendJob.join()
        channel.close()

        state = model.state.value
        assertEquals(1, service.streamCallCount)
        assertEquals("Your load is steady.", state.messages.last().text)
        assertFalse(state.messages.last().isStreaming)
        assertFalse(state.isSending)
        assertEquals("How is my training?", state.messages.first { it.role == CoachMessageRole.USER }.text)
    }

    @Test
    fun reconnectsWhenStreamEndsWithoutDone() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(StreamScript.Events(listOf(CoachStreamEvent.TextDelta("Partial reply"))))
        service.enqueueStream(
            StreamScript.Events(
                listOf(CoachStreamEvent.TextDelta("Full reply"), CoachStreamEvent.Done("m9"))
            )
        )
        model.onInputChange("Hi")

        model.send()

        assertEquals(2, service.streamCallCount)
        assertEquals(2, service.sentMessages.size)
        assertTrue(service.sentMessages.all { it.content == "Hi" && it.threadId == "t1" })
        val state = model.state.value
        assertEquals(3, state.messages.size)
        assertEquals(1, state.messages.count { it.role == CoachMessageRole.USER })
        assertEquals("Full reply", state.messages.last().text)
        assertNull(state.messages.last().errorMessage)
        assertFalse(state.messages.last().isStreaming)
        assertFalse(state.isSending)
    }

    @Test
    fun reconnectsAfterOfflineErrorMidStream() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(
            StreamScript.Events(
                events = listOf(CoachStreamEvent.TextDelta("Half")),
                failure = IOException("no network")
            )
        )
        service.enqueueStream(
            StreamScript.Events(
                listOf(CoachStreamEvent.TextDelta("Recovered reply"), CoachStreamEvent.Done("m9"))
            )
        )
        model.onInputChange("Hi")

        model.send()

        assertEquals(2, service.streamCallCount)
        val state = model.state.value
        assertEquals("Recovered reply", state.messages.last().text)
        assertNull(state.messages.last().errorMessage)
        assertFalse(state.isSending)
        assertFalse(state.isReconnecting)
    }

    @Test
    fun reconnectsWhenApiClientReportsInterruptedStream() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(
            StreamScript.Events(
                listOf(
                    CoachStreamEvent.TextDelta("Half"),
                    CoachStreamEvent.ErrorEvent(
                        nz.fuelstride.core.model.ApiError(
                            ErrorCode.INTERNAL_ERROR,
                            "The coach reply was interrupted"
                        )
                    )
                )
            )
        )
        service.enqueueStream(
            StreamScript.Events(
                listOf(CoachStreamEvent.TextDelta("Recovered reply"), CoachStreamEvent.Done("m9"))
            )
        )
        model.onInputChange("Hi")

        model.send()

        assertEquals(2, service.streamCallCount)
        val state = model.state.value
        assertEquals("Recovered reply", state.messages.last().text)
        assertNull(state.messages.last().errorMessage)
        assertFalse(state.isSending)
        assertFalse(state.isReconnecting)
    }

    @Test
    fun recoversFromUpstreamApiErrorOnReconnect() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(StreamScript.ApiError(ErrorCode.UPSTREAM_ERROR, "Trouble upstream"))
        service.enqueueStream(
            StreamScript.Events(
                listOf(CoachStreamEvent.TextDelta("Second try"), CoachStreamEvent.Done("m9"))
            )
        )
        model.onInputChange("Hi")

        model.send()

        assertEquals(2, service.streamCallCount)
        val state = model.state.value
        assertEquals("Second try", state.messages.last().text)
        assertNull(state.messages.last().errorMessage)
        assertFalse(state.isSending)
    }

    @Test
    fun nonRetryableErrorEventStopsWithoutReconnect() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(
            StreamScript.Events(
                listOf(
                    CoachStreamEvent.TextDelta("Half"),
                    CoachStreamEvent.ErrorEvent(
                        nz.fuelstride.core.model.ApiError(
                            ErrorCode.RATE_LIMITED,
                            "Slow down for a minute."
                        )
                    )
                )
            )
        )
        model.onInputChange("Hi")

        model.send()

        assertEquals(1, service.streamCallCount)
        val last = model.state.value.messages.last()
        assertEquals("Half", last.text)
        assertEquals("Slow down for a minute.", last.errorMessage)
        assertTrue(last.canRetry)
        assertFalse(last.isStreaming)
        assertFalse(model.state.value.isSending)
    }

    @Test
    fun failsAfterReconnectAttemptsAreExhausted() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(StreamScript.Events(listOf(CoachStreamEvent.TextDelta("First partial"))))
        service.enqueueStream(
            StreamScript.Events(
                events = listOf(CoachStreamEvent.TextDelta("Second partial")),
                failure = IOException("no network")
            )
        )
        model.onInputChange("Hi")

        model.send()

        assertEquals(2, service.streamCallCount)
        val state = model.state.value
        assertEquals("Second partial", state.messages.last().text)
        assertEquals(CoachCopy.OFFLINE_REPLY_ERROR, state.messages.last().errorMessage)
        assertTrue(state.messages.last().canRetry)
        assertFalse(state.messages.last().isStreaming)
        assertFalse(state.isSending)
    }

    @Test
    fun errorEventKeepsPartialTextAndRetryResends() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(
            StreamScript.Events(
                listOf(
                    CoachStreamEvent.TextDelta("Aim for"),
                    CoachStreamEvent.ErrorEvent(
                        nz.fuelstride.core.model.ApiError(
                            ErrorCode.UPSTREAM_ERROR,
                            "The coach lost its train of thought."
                        )
                    )
                )
            )
        )
        service.enqueueStream(
            StreamScript.Events(
                listOf(CoachStreamEvent.TextDelta("Fresh answer"), CoachStreamEvent.Done("m9"))
            )
        )
        model.onInputChange("What should I eat?")

        model.send()

        val assistantId = model.state.value.messages.last().id
        assertEquals(1, service.streamCallCount)
        assertEquals("Aim for", model.state.value.messages.last().text)
        assertEquals("The coach lost its train of thought.", model.state.value.messages.last().errorMessage)
        assertTrue(model.state.value.messages.last().canRetry)
        assertFalse(model.state.value.messages.last().isStreaming)
        assertFalse(model.state.value.isSending)

        model.retry(assistantId)

        assertEquals(2, service.streamCallCount)
        assertEquals(listOf("What should I eat?", "What should I eat?"), service.sentMessages.map { it.content })
        assertEquals(1, model.state.value.messages.count { it.role == CoachMessageRole.USER })
        assertEquals("Fresh answer", model.state.value.messages.last().text)
        assertNull(model.state.value.messages.last().errorMessage)
        assertFalse(model.state.value.messages.last().canRetry)
        assertFalse(model.state.value.messages.last().isStreaming)
        assertFalse(model.state.value.isSending)
    }

    @Test
    fun featureUnavailableMidStreamShowsServerOffState() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(
            StreamScript.Events(
                listOf(
                    CoachStreamEvent.TextDelta("Partial"),
                    CoachStreamEvent.ErrorEvent(
                        nz.fuelstride.core.model.ApiError(
                            ErrorCode.FEATURE_UNAVAILABLE,
                            "AI is not configured"
                        )
                    )
                )
            )
        )
        model.onInputChange("Hi")

        model.send()

        assertEquals(1, service.streamCallCount)
        assertEquals(CoachScreenState.ServerUnavailable, model.state.value.screen)
        assertFalse(model.state.value.isSending)
        assertFalse(model.state.value.messages.any { it.isStreaming })
    }

    @Test
    fun consentRequiredMidStreamShowsAiOffState() = runTest {
        val service = FakeCoachService()
        val model = makeLoadedConversationModel(service)
        service.enqueueStream(
            StreamScript.Events(
                listOf(
                    CoachStreamEvent.TextDelta("Partial"),
                    CoachStreamEvent.ErrorEvent(
                        nz.fuelstride.core.model.ApiError(
                            ErrorCode.CONSENT_REQUIRED,
                            "Turn on AI processing"
                        )
                    )
                )
            )
        )
        model.onInputChange("Hi")

        model.send()

        assertEquals(1, service.streamCallCount)
        assertEquals(CoachScreenState.NoConsent, model.state.value.screen)
        assertFalse(model.state.value.isSending)
        assertFalse(model.state.value.messages.any { it.isStreaming })
    }

    @Test
    fun concurrentFirstSendCreatesOneThreadAndOneMessage() = runTest {
        val service = FakeCoachService()
        val thread = makeThread()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Empty)
        service.proposalStates = listOf(Loadable.Empty)
        service.createThreadResult = nz.fuelstride.core.network.ApiResult.Success(thread)
        val gate = CompletableDeferred<Unit>()
        service.createThreadGate = gate
        service.enqueueStream(
            StreamScript.Events(
                listOf(CoachStreamEvent.TextDelta("One reply"), CoachStreamEvent.Done("m1"))
            )
        )
        val model = makeModel(service)
        model.start()
        model.onInputChange("Hello")
        val first = launch { model.send() }
        runCurrent()
        val second = launch { model.send() }
        runCurrent()
        gate.complete(Unit)
        advanceUntilIdle()
        first.join()
        second.join()

        assertEquals(1, service.createThreadCallCount)
        assertEquals(1, service.streamCallCount)
        assertEquals(1, model.state.value.messages.count { it.role == CoachMessageRole.USER })
        assertEquals("One reply", model.state.value.messages.last().text)
        assertFalse(model.state.value.isSending)
    }

    @Test
    fun firstMessageCreatesThreadWhenHistoryIsEmpty() = runTest {
        val service = FakeCoachService()
        val thread = makeThread()
        service.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        service.threadStates = listOf(Loadable.Empty)
        service.proposalStates = listOf(Loadable.Empty)
        service.createThreadResult = nz.fuelstride.core.network.ApiResult.Success(thread)
        service.enqueueStream(
            StreamScript.Events(
                listOf(CoachStreamEvent.TextDelta("Hello back"), CoachStreamEvent.Done("m1"))
            )
        )
        val model = makeModel(service)
        model.start()
        assertEquals(CoachScreenState.Empty, model.state.value.screen)
        model.onInputChange("Hello")

        model.send()

        assertEquals(1, service.createThreadCallCount)
        assertEquals("t1", model.state.value.threadId)
        assertEquals(CoachScreenState.Content, model.state.value.screen)
        assertEquals(2, model.state.value.messages.size)
        assertEquals(CoachMessageRole.USER, model.state.value.messages[0].role)
        assertEquals("Hello", model.state.value.messages[0].text)
        assertEquals("Hello back", model.state.value.messages[1].text)
        assertEquals("t1", service.sentMessages.first().threadId)
        assertFalse(model.state.value.isSending)
    }
}
