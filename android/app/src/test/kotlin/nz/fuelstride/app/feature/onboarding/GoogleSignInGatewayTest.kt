package nz.fuelstride.app.feature.onboarding

import androidx.test.ext.junit.runners.AndroidJUnit4
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.TextContent
import io.ktor.http.headersOf
import java.io.File
import java.lang.reflect.Proxy
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.OutboxDao
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.local.ResponseCacheDao
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.AccountRepository
import nz.fuelstride.core.repository.ConnectionsRepository
import nz.fuelstride.core.session.SessionManager
import nz.fuelstride.core.session.SessionStore
import nz.fuelstride.core.session.TokenCipher
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

private const val SESSION_RESPONSE: String = """{"accessToken":"access-1","refreshToken":"refresh-1",
"user":{"id":"user-1","email":"alex.tane@example.test","createdAt":"2026-12-22T00:00:00Z"}}"""

private object PlainCipher : TokenCipher {
    override fun encrypt(plaintext: String): String = plaintext

    override fun decrypt(ciphertext: String): String = ciphertext
}

/** Sign-in never touches the local database, so reaching it fails the test. */
private inline fun <reified T : Any> unused(): T = checkNotNull(
    Proxy.newProxyInstance(T::class.java.classLoader, arrayOf(T::class.java)) { _, method, _ ->
        error("Unexpected database call: ${method.name}")
    } as? T
)

/** The app's gateway over the real API client, with the server's answers scripted. */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], application = android.app.Application::class)
class GoogleSignInGatewayTest {
    @get:Rule
    val temporaryFolder = TemporaryFolder()

    private val requests = mutableListOf<String>()

    private fun TestScope.gateway(status: HttpStatusCode, body: String): Pair<OnboardingGateway, SessionManager> {
        val engine = MockEngine { request ->
            requests += "${request.method.value} ${request.url.encodedPath} " +
                (request.body as? TextContent)?.text.orEmpty()
            respond(body, status, headersOf(HttpHeaders.ContentType, "application/json"))
        }
        val file = File(temporaryFolder.newFolder(), "session.preferences_pb")
        val session = SessionManager(
            SessionStore.createForFile(file, PlainCipher, backgroundScope),
            backgroundScope
        )
        val api = ApiClient(HttpClient(engine) { expectSuccess = false }, "https://server.example.test", session)
        val cache = ResponseCache(unused<ResponseCacheDao>())
        val outbox = Outbox(unused<OutboxDao>())
        return AppOnboardingGateway(
            api = api,
            account = AccountRepository(api, cache, outbox),
            connections = ConnectionsRepository(api, cache, outbox),
            session = session
        ) to session
    }

    @Test
    fun readsWhichWaysToSignInAreOn() = runTest {
        val (gateway, _) = gateway(HttpStatusCode.OK, """{"google":true,"emailCode":false}""")

        assertEquals(ApiResult.Success(SignInMethods(google = true, emailCode = false)), gateway.signInMethods())
        assertEquals("GET /v1/auth/methods ", requests.single())
    }

    @Test
    fun startingSendsTheChallengeAndReturnsWhereToGo() = runTest {
        val (gateway, _) = gateway(
            HttpStatusCode.OK,
            """{"authorizationUrl":"https://accounts.example.test/a","state":"state-1"}"""
        )

        val result = gateway.startGoogleSignIn("challenge-1")

        assertEquals(
            ApiResult.Success(GoogleAuthorization("https://accounts.example.test/a", "state-1")),
            result
        )
        assertEquals("""POST /v1/auth/google/start {"codeChallenge":"challenge-1"}""", requests.single())
    }

    @Test
    fun completingSendsTheCodeAndVerifierAndSavesTheSession() = runTest {
        val (gateway, session) = gateway(HttpStatusCode.OK, SESSION_RESPONSE)

        assertEquals(ApiResult.Success(Unit), gateway.completeGoogleSignIn("code-1", "verifier-1"))

        assertEquals(
            """POST /v1/auth/google/complete {"code":"code-1","codeVerifier":"verifier-1"}""",
            requests.single()
        )
        assertEquals("access-1", session.accessToken())
        assertEquals("refresh-1", session.refreshToken())
    }

    @Test
    fun aRefusedCodeSavesNoSession() = runTest {
        val (gateway, session) = gateway(
            HttpStatusCode.Unauthorized,
            """{"error":{"code":"unauthorized","message":"No"}}"""
        )

        assertTrue(gateway.completeGoogleSignIn("code-1", "verifier-1") is ApiResult.Error)
        assertNull(session.accessToken())
    }
}
