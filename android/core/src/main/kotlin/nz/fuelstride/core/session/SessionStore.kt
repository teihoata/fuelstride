package nz.fuelstride.core.session

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStoreFile
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import nz.fuelstride.core.model.AuthTokens

/**
 * Persists the session's access and refresh tokens in a Preferences DataStore, encrypted one by
 * one with [TokenCipher] before they reach disk.
 */
public class SessionStore(private val dataStore: DataStore<Preferences>, private val cipher: TokenCipher) {
    public val tokens: Flow<AuthTokens?> = dataStore.data
        .catch { error ->
            if (error is IOException) emit(emptyPreferences()) else throw error
        }
        .map { preferences ->
            val encryptedAccess = preferences[ACCESS_TOKEN_KEY]
            val encryptedRefresh = preferences[REFRESH_TOKEN_KEY]
            if (encryptedAccess == null || encryptedRefresh == null) {
                null
            } else {
                val accessToken = cipher.decrypt(encryptedAccess)
                val refreshToken = cipher.decrypt(encryptedRefresh)
                if (accessToken == null || refreshToken == null) {
                    null
                } else {
                    AuthTokens(accessToken = accessToken, refreshToken = refreshToken)
                }
            }
        }

    public suspend fun save(tokens: AuthTokens) {
        dataStore.edit { preferences ->
            preferences[ACCESS_TOKEN_KEY] = cipher.encrypt(tokens.accessToken)
            preferences[REFRESH_TOKEN_KEY] = cipher.encrypt(tokens.refreshToken)
        }
    }

    public suspend fun clear() {
        dataStore.edit { preferences ->
            preferences.remove(ACCESS_TOKEN_KEY)
            preferences.remove(REFRESH_TOKEN_KEY)
        }
    }

    public companion object {
        public const val FILE_NAME: String = "session"

        /** Creates the encrypted session store used by the app. */
        public fun create(
            context: Context,
            cipher: TokenCipher,
            scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        ): SessionStore {
            val dataStore = PreferenceDataStoreFactory.create(
                scope = scope,
                produceFile = { context.preferencesDataStoreFile(FILE_NAME) }
            )
            return SessionStore(dataStore, cipher)
        }

        /** Creates a store over an explicit file, used by tests. */
        public fun createForFile(file: File, cipher: TokenCipher, scope: CoroutineScope): SessionStore {
            val dataStore = PreferenceDataStoreFactory.create(
                scope = scope,
                produceFile = { file }
            )
            return SessionStore(dataStore, cipher)
        }

        private val ACCESS_TOKEN_KEY = stringPreferencesKey("access_token")
        private val REFRESH_TOKEN_KEY = stringPreferencesKey("refresh_token")
    }
}
