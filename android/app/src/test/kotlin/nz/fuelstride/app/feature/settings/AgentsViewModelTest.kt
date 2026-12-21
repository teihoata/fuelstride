@file:Suppress("MagicNumber", "LargeClass")

package nz.fuelstride.app.feature.settings

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.AccessTokenCreateResponse
import nz.fuelstride.core.model.AccessTokenListResponse
import nz.fuelstride.core.model.AccessTokenScope
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AgentsViewModelTest {
    @get:Rule
    val mainRule = SettingsMainDispatcherRule()

    private fun agentsData(state: AgentsUiState): AgentsData = when (state) {
        is AgentsUiState.Empty -> state.data
        is AgentsUiState.Content -> state.data
        else -> error("Expected token data but was $state")
    }

    @Test
    fun agentsShowLoadingEmptyAndContentStates() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val gate = CompletableDeferred<ApiResult<AccessTokenListResponse>>()
        gateway.accessTokensHandler = { gate.await() }
        val viewModel = AgentsViewModel(gateway)
        assertEquals(AgentsUiState.Loading, viewModel.state.value)
        gate.complete(ApiResult.Success(AccessTokenListResponse(emptyList(), null)))
        advanceUntilIdle()
        val empty = viewModel.state.value as AgentsUiState.Empty
        assertEquals(gateway.mcpEndpoint, empty.data.mcpEndpoint)
        assertTrue(empty.data.tokens.isEmpty())

        gateway.accessTokensHandler = { ApiResult.Success(AccessTokenListResponse(listOf(sampleToken()), null)) }
        viewModel.retry()
        advanceUntilIdle()
        val content = viewModel.state.value as AgentsUiState.Content
        val token = content.data.tokens.single()
        assertEquals("Training agent", token.name)
        assertEquals(listOf("Training", "Recovery"), token.scopeLabels)
        assertEquals("Created 10/12/2026", token.createdLabel)
        assertEquals("Last used 21/12/2026", token.lastUsedLabel)
        assertEquals(gateway.mcpEndpoint, content.data.mcpEndpoint)
    }

    @Test
    fun agentsShowOfflineAndErrorStatesAndRetry() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.accessTokensHandler = { ApiResult.Offline }
        val viewModel = AgentsViewModel(gateway)
        advanceUntilIdle()
        assertEquals(AgentsUiState.Offline, viewModel.state.value)

        gateway.accessTokensHandler = { ApiResult.Error(ErrorCode.FORBIDDEN, "no") }
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(AgentsUiState.Error("You don't have access to that."), viewModel.state.value)

        gateway.accessTokensHandler = { ApiResult.Error(ErrorCode.INTERNAL_ERROR, "boom") }
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(AgentsUiState.Error("Couldn't load your tokens. Try again."), viewModel.state.value)

        gateway.accessTokensHandler = { ApiResult.Success(AccessTokenListResponse(listOf(sampleToken()), null)) }
        viewModel.retry()
        advanceUntilIdle()
        assertTrue(viewModel.state.value is AgentsUiState.Content)
    }

    @Test
    fun createTokenValidatesAndShowsSecretOnce() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val viewModel = AgentsViewModel(gateway)
        advanceUntilIdle()
        viewModel.openCreate()
        assertTrue(agentsData(viewModel.state.value).formOpen)

        viewModel.submitCreate()
        var data = agentsData(viewModel.state.value)
        assertEquals("Enter a name for this token.", data.form.nameError)
        assertEquals("Choose at least one scope.", data.form.scopeError)
        assertTrue(gateway.createTokenCalls.isEmpty())

        viewModel.updateFormName("  Training agent  ")
        viewModel.toggleScope(AccessTokenScope.READ_GROCERY, true)
        viewModel.toggleScope(AccessTokenScope.READ_TRAINING, true)
        assertNull(agentsData(viewModel.state.value).form.nameError)
        assertNull(agentsData(viewModel.state.value).form.scopeError)

        val gate = CompletableDeferred<ApiResult<AccessTokenCreateResponse>>()
        gateway.createAccessTokenHandler = { name, scopes ->
            gate.await().let { result ->
                when (result) {
                    is ApiResult.Success -> ApiResult.Success(
                        result.data.copy(
                            token = result.data.token.copy(name = name, scopes = scopes)
                        )
                    )

                    is ApiResult.Error -> result

                    is ApiResult.Offline -> result
                }
            }
        }
        viewModel.submitCreate()
        data = agentsData(viewModel.state.value)
        assertTrue(data.creating)
        assertTrue(data.formOpen)
        gate.complete(
            ApiResult.Success(
                AccessTokenCreateResponse(sampleToken(lastUsedAt = null), "fsk_secret_once")
            )
        )
        advanceUntilIdle()
        data = agentsData(viewModel.state.value)
        assertFalse(data.creating)
        assertFalse(data.formOpen)
        assertEquals(TokenFormUi(), data.form)
        assertEquals(CreatedTokenUi("Training agent", "fsk_secret_once"), data.created)
        assertEquals("Training agent", data.tokens.single().name)
        assertEquals(
            listOf(AccessTokenScope.READ_TRAINING, AccessTokenScope.READ_GROCERY),
            gateway.createTokenCalls.single().second
        )
        assertTrue(viewModel.state.value is AgentsUiState.Content)

        viewModel.dismissSecret()
        assertNull(agentsData(viewModel.state.value).created)
        assertEquals(1, agentsData(viewModel.state.value).tokens.size)
    }

    @Test
    fun createTokenFailureKeepsFormOpenAndShowsNotice() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.createAccessTokenHandler = { _, _ ->
            ApiResult.Error(ErrorCode.VALIDATION_ERROR, "bad")
        }
        val viewModel = AgentsViewModel(gateway)
        advanceUntilIdle()
        viewModel.openCreate()
        viewModel.updateFormName("Agent")
        viewModel.toggleScope(AccessTokenScope.READ_RECOVERY, true)
        viewModel.submitCreate()
        advanceUntilIdle()
        val failed = agentsData(viewModel.state.value)
        assertTrue(failed.formOpen)
        assertFalse(failed.creating)
        assertNull(failed.created)
        assertEquals("Check the details and try again.", failed.notice)
        assertTrue(failed.noticeIsError)

        gateway.createAccessTokenHandler = { _, _ -> ApiResult.Offline }
        viewModel.submitCreate()
        advanceUntilIdle()
        assertTrue(agentsData(viewModel.state.value).notice.orEmpty().contains("offline", ignoreCase = true))

        viewModel.dismissCreate()
        assertFalse(agentsData(viewModel.state.value).formOpen)
    }

    @Test
    fun revokeTokenConfirmsAndHandlesSuccessFailureAndOffline() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.accessTokensHandler = { ApiResult.Success(AccessTokenListResponse(listOf(sampleToken()), null)) }
        val gate = CompletableDeferred<ApiResult<Unit>>()
        gateway.revokeAccessTokenHandler = { gate.await() }
        val viewModel = AgentsViewModel(gateway)
        advanceUntilIdle()
        val token = agentsData(viewModel.state.value).tokens.single()

        viewModel.requestRevoke(token)
        assertEquals(token, agentsData(viewModel.state.value).pendingRevoke)
        viewModel.dismissRevoke()
        assertNull(agentsData(viewModel.state.value).pendingRevoke)

        viewModel.requestRevoke(token)
        viewModel.confirmRevoke()
        assertNull(agentsData(viewModel.state.value).pendingRevoke)
        assertEquals(token.id, agentsData(viewModel.state.value).revokingId)
        gate.complete(ApiResult.Success(Unit))
        advanceUntilIdle()
        assertEquals(listOf(token.id), gateway.revokeCalls)
        val empty = viewModel.state.value as AgentsUiState.Empty
        assertTrue(empty.data.tokens.isEmpty())
        assertEquals("Token revoked.", empty.data.notice)
        assertFalse(empty.data.noticeIsError)

        gateway.accessTokensHandler = { ApiResult.Success(AccessTokenListResponse(listOf(sampleToken()), null)) }
        viewModel.retry()
        advanceUntilIdle()
        val secondToken = agentsData(viewModel.state.value).tokens.single()
        gateway.revokeAccessTokenHandler = { ApiResult.Error(ErrorCode.NOT_FOUND, "gone") }
        viewModel.requestRevoke(secondToken)
        viewModel.confirmRevoke()
        advanceUntilIdle()
        val failed = agentsData(viewModel.state.value)
        assertEquals(1, failed.tokens.size)
        assertEquals("That's no longer available.", failed.notice)
        assertTrue(failed.noticeIsError)

        gateway.revokeAccessTokenHandler = { ApiResult.Offline }
        viewModel.requestRevoke(secondToken)
        viewModel.confirmRevoke()
        advanceUntilIdle()
        assertTrue(agentsData(viewModel.state.value).notice.orEmpty().contains("offline", ignoreCase = true))
        assertNotNull(agentsData(viewModel.state.value).tokens.singleOrNull())
    }
}
