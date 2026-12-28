package nz.fuelstride.core.session

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.AuthTokens

/** Whether the app has a stored session. */
public sealed interface SignInState {
    public data object SignedOut : SignInState

    public data object SignedIn : SignInState
}

/**
 * Owns the signed-in state and the encrypted token store.
 *
 * [state] is a [StateFlow] backed by the encrypted DataStore contents, so a screen can observe
 * sign-in changes and a cold start restores the stored session.
 */
public class SessionManager(private val store: SessionStore, scope: CoroutineScope) : AuthSession {
    private val mutableState = MutableStateFlow<SignInState>(SignInState.SignedOut)

    public val state: StateFlow<SignInState> = mutableState.asStateFlow()

    /**
     * True when the session is gone without the person signing out, for example because the
     * server refused to refresh it. Stored, so it survives the app being closed.
     */
    public val ended: Flow<Boolean> = store.endedWithoutSignOut

    init {
        scope.launch {
            store.tokens.collect { tokens ->
                mutableState.value = if (tokens == null) SignInState.SignedOut else SignInState.SignedIn
            }
        }
    }

    override suspend fun accessToken(): String? = store.tokens.first()?.accessToken

    override suspend fun refreshToken(): String? = store.tokens.first()?.refreshToken

    override suspend fun updateTokens(tokens: AuthTokens) {
        store.save(tokens)
        mutableState.value = SignInState.SignedIn
    }

    override suspend fun clearTokens() {
        store.clear()
        mutableState.value = SignInState.SignedOut
    }

    public suspend fun signIn(tokens: AuthTokens) {
        updateTokens(tokens)
    }

    public suspend fun signOut() {
        store.clear(bySignOut = true)
        mutableState.value = SignInState.SignedOut
    }
}
