package nz.fuelstride.core.session

import nz.fuelstride.core.model.AuthTokens

/** The session operations the API client needs for bearer auth and single-flight refresh. */
public interface AuthSession {
    public suspend fun accessToken(): String?

    public suspend fun refreshToken(): String?

    public suspend fun updateTokens(tokens: AuthTokens)

    public suspend fun clearTokens()
}
