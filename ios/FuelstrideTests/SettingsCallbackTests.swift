import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@Suite struct SettingsCallbackTests {
    private func parse(_ string: String) throws -> Result<SettingsConnectionStatus, SettingsCallbackError> {
        let pending = ProviderAuthorizationRequest(
            provider: .oura,
            authorizationURL: try SettingsFixtures.url("https://example.test/authorize")
        )
        return SettingsCallbackParser.parse(url: try SettingsFixtures.url(string), pending: pending)
    }

    @Test func callbackURLConstantMatchesTheAppScheme() {
        #expect(SettingsCallbackParser.callbackURL == "fuelstride://connections/callback")
        #expect(SettingsCallbackParser.scheme == "fuelstride")
    }

    @Test func readsTheStatusTheServerSends() throws {
        #expect(try parse(SettingsFixtures.connectedCallback) == .success(.connected))
        #expect(try parse(SettingsFixtures.errorCallback) == .success(.error))
    }

    @Test func refusesAnotherOrMissingProvider() throws {
        #expect(try parse(SettingsFixtures.wrongProviderCallback) == .failure(.wrongProvider))
        #expect(try parse("fuelstride://connections/callback?status=connected") == .failure(.wrongProvider))
    }

    @Test func refusesAnUnknownOrMissingStatus() throws {
        #expect(try parse(SettingsFixtures.unknownStatusCallback) == .failure(.unknownStatus))
        #expect(try parse("fuelstride://connections/callback?provider=oura") == .failure(.unknownStatus))
    }

    @Test(arguments: [
        "https://connections/callback?provider=oura&status=connected",
        "fuelstride://evil/callback?provider=oura&status=connected",
        "fuelstride://connections/other?provider=oura&status=connected"
    ])
    func refusesAnotherSchemeHostOrPath(url: String) throws {
        #expect(try parse(url) == .failure(.wrongURL))
    }

    @Test func callbackErrorsHavePlainMessages() {
        let errors: [SettingsCallbackError] = [.wrongURL, .wrongProvider, .unknownStatus]
        for error in errors {
            #expect(!error.message.isEmpty)
        }
    }
}
