package nz.fuelstride.app.feature.onboarding

import java.net.URI
import java.net.URLDecoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Which ways to sign in the server has switched on. */
data class SignInMethods(val google: Boolean, val emailCode: Boolean)

/** Where to send the browser for one Google sign-in attempt, and the value its answer must carry. */
data class GoogleAuthorization(val authorizationUrl: String, val state: String)

/** One attempt waiting for the browser. It is only ever held in memory. */
data class PendingGoogleSignIn(val state: String, val codeVerifier: String) {
    override fun toString(): String = "PendingGoogleSignIn(redacted)"
}

/** What the server's redirect back to the app said. */
data class GoogleCallback(val code: String?, val error: String?, val state: String?) {
    override fun toString(): String = "GoogleCallback(redacted)"
}

/** Reads `fuelstride://auth/callback`; null for any other link. */
fun parseGoogleCallback(uri: String): GoogleCallback? {
    val parsed = runCatching { URI(uri) }.getOrNull()
        ?.takeIf { it.scheme == "fuelstride" && it.host == "auth" && it.path == "/callback" }
        ?: return null
    val query = parsed.rawQuery.orEmpty().split('&').mapNotNull { part ->
        val name = part.substringBefore('=')
        val value = runCatching { URLDecoder.decode(part.substringAfter('=', ""), "UTF-8") }.getOrNull()
        value?.takeIf { it.isNotEmpty() }?.let { name to it }
    }.toMap()
    return GoogleCallback(code = query["code"], error = query["error"], state = query["state"])
}

/** A new random verifier: 32 bytes, base64url without padding. */
fun newCodeVerifier(): String = base64Url(ByteArray(VERIFIER_BYTES).also { SecureRandom().nextBytes(it) })

/** The challenge the server is given: base64url(SHA-256(verifier)). */
fun codeChallenge(verifier: String): String =
    base64Url(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII)))

private fun base64Url(bytes: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)

private const val VERIFIER_BYTES: Int = 32

/**
 * Joins the browser's answer to the attempt that asked for it. It lives as long as the process, so
 * an attempt outlasts a recreated activity; if Android kills the app the attempt is gone, the late
 * answer is ignored and the person taps the button again.
 */
class GoogleSignInSession {
    var pending: PendingGoogleSignIn? = null

    private val mutableCallback = MutableStateFlow<GoogleCallback?>(null)

    val callback: StateFlow<GoogleCallback?> = mutableCallback.asStateFlow()

    fun deliver(callback: GoogleCallback) {
        mutableCallback.value = callback
    }

    /**
     * Takes the waiting answer. Returns it with its attempt only when the state matches; anything
     * else is dropped and leaves the attempt waiting.
     */
    fun claim(): Pair<GoogleCallback, PendingGoogleSignIn>? {
        val answer = mutableCallback.value
        mutableCallback.value = null
        val attempt = pending?.takeIf { it.state == answer?.state }
        if (answer == null || attempt == null) return null
        pending = null
        return answer to attempt
    }
}
