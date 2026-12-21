import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct SettingsAccountViewModelTests {
    @Test func loadsAccountContent() async throws {
        let service = fakeSettingsService()
        service.meResult = .success(try SettingsFixtures.makeMe())
        let model = SettingsAccountViewModel(services: service)
        #expect(model.state == .loading)
        #expect(model.makeProfileEditor() == nil)

        await model.loadIfNeeded()

        guard case .content(let content, let isStale) = model.state else {
            Issue.record("Expected content")
            return
        }
        #expect(!isStale)
        #expect(content.email == "alex.tane@example.test")
        #expect(content.memberSinceText == "01/12/2026")
        #expect(content.displayNameText == "Alex Tane")
        #expect(content.sexText == "Prefer not to say")
        #expect(content.birthYearText == "1990")
        #expect(content.heightText == "175 cm")
        #expect(content.weightText == "72.5 kg")
        #expect(model.makeProfileEditor() != nil)
    }

    @Test func loadMapsErrors() async {
        let service = fakeSettingsService()
        service.meResult = .failure(APIError(code: .forbidden, message: "No"))
        let model = SettingsAccountViewModel(services: service)
        await model.load()
        #expect(model.state == .error(.api(.forbidden)))

        service.meResult = .offline
        await model.load()
        #expect(model.state == .error(.offline))
    }

    @Test func initialStatesCoverSavedAndEmpty() {
        let service = fakeSettingsService()
        let me = try? SettingsFixtures.makeMe()
        if let me {
            let content = SettingsAccountContent(user: me.user, profile: me.profile)
            let stale = SettingsAccountViewModel(
                services: service,
                initialState: .content(content, isStale: true)
            )
            #expect(stale.state.isStale)
            #expect(stale.state.value == content)
        }
        let empty = SettingsAccountViewModel(services: service, initialState: .empty)
        #expect(empty.state == .empty)
    }

    @Test func applySavedProfileUpdatesContent() async throws {
        let service = fakeSettingsService()
        let me = try SettingsFixtures.makeMe()
        service.meResult = .success(me)
        let model = SettingsAccountViewModel(services: service)
        await model.load()
        let updatedMe = try SettingsFixtures.makeMe(energyUnit: .kcal, displayName: "Sam Tane")
        model.applySavedProfile(updatedMe)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content")
            return
        }
        #expect(content.displayNameText == "Sam Tane")
        #expect(content.email == me.user.email)
    }

    @Test func signOutLogsOutClearsSessionAndNotifies() async throws {
        let service = fakeSettingsService()
        let me = try SettingsFixtures.makeMe()
        service.meResult = .success(me)
        service.session = AuthTokens(accessToken: "access", refreshToken: "refresh")
        var signedOut = 0
        let model = SettingsAccountViewModel(services: service) {
            signedOut += 1
        }
        await model.load()
        await model.signOut()
        #expect(service.logoutTokens == ["refresh"])
        #expect(service.clearSessionCalls == 1)
        #expect(signedOut == 1)
        #expect(!model.isSigningOut)
    }

    @Test func signOutWithoutSessionStillClearsAndNotifies() async {
        let service = fakeSettingsService()
        var signedOut = 0
        let model = SettingsAccountViewModel(services: service) {
            signedOut += 1
        }
        await model.signOut()
        #expect(service.logoutTokens.isEmpty)
        #expect(service.clearSessionCalls == 1)
        #expect(signedOut == 1)
    }

    @Test func signOutWorksWhenServerIsOffline() async {
        let service = fakeSettingsService()
        service.session = AuthTokens(accessToken: "access", refreshToken: "refresh")
        service.logoutResult = .offline
        var signedOut = 0
        let model = SettingsAccountViewModel(services: service) {
            signedOut += 1
        }
        await model.signOut()
        #expect(service.clearSessionCalls == 1)
        #expect(signedOut == 1)
    }

    @Test func deleteAccountRequiresConfirmation() async throws {
        let service = fakeSettingsService()
        let me = try SettingsFixtures.makeMe()
        service.meResult = .success(me)
        service.deleteAccountResult = .success(EmptyResponse())
        var signedOut = 0
        let model = SettingsAccountViewModel(services: service) {
            signedOut += 1
        }
        await model.load()
        model.cancelDeleteAccount()
        model.requestDeleteAccount()
        #expect(model.isShowingDeleteConfirmation)
        model.cancelDeleteAccount()
        #expect(!model.isShowingDeleteConfirmation)
        #expect(service.deleteAccountCalls == 0)

        model.requestDeleteAccount()
        let deleted = await model.confirmDeleteAccount()
        #expect(deleted)
        #expect(service.deleteAccountCalls == 1)
        #expect(service.clearSessionCalls == 1)
        #expect(signedOut == 1)
        #expect(model.deleteError == nil)
        #expect(!model.isDeleting)
    }

    @Test func deleteAccountFailureKeepsTheSession() async {
        let service = fakeSettingsService()
        service.deleteAccountResult = .failure(APIError(code: .internalError, message: "No"))
        var signedOut = 0
        let model = SettingsAccountViewModel(services: service) {
            signedOut += 1
        }
        model.requestDeleteAccount()
        let deleted = await model.confirmDeleteAccount()
        #expect(!deleted)
        #expect(model.deleteError == .api(.internalError))
        #expect(service.clearSessionCalls == 0)
        #expect(signedOut == 0)

        service.deleteAccountResult = .offline
        model.requestDeleteAccount()
        let offlineDeleted = await model.confirmDeleteAccount()
        #expect(!offlineDeleted)
        #expect(model.deleteError == .offline)
        #expect(signedOut == 0)
    }
}
