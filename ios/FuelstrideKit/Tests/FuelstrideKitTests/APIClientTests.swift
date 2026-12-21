import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

private struct ErrorCodeCase: Sendable {
    let status: Int
    let expected: APIErrorCode
    let code: String
}

@Suite struct APIClientTests {
    private let baseURL = testBaseURL()

    @Test func getMeDecodesSuccessAndSendsBearerToken() async throws {
        let fixture = try FixtureLoader.data(named: "get-me.response.json")
        let transport = StubTransport { request in
            (fixture, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
        let tokens = AuthTokens(accessToken: "access-1", refreshToken: "refresh-1")
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        let result = await client.getMe()
        let response = try #require(result.value)
        #expect(response.user.email == "alex.tane@example.test")
        let request = try #require(transport.requests.first)
        #expect(request.httpMethod == "GET")
        #expect(request.url?.absoluteString == "http://localhost:8787/v1/me")
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer access-1")
    }

    @Test func encodesQueryItemsAndJSONBody() async throws {
        let listData = try FixtureLoader.data(named: "list-workouts.response.json")
        let meData = try FixtureLoader.data(named: "update-me.response.json")
        let transport = StubTransport { request in
            let url = try requireURL(request)
            let data = url.path == "/v1/workouts" ? listData : meData
            return (data, try makeHTTPResponse(url: url, status: 200))
        }
        let tokens = AuthTokens(accessToken: "access-1", refreshToken: "refresh-1")
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        let listResult = await client.listWorkouts(
            query: WorkoutListQuery(limit: 50, from: "2026-12-01", to: "2026-12-21")
        )
        #expect(listResult.value?.items.count == 1)
        let listRequest = try #require(transport.requests.first)
        let query = URLComponents(url: try requireURL(listRequest), resolvingAgainstBaseURL: false)?.queryItems ?? []
        let queryMap = Dictionary(uniqueKeysWithValues: query.map { ($0.name, $0.value ?? "") })
        #expect(queryMap["limit"] == "50")
        #expect(queryMap["from"] == "2026-12-01")
        #expect(queryMap["to"] == "2026-12-21")

        let updateResult = await client.updateMe(UpdateMeBody(displayName: "Alex Tane", energyUnit: .kJ))
        #expect(updateResult.value?.profile.displayName == "Alex Tane")
        let updateRequest = try #require(transport.requests.last)
        #expect(updateRequest.httpMethod == "PATCH")
        #expect(updateRequest.value(forHTTPHeaderField: "Content-Type") == "application/json")
        let body = try StrictJSONDecoder().decode(UpdateMeBody.self, from: try requireBody(updateRequest))
        #expect(body.displayName == "Alex Tane")
        #expect(body.energyUnit == .kJ)
        #expect(body.birthYear == nil)
    }

    @Test func mapsAPIErrorCodes() async throws {
        let cases: [ErrorCodeCase] = [
            ErrorCodeCase(status: 400, expected: .validationError, code: "validation_error"),
            ErrorCodeCase(status: 401, expected: .unauthorized, code: "unauthorized"),
            ErrorCodeCase(status: 403, expected: .forbidden, code: "forbidden"),
            ErrorCodeCase(status: 404, expected: .notFound, code: "not_found"),
            ErrorCodeCase(status: 409, expected: .conflict, code: "conflict"),
            ErrorCodeCase(status: 413, expected: .payloadTooLarge, code: "payload_too_large"),
            ErrorCodeCase(status: 415, expected: .unsupportedMediaType, code: "unsupported_media_type"),
            ErrorCodeCase(status: 429, expected: .rateLimited, code: "rate_limited"),
            ErrorCodeCase(status: 503, expected: .featureUnavailable, code: "feature_unavailable"),
            ErrorCodeCase(status: 502, expected: .upstreamError, code: "upstream_error"),
            ErrorCodeCase(status: 500, expected: .internalError, code: "internal_error")
        ]
        for item in cases {
            let status = item.status
            let expected = item.expected
            let code = item.code
            let errorJSON = Data(#"{"error":{"code":"\#(code)","message":"Failure message"}}"#.utf8)
            let transport = StubTransport { request in
                (errorJSON, try makeHTTPResponse(url: try requireURL(request), status: status))
            }
            let client = APIClient(
                baseURL: baseURL,
                transport: transport,
                tokenStore: InMemoryTokenStore(
                    tokens: AuthTokens(accessToken: "access", refreshToken: "refresh")
                )
            )
            let result = await client.getMe()
            let error = try #require(result.error)
            #expect(error.code == expected)
            #expect(error.message == "Failure message")
            #expect(error.statusCode == status)
            #expect(result.value == nil)
        }
    }

    @Test func mapsErrorDetailsAndFallbackStatus() async throws {
        let detailJSON = Data(
            #"{"error":{"code":"validation_error","message":"Bad field","details":{"field":"email"}}}"#.utf8
        )
        let detailTransport = StubTransport { request in
            (detailJSON, try makeHTTPResponse(url: try requireURL(request), status: 400))
        }
        let tokens = AuthTokens(accessToken: "access", refreshToken: "refresh")
        let detailClient = APIClient(
            baseURL: baseURL,
            transport: detailTransport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        let detailResult = await detailClient.getMe()
        let error = try #require(detailResult.error)
        #expect(error.code == .validationError)
        #expect(error.details == .object(["field": .string("email")]))

        let plainTransport = StubTransport(status: 500, json: "not json")
        let plainClient = APIClient(
            baseURL: baseURL,
            transport: plainTransport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        let plainResult = await plainClient.getMe()
        #expect(plainResult.error?.code == .internalError)
    }

    @Test func mapsOfflineTransportErrors() async throws {
        let transport = StubTransport { _ in
            throw URLError(.notConnectedToInternet)
        }
        let tokens = AuthTokens(accessToken: "access", refreshToken: "refresh")
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        let result = await client.getMe()
        #expect(result.isOffline)
        #expect(result.value == nil)
        #expect(result.error == nil)

        let lostTransport = StubTransport { _ in
            throw URLError(.networkConnectionLost)
        }
        let lostClient = APIClient(
            baseURL: baseURL,
            transport: lostTransport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        let lostResult = await lostClient.getMe()
        #expect(lostResult.isOffline)
    }

    @Test func refreshIsSingleFlightAcrossConcurrentRequests() async throws {
        let meData = try FixtureLoader.data(named: "get-me.response.json")
        let consentData = try FixtureLoader.data(named: "get-consent.response.json")
        let goalsData = try FixtureLoader.data(named: "list-goals.response.json")
        let refreshCalls = LockedCounter()
        let transport = StubTransport { request in
            let url = try requireURL(request)
            let statusResponse: (Data, Int)
            if url.path == "/v1/auth/refresh" {
                _ = refreshCalls.increment()
                try await Task.sleep(nanoseconds: 50_000_000)
                let body = try StrictJSONDecoder().decode(RefreshTokenBody.self, from: try requireBody(request))
                #expect(body.refreshToken == "refresh-1")
                let tokens = AuthTokens(accessToken: "new-access", refreshToken: "refresh-2")
                statusResponse = (try JSONEncoder().encode(tokens), 200)
            } else if request.value(forHTTPHeaderField: "Authorization") == "Bearer new-access" {
                switch url.path {
                case "/v1/me":
                    statusResponse = (meData, 200)
                case "/v1/me/consent":
                    statusResponse = (consentData, 200)
                default:
                    statusResponse = (goalsData, 200)
                }
            } else {
                let error = Data(#"{"error":{"code":"unauthorized","message":"Expired"}}"#.utf8)
                statusResponse = (error, 401)
            }
            return (statusResponse.0, try makeHTTPResponse(url: url, status: statusResponse.1))
        }
        let store = InMemoryTokenStore(
            tokens: AuthTokens(accessToken: "old-access", refreshToken: "refresh-1")
        )
        let client = APIClient(baseURL: baseURL, transport: transport, tokenStore: store)
        async let me = client.getMe()
        async let consent = client.getConsent()
        async let goals = client.listGoals()
        let (meResult, consentResult, goalsResult) = await (me, consent, goals)
        #expect(meResult.value != nil)
        #expect(consentResult.value != nil)
        #expect(goalsResult.value != nil)
        #expect(refreshCalls.value == 1)
        let saved = try #require(await store.loadTokens())
        #expect(saved.accessToken == "new-access")
        #expect(saved.refreshToken == "refresh-2")
        let refreshRequests = transport.requests.filter { $0.url?.path == "/v1/auth/refresh" }
        #expect(refreshRequests.count == 1)
    }

    @Test func refreshFailureClearsTokensAndReturnsUnauthorized() async throws {
        let errorJSON = Data(#"{"error":{"code":"unauthorized","message":"Revoked"}}"#.utf8)
        let transport = StubTransport { request in
            let url = try requireURL(request)
            if url.path == "/v1/auth/refresh" {
                return (errorJSON, try makeHTTPResponse(url: url, status: 401))
            }
            return (errorJSON, try makeHTTPResponse(url: url, status: 401))
        }
        let store = InMemoryTokenStore(
            tokens: AuthTokens(accessToken: "old-access", refreshToken: "refresh-1")
        )
        let client = APIClient(baseURL: baseURL, transport: transport, tokenStore: store)
        let result = await client.getMe()
        #expect(result.error?.code == .unauthorized)
        #expect(result.error?.message == "Revoked")
        let cleared = try? await store.loadTokens()
        #expect(cleared == nil)
    }

    @Test func transientRefreshFailureKeepsTokens() async throws {
        let busy = Data(#"{"error":{"code":"feature_unavailable","message":"Busy"}}"#.utf8)
        let transport = StubTransport { request in
            let url = try requireURL(request)
            if url.path == "/v1/auth/refresh" {
                return (busy, try makeHTTPResponse(url: url, status: 503))
            }
            let error = Data(#"{"error":{"code":"unauthorized","message":"Expired"}}"#.utf8)
            return (error, try makeHTTPResponse(url: url, status: 401))
        }
        let store = InMemoryTokenStore(
            tokens: AuthTokens(accessToken: "old-access", refreshToken: "refresh-1")
        )
        let client = APIClient(baseURL: baseURL, transport: transport, tokenStore: store)
        let result = await client.getMe()
        #expect(result.error?.code == .featureUnavailable)
        let saved = try #require(await store.loadTokens())
        #expect(saved.accessToken == "old-access")
        #expect(saved.refreshToken == "refresh-1")
    }

    @Test func refreshOfflineReturnsOffline() async throws {
        let transport = StubTransport { request in
            let url = try requireURL(request)
            if url.path == "/v1/auth/refresh" {
                throw URLError(.notConnectedToInternet)
            }
            let error = Data(#"{"error":{"code":"unauthorized","message":"Expired"}}"#.utf8)
            return (error, try makeHTTPResponse(url: url, status: 401))
        }
        let store = InMemoryTokenStore(
            tokens: AuthTokens(accessToken: "old-access", refreshToken: "refresh-1")
        )
        let client = APIClient(baseURL: baseURL, transport: transport, tokenStore: store)
        let result = await client.getMe()
        #expect(result.isOffline)
    }

    @Test func verifyOtpSavesTokensAndLogoutClearsThem() async throws {
        let verifyData = try FixtureLoader.data(named: "verify-otp.response.json")
        let okData = try FixtureLoader.data(named: "logout.response.json")
        let transport = StubTransport { request in
            let url = try requireURL(request)
            let data = url.path.hasSuffix("/verify") ? verifyData : okData
            return (data, try makeHTTPResponse(url: url, status: 200))
        }
        let store = InMemoryTokenStore()
        let client = APIClient(baseURL: baseURL, transport: transport, tokenStore: store)
        let verifyResult = await client.verifyOtp(email: "alex.tane@example.test", code: "482913")
        #expect(verifyResult.value?.user.email == "alex.tane@example.test")
        let saved = try #require(await store.loadTokens())
        #expect(saved.accessToken == "access-token-example")
        let logoutResult = await client.logout(refreshToken: saved.refreshToken)
        #expect(logoutResult.value?.ok == true)
        let cleared = try? await store.loadTokens()
        #expect(cleared == nil)
    }

    @Test func noContentRouteReturnsEmptyResponse() async throws {
        let transport = StubTransport { request in
            let url = try requireURL(request)
            return (Data(), try makeHTTPResponse(url: url, status: 204))
        }
        let tokens = AuthTokens(accessToken: "access", refreshToken: "refresh")
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        let result = await client.deleteAccount()
        #expect(result.value == EmptyResponse())
        let request = try #require(transport.requests.first)
        #expect(request.httpMethod == "DELETE")
        #expect(request.url?.path == "/v1/me")
    }

    @Test func sessionlessRouteSendsNoAuthorization() async throws {
        let healthData = try FixtureLoader.data(named: "healthz.response.json")
        let transport = StubTransport { request in
            (healthData, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(
                tokens: AuthTokens(accessToken: "access", refreshToken: "refresh")
            )
        )
        let result = await client.healthz()
        #expect(result.value?.status == .ok)
        let request = try #require(transport.requests.first)
        #expect(request.value(forHTTPHeaderField: "Authorization") == nil)
    }

    @Test func mcpUsesPersonalAccessTokenBearer() async throws {
        let responseData = try FixtureLoader.data(named: "mcp.response.json")
        let transport = StubTransport { request in
            (responseData, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(
                tokens: AuthTokens(accessToken: "session-access", refreshToken: "refresh")
            )
        )
        let body = McpRequestBody(id: .number(1), method: "tools/call")
        let result = await client.mcp(body, accessToken: "fsk_personal")
        #expect(result.value?.id == .number(1))
        let request = try #require(transport.requests.first)
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer fsk_personal")
    }
}
