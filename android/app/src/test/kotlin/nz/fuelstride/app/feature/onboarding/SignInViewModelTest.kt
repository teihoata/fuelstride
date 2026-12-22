@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import kotlinx.coroutines.CompletableDeferred
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class SignInViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val gateway = FakeOnboardingGateway()
    private val session = GoogleSignInSession()
    private val testRepo = testRepository()
    private val repository: OnboardingProgressRepository = testRepo.first
    private val store: FakeProgressStore = testRepo.second

    private fun viewModel(
        onNext: () -> Unit = {
        }
    ): SignInViewModel = SignInViewModel(gateway, repository, session, onNext)

    @Test
    fun invalidEmailShowsAnErrorAndDoesNotCallTheApi() {
        val viewModel = viewModel()

        viewModel.onEmailChange("not-an-email")
        viewModel.requestCode()

        assertEquals("Enter a valid email address.", viewModel.state.value.emailError)
        assertEquals(SignInPhase.EMAIL, viewModel.state.value.phase)
        assertTrue(gateway.requestOtpCalls.isEmpty())
    }

    @Test
    fun requestingACodeShowsLoadingThenTheCodePhase() {
        val gate = CompletableDeferred<ApiResult<Unit>>()
        gateway.requestOtpHandler = { gate.await() }
        val viewModel = viewModel()

        viewModel.onEmailChange(" alex.tane@example.test ")
        viewModel.requestCode()

        assertTrue(viewModel.state.value.isLoading)
        assertEquals("alex.tane@example.test", gateway.requestOtpCalls.single())
        assertEquals("alex.tane@example.test", store.stored.email)

        gate.complete(ApiResult.Success(Unit))

        assertFalse(viewModel.state.value.isLoading)
        assertEquals(SignInPhase.CODE, viewModel.state.value.phase)
        assertEquals("We sent a 6-digit code to alex.tane@example.test.", viewModel.state.value.notice)
        assertNull(viewModel.state.value.errorMessage)
    }

    @Test
    fun offlineRequestShowsOfflineMessageAndStaysOnEmail() {
        gateway.requestOtpHandler = { ApiResult.Offline }
        val viewModel = viewModel()

        viewModel.onEmailChange("alex.tane@example.test")
        viewModel.requestCode()

        assertEquals(SignInPhase.EMAIL, viewModel.state.value.phase)
        assertFalse(viewModel.state.value.isLoading)
        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("offline", ignoreCase = true))
    }

    @Test
    fun rateLimitedRequestShowsAPlainMessage() {
        gateway.requestOtpHandler = { TestError }
        val viewModel = viewModel()

        viewModel.onEmailChange("alex.tane@example.test")
        viewModel.requestCode()

        assertEquals("Something went wrong. Try again.", viewModel.state.value.errorMessage)
    }

    @Test
    fun codeInputKeepsOnlySixDigits() {
        val viewModel = viewModel()

        viewModel.onCodeChange("12ab3456789")

        assertEquals("123456", viewModel.state.value.code)
    }

    @Test
    fun verifyRejectsAShortCode() {
        val viewModel = signedInToCodePhase()

        viewModel.onCodeChange("123")
        viewModel.verifyCode()

        assertEquals("Enter the 6-digit code.", viewModel.state.value.codeError)
        assertTrue(gateway.verifyOtpCalls.isEmpty())
    }

    @Test
    fun verifyingTheCodeSignsInAndMovesOn() {
        var next = 0
        val viewModel = signedInToCodePhase(onNext = { next += 1 })

        viewModel.onCodeChange("482913")
        viewModel.verifyCode()

        assertEquals(listOf("alex.tane@example.test" to "482913"), gateway.verifyOtpCalls)
        assertTrue(store.stored.signedIn)
        assertEquals("alex.tane@example.test", store.stored.email)
        assertEquals(1, next)
        assertFalse(viewModel.state.value.isLoading)
    }

    @Test
    fun verifyShowsLoadingWhileCheckingTheCode() {
        val gate = CompletableDeferred<ApiResult<Unit>>()
        val viewModel = signedInToCodePhase()
        gateway.verifyOtpHandler = { _, _ -> gate.await() }

        viewModel.onCodeChange("482913")
        viewModel.verifyCode()

        assertTrue(viewModel.state.value.isLoading)

        gate.complete(ApiResult.Success(Unit))

        assertFalse(viewModel.state.value.isLoading)
    }

    @Test
    fun wrongCodeShowsTheUnauthorizedMessage() {
        val viewModel = signedInToCodePhase()
        gateway.verifyOtpHandler = { _, _ -> ApiResult.Error(nz.fuelstride.core.model.ErrorCode.UNAUTHORIZED, "bad") }

        viewModel.onCodeChange("000000")
        viewModel.verifyCode()

        assertEquals("That code didn't work. Check it and try again.", viewModel.state.value.errorMessage)
        assertFalse(store.stored.signedIn)
    }

    @Test
    fun offlineVerifyShowsOfflineMessage() {
        val viewModel = signedInToCodePhase()
        gateway.verifyOtpHandler = { _, _ -> ApiResult.Offline }

        viewModel.onCodeChange("482913")
        viewModel.verifyCode()

        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("offline", ignoreCase = true))
        assertFalse(store.stored.signedIn)
    }

    @Test
    fun resendSendsANewCode() {
        val viewModel = signedInToCodePhase()

        viewModel.resendCode()

        assertEquals(2, gateway.requestOtpCalls.size)
        assertEquals(SignInPhase.CODE, viewModel.state.value.phase)
        assertEquals("We sent a new code to alex.tane@example.test.", viewModel.state.value.notice)
    }

    @Test
    fun failedResendStaysOnTheCodeStep() {
        val viewModel = signedInToCodePhase()
        gateway.requestOtpHandler = { ApiResult.Offline }

        viewModel.resendCode()

        assertEquals(SignInPhase.CODE, viewModel.state.value.phase)
        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("offline", ignoreCase = true))
        assertFalse(viewModel.state.value.isLoading)
    }

    @Test
    fun backToEmailClearsTheCode() {
        val viewModel = signedInToCodePhase()
        viewModel.onCodeChange("482913")

        viewModel.backToEmail()

        assertEquals(SignInPhase.EMAIL, viewModel.state.value.phase)
        assertEquals("", viewModel.state.value.code)
        assertEquals("alex.tane@example.test", viewModel.state.value.email)
        assertNotNull(viewModel.state.value.email)
    }

    private fun signedInToCodePhase(onNext: () -> Unit = {}): SignInViewModel {
        val viewModel = viewModel(onNext)
        viewModel.onEmailChange("alex.tane@example.test")
        viewModel.requestCode()
        return viewModel
    }
}
