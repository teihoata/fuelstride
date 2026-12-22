@file:Suppress("TooManyFunctions")

package nz.fuelstride.app.feature.onboarding

import kotlinx.coroutines.CompletableDeferred
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class GoogleSignInViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val gateway = FakeOnboardingGateway()
    private val session = GoogleSignInSession()
    private val testRepo = testRepository()
    private var moved = 0

    private fun viewModel() = SignInViewModel(gateway, testRepo.first, session) { moved += 1 }

    private fun started(): SignInViewModel = viewModel().also { it.continueWithGoogle() }

    private fun answer(code: String? = "one-time", error: String? = null, state: String? = "state-1") {
        session.deliver(GoogleCallback(code, error, state))
    }

    @Test
    fun methodsLoadThenShowWhatTheServerHasOn() {
        val gate = CompletableDeferred<ApiResult<SignInMethods>>()
        gateway.signInMethodsHandler = { gate.await() }
        val viewModel = viewModel()

        assertEquals(SignInMethodsState.Loading, viewModel.state.value.methods)
        gate.complete(ApiResult.Success(SignInMethods(google = true, emailCode = false)))

        assertEquals(
            SignInMethodsState.Ready(SignInMethods(google = true, emailCode = false)),
            viewModel.state.value.methods
        )
    }

    @Test
    fun methodsFailureCanBeRetried() {
        gateway.signInMethodsHandler = { ApiResult.Offline }
        val viewModel = viewModel()
        assertEquals(SignInMethodsState.Failed(offline = true), viewModel.state.value.methods)

        gateway.signInMethodsHandler = { TestError }
        viewModel.loadMethods()
        assertEquals(SignInMethodsState.Failed(offline = false), viewModel.state.value.methods)

        gateway.signInMethodsHandler = { ApiResult.Success(SignInMethods(google = false, emailCode = false)) }
        viewModel.loadMethods()
        assertTrue(viewModel.state.value.methods is SignInMethodsState.Ready)
    }

    @Test
    fun startingSendsTheChallengeForTheVerifierAndAsksForTheBrowser() {
        val viewModel = started()

        val attempt = checkNotNull(session.pending)
        assertEquals(codeChallenge(attempt.codeVerifier), gateway.startGoogleCalls.single())
        assertEquals("https://accounts.example.test/authorize", viewModel.state.value.authorizationUrl)
        viewModel.onAuthorizationOpened()
        assertNull(viewModel.state.value.authorizationUrl)
        // Backing out of the browser leaves nothing stuck and nothing to read.
        assertFalse(viewModel.state.value.isStartingGoogle)
        assertNull(viewModel.state.value.errorMessage)
    }

    @Test
    fun eachAttemptHasItsOwnVerifier() {
        val viewModel = started()
        val first = checkNotNull(session.pending).codeVerifier
        viewModel.continueWithGoogle()

        assertEquals(43, first.length)
        assertNotEquals(first, checkNotNull(session.pending).codeVerifier)
    }

    @Test
    fun theChallengeMatchesThePublishedExample() {
        // RFC 7636, appendix B.
        assertEquals(
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
            codeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
        )
    }

    @Test
    fun aMatchingCodeSignsInAndMovesOn() {
        val viewModel = started()
        val verifier = checkNotNull(session.pending).codeVerifier

        answer()

        assertEquals(listOf("one-time" to verifier), gateway.completeGoogleCalls)
        assertTrue(testRepo.second.stored.signedIn)
        assertEquals(1, moved)
        assertFalse(viewModel.state.value.isCompletingGoogle)
    }

    @Test
    fun anAttemptOutlastsANewViewModel() {
        // The activity was thrown away while the browser was open, and its view model with it.
        session.pending = PendingGoogleSignIn("state-1", "verifier")
        answer()

        viewModel()

        assertEquals(1, gateway.completeGoogleCalls.size)
    }

    @Test
    fun aCallbackWithNoAttemptIsIgnored() {
        val viewModel = viewModel()

        answer()

        assertTrue(gateway.completeGoogleCalls.isEmpty())
        assertNull(viewModel.state.value.errorMessage)
        assertNull(session.callback.value)
    }

    @Test
    fun anotherOrMissingStateIsIgnoredAndTheAttemptStillWorks() {
        val viewModel = started()

        answer(state = "someone-else")
        answer(code = null, error = "failed", state = null)

        assertTrue(gateway.completeGoogleCalls.isEmpty())
        assertNull(viewModel.state.value.errorMessage)
        answer()
        assertEquals(1, moved)
    }

    @Test
    fun eachRedirectErrorHasItsOwnMessageAndCancelledHasNone() {
        val viewModel = viewModel()
        val messages = listOf("not_allowed", "expired", "failed").map { error ->
            viewModel.continueWithGoogle()
            assertNull(viewModel.state.value.googleError)
            answer(code = null, error = error)
            assertNull(viewModel.state.value.errorMessage)
            checkNotNull(viewModel.state.value.googleError)
        }
        assertEquals(3, messages.toSet().size)

        viewModel.continueWithGoogle()
        answer(code = null, error = "cancelled")

        assertNull(viewModel.state.value.googleError)
        assertNull(viewModel.state.value.errorMessage)
        assertTrue(gateway.completeGoogleCalls.isEmpty())
        assertEquals(0, moved)
    }

    @Test
    fun aRefusedCodeShowsAGoogleMessage() {
        gateway.completeGoogleHandler = { _, _ -> ApiResult.Error(ErrorCode.UNAUTHORIZED, "no") }
        val viewModel = started()

        answer()

        assertEquals("Google sign-in didn't work. Try again.", viewModel.state.value.googleError)
        assertFalse(testRepo.second.stored.signedIn)
    }

    @Test
    fun offlineAtStartOrFinishSaysSo() {
        gateway.startGoogleHandler = { ApiResult.Offline }
        val viewModel = started()
        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("offline"))
        assertNull(session.pending)

        gateway.startGoogleHandler = { ApiResult.Success(GoogleAuthorization("https://example.test", "state-1")) }
        gateway.completeGoogleHandler = { _, _ -> ApiResult.Offline }
        viewModel.continueWithGoogle()
        answer()
        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("offline"))
        assertFalse(viewModel.state.value.isCompletingGoogle)
    }

    @Test
    fun googleSwitchedOffSinceLoadingReloadsTheMethods() {
        var loads = 0
        gateway.signInMethodsHandler = {
            loads += 1
            ApiResult.Success(SignInMethods(google = loads == 1, emailCode = true))
        }
        gateway.startGoogleHandler = { ApiResult.Error(ErrorCode.FEATURE_UNAVAILABLE, "off") }

        val viewModel = started()

        assertEquals(2, loads)
        assertEquals("Google sign-in isn't switched on for this server.", viewModel.state.value.googleError)
    }

    @Test
    fun noBrowserSaysSoAndDropsTheAttempt() {
        val viewModel = started()

        viewModel.onAuthorizationOpenFailed()

        assertNull(session.pending)
        assertTrue(viewModel.state.value.googleError.orEmpty().contains("browser"))
    }
}
