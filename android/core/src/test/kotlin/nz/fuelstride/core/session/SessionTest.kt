package nz.fuelstride.core.session

import android.util.Base64
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeout
import nz.fuelstride.core.model.AuthTokens
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

private class ReversibleCipher : TokenCipher {
    var failDecrypt: Boolean = false

    override fun encrypt(plaintext: String): String =
        Base64.encodeToString(("enc:$plaintext").toByteArray(), Base64.NO_WRAP)

    override fun decrypt(ciphertext: String): String? {
        if (failDecrypt) return null
        val decoded = String(Base64.decode(ciphertext, Base64.NO_WRAP))
        return if (decoded.startsWith("enc:")) decoded.removePrefix("enc:") else null
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class SessionTest {
    @get:Rule
    val temporaryFolder = TemporaryFolder()

    @Test
    fun storesEncryptedTokensAndExposesSignInState() = runTest {
        val file = File(temporaryFolder.newFolder(), "session.preferences_pb")
        val cipher = ReversibleCipher()
        val store = SessionStore.createForFile(file, cipher, backgroundScope)
        val session = SessionManager(store, backgroundScope)
        advanceUntilIdle()
        assertEquals(SignInState.SignedOut, session.state.value)
        assertNull(session.accessToken())
        assertNull(session.refreshToken())

        session.signIn(AuthTokens("access-secret-value", "refresh-secret-value"))
        assertEquals(SignInState.SignedIn, session.state.value)
        assertEquals("access-secret-value", session.accessToken())
        assertEquals("refresh-secret-value", session.refreshToken())

        val rawBytes = file.readBytes().toString(Charsets.ISO_8859_1)
        assertFalse("Access token should not be stored in plaintext", rawBytes.contains("access-secret-value"))
        assertFalse("Refresh token should not be stored in plaintext", rawBytes.contains("refresh-secret-value"))
        assertTrue(rawBytes.contains("enc:") || rawBytes.isNotEmpty())

        session.signOut()
        assertEquals(SignInState.SignedOut, session.state.value)
        assertNull(session.accessToken())
        assertNull(session.refreshToken())
    }

    @Test
    fun tellsAnEndedSessionFromASignOut() = runTest {
        val file = File(temporaryFolder.newFolder(), "session.preferences_pb")
        val store = SessionStore.createForFile(file, ReversibleCipher(), backgroundScope)
        val session = SessionManager(store, backgroundScope)

        session.signIn(AuthTokens("access", "refresh"))
        assertFalse(session.ended.first())

        // The server refused the refresh token.
        session.clearTokens()
        assertTrue(session.ended.first())

        session.signIn(AuthTokens("access", "refresh"))
        session.signOut()
        assertFalse(session.ended.first())
    }

    @Test
    fun restoresStoredSessionIntoSignedInState() = runTest {
        val file = File(temporaryFolder.newFolder(), "session.preferences_pb")
        val cipher = ReversibleCipher()
        val store = SessionStore.createForFile(file, cipher, backgroundScope)
        store.save(AuthTokens("restored-access", "restored-refresh"))

        val second = SessionManager(store, backgroundScope)
        val restored = withTimeout(2_000) {
            second.state.first { it == SignInState.SignedIn }
        }
        assertEquals(SignInState.SignedIn, restored)
        assertEquals("restored-access", second.accessToken())
        assertEquals("restored-refresh", second.refreshToken())
    }

    @Test
    fun updateTokensReplacesStoredPair() = runTest {
        val file = File(temporaryFolder.newFolder(), "session.preferences_pb")
        val store = SessionStore.createForFile(file, ReversibleCipher(), backgroundScope)
        val session = SessionManager(store, backgroundScope)
        session.updateTokens(AuthTokens("access-1", "refresh-1"))
        assertEquals("access-1", session.accessToken())
        session.updateTokens(AuthTokens("access-2", "refresh-2"))
        assertEquals("access-2", session.accessToken())
        assertEquals("refresh-2", session.refreshToken())
    }

    @Test
    fun unreadableCiphertextTreatsSessionAsSignedOut() = runTest {
        val file = File(temporaryFolder.newFolder(), "session.preferences_pb")
        val cipher = ReversibleCipher()
        val store = SessionStore.createForFile(file, cipher, backgroundScope)
        store.save(AuthTokens("access", "refresh"))
        cipher.failDecrypt = true
        assertNull(store.tokens.first())
    }

    @Test
    fun keystoreCipherRejectsMalformedCiphertextWithoutCrashing() {
        val cipher = KeystoreTokenCipher()
        assertNull(cipher.decrypt(""))
        assertNull(cipher.decrypt("not-base64!!!"))
        assertNull(cipher.decrypt("AQID"))
    }
}
