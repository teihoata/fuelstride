package nz.fuelstride.core.repository

import kotlinx.coroutines.flow.Flow
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GoalListQuery
import nz.fuelstride.core.model.GoalListResponse
import nz.fuelstride.core.model.ListGoalsRequest
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.model.UpdateConsentRequest
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.model.UpdateMeRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult

/** Account, profile, consent and goals. */
public class AccountRepository(
    private val api: ApiClient,
    private val cache: ResponseCache,
    private val outbox: Outbox,
    private val clock: () -> Long = System::currentTimeMillis
) {
    public fun me(): Flow<Loadable<MeResponse>> = CachedRead(
        cache = cache,
        cacheKey = ME_KEY,
        area = AREA,
        serializer = MeResponse.serializer(),
        clock = clock,
        fetch = { api.getMe() }
    ).observe()

    public fun consent(): Flow<Loadable<Consent>> = CachedRead(
        cache = cache,
        cacheKey = CONSENT_KEY,
        area = AREA,
        serializer = Consent.serializer(),
        clock = clock,
        fetch = { api.getConsent() }
    ).observe()

    public fun goals(query: GoalListQuery = GoalListQuery()): Flow<Loadable<GoalListResponse>> {
        val key = "account:goals:${query.kind?.name ?: ""}:${query.status?.name ?: ""}:" +
            "${query.limit ?: ""}:${query.cursor ?: ""}"
        return CachedRead(
            cache = cache,
            cacheKey = key,
            area = AREA,
            serializer = GoalListResponse.serializer(),
            clock = clock,
            fetch = { api.listGoals(ListGoalsRequest(query)) }
        ).observe()
    }

    public suspend fun updateProfile(request: UpdateMeRequest): ApiResult<MeResponse> {
        val result = api.updateMe(request)
        when (result) {
            is ApiResult.Success -> cache.put(
                ME_KEY,
                AREA,
                result.data,
                MeResponse.serializer(),
                clock()
            )

            is ApiResult.Offline -> outbox.enqueue(
                area = AREA,
                operation = "update-me",
                method = "PATCH",
                path = "/v1/me",
                body = FuelstrideJson.encodeToString(UpdateMeBody.serializer(), request.body)
            )

            is ApiResult.Error -> Unit
        }
        return result
    }

    public suspend fun updateConsent(request: UpdateConsentRequest): ApiResult<Consent> {
        val result = api.updateConsent(request)
        when (result) {
            is ApiResult.Success -> cache.put(
                CONSENT_KEY,
                AREA,
                result.data,
                Consent.serializer(),
                clock()
            )

            is ApiResult.Offline -> outbox.enqueue(
                area = AREA,
                operation = "update-consent",
                method = "PUT",
                path = "/v1/me/consent",
                body = FuelstrideJson.encodeToString(UpdateConsentBody.serializer(), request.body)
            )

            is ApiResult.Error -> Unit
        }
        return result
    }

    private companion object {
        private const val AREA = "account"
        private const val ME_KEY = "account:me"
        private const val CONSENT_KEY = "account:consent"
    }
}
