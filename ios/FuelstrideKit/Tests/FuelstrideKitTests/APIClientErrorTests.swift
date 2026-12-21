import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

@Suite struct APIClientErrorTests {
    private let baseURL = testBaseURL()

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
}
