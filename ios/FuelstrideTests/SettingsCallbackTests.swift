import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@Suite struct SettingsCallbackTests {
    @Test func callbackURLConstantMatchesTheAppScheme() {
        #expect(SettingsCallbackParser.callbackURL == "fuelstride://connections/callback")
        #expect(SettingsCallbackParser.scheme == "fuelstride")
    }

    @Test func parsesAuthorizationCodeAndState() throws {
        let pending = try settingsPending(provider: .oura, state: "state-123")
        let url = SettingsFixtures.callbackURL(code: "code-456", state: "state-123")
        let result = SettingsCallbackParser.parse(url: url, pending: pending)
        #expect(
            result == .success(
                .authorization(provider: .oura, code: "code-456", state: "state-123")
            )
        )
    }

    @Test func percentEncodedValuesAreDecoded() throws {
        let pending = try settingsPending(state: "state/+=")
        let url = SettingsFixtures.callbackURL(code: "a/b+c", state: "state/+=")
        let result = SettingsCallbackParser.parse(url: url, pending: pending)
        #expect(
            result == .success(
                .authorization(provider: .oura, code: "a/b+c", state: "state/+=")
            )
        )
    }

    @Test func trailingSlashAndUppercaseHostAreAccepted() throws {
        let pending = try settingsPending()
        let url = SettingsFixtures.callbackURL(host: "Connections", path: "/callback/")
        let result = SettingsCallbackParser.parse(url: url, pending: pending)
        #expect(result == .success(.authorization(provider: .oura, code: "auth-code", state: "example-state")))
    }

    @Test func providerErrorIsReturnedWithState() throws {
        let pending = try settingsPending(provider: .whoop)
        let url = SettingsFixtures.callbackURL(code: nil, error: "access_denied")
        let result = SettingsCallbackParser.parse(url: url, pending: pending)
        #expect(
            result == .success(
                .failure(provider: .whoop, error: "access_denied", state: "example-state")
            )
        )
    }

    @Test func wrongSchemeHostOrPathIsRejected() throws {
        let pending = try settingsPending()
        let wrongScheme = SettingsFixtures.callbackURL(scheme: "https")
        let wrongHost = SettingsFixtures.callbackURL(host: "evil")
        let wrongPath = SettingsFixtures.callbackURL(path: "/other")
        #expect(SettingsCallbackParser.parse(url: wrongScheme, pending: pending) == .failure(.wrongURL))
        #expect(SettingsCallbackParser.parse(url: wrongHost, pending: pending) == .failure(.wrongURL))
        #expect(SettingsCallbackParser.parse(url: wrongPath, pending: pending) == .failure(.wrongURL))
    }

    @Test func missingOrWrongStateIsRejected() throws {
        let pending = try settingsPending(state: "expected")
        let missing = SettingsFixtures.callbackURL(state: nil)
        let wrong = SettingsFixtures.callbackURL(state: "other")
        #expect(SettingsCallbackParser.parse(url: missing, pending: pending) == .failure(.missingState))
        #expect(SettingsCallbackParser.parse(url: wrong, pending: pending) == .failure(.stateMismatch))
    }

    @Test func missingCodeWithoutErrorIsRejected() throws {
        let pending = try settingsPending()
        let missing = SettingsFixtures.callbackURL(code: nil)
        let empty = SettingsFixtures.callbackURL(code: "")
        #expect(SettingsCallbackParser.parse(url: missing, pending: pending) == .failure(.missingCode))
        #expect(SettingsCallbackParser.parse(url: empty, pending: pending) == .failure(.missingCode))
    }

    @Test func callbackErrorsHavePlainMessages() {
        let errors: [SettingsCallbackError] = [.wrongURL, .missingState, .stateMismatch, .missingCode]
        for error in errors {
            #expect(!error.message.isEmpty)
        }
    }
}
