import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct SettingsProfileEditorViewModelTests {
    private func makeEditor(
        service: FakeSettingsService,
        response: MeResponse? = nil
    ) throws -> SettingsProfileEditorViewModel {
        let me = try response ?? SettingsFixtures.makeMe()
        return SettingsProfileEditorViewModel(
            response: me,
            services: service,
            now: fixedSettingsNow
        )
    }

    @Test func prefillsFromProfile() throws {
        let editor = try makeEditor(service: fakeSettingsService())
        #expect(editor.displayName == "Alex Tane")
        #expect(editor.birthYear == "1990")
        #expect(editor.sex == .unspecified)
        #expect(editor.heightCm == "175")
        #expect(editor.weightKg == "72.5")
        #expect(!editor.hasChanges)
    }

    @Test func validatesEachField() throws {
        let service = fakeSettingsService()
        let editor = try makeEditor(service: service)
        editor.displayName = "   "
        editor.birthYear = "1850"
        editor.heightCm = "300"
        editor.weightKg = "5"
        #expect(!editor.validate())
        #expect(editor.displayNameError != nil)
        #expect(editor.birthYearError != nil)
        #expect(editor.heightError != nil)
        #expect(editor.weightError != nil)

        editor.birthYear = "abc"
        #expect(!editor.validate())
        #expect(editor.birthYearError != nil)

        editor.birthYear = "1995"
        editor.heightCm = "180"
        editor.weightKg = "80"
        editor.displayName = "Sam"
        #expect(editor.validate())
    }

    @Test func savingChangedFieldsSendsOnlyTheChanges() async throws {
        let service = fakeSettingsService()
        let updated = try SettingsFixtures.makeMe(displayName: "Sam Tane")
        service.updateMeResult = .success(updated)
        let editor = try makeEditor(service: service)
        editor.displayName = "  Sam Tane  "
        editor.birthYear = "1990"
        editor.heightCm = "175,0"
        #expect(editor.hasChanges)
        let saved = await editor.save()
        #expect(saved)
        let body = try #require(service.updateMeBodies.first)
        #expect(body.displayName == "Sam Tane")
        #expect(body.birthYear == nil)
        #expect(body.heightCm == nil)
        #expect(body.weightKg == nil)
        #expect(body.sex == nil)
        #expect(editor.savedResponse?.profile.displayName == "Sam Tane")
        #expect(editor.displayName == "Sam Tane")
        #expect(editor.saveError == nil)
        #expect(!editor.isSaving)
    }

    @Test func savingSexOnlyIncludesSex() async throws {
        let service = fakeSettingsService()
        let updated = try SettingsFixtures.makeMe()
        service.updateMeResult = .success(updated)
        let editor = try makeEditor(service: service)
        editor.sex = .female
        #expect(editor.hasChanges)
        let saved = await editor.save()
        #expect(saved)
        let body = try #require(service.updateMeBodies.first)
        #expect(body.sex == .female)
        #expect(body.displayName == nil)
    }

    @Test func noChangesSkipsTheRequest() async throws {
        let service = fakeSettingsService()
        let me = try SettingsFixtures.makeMe()
        let editor = SettingsProfileEditorViewModel(
            response: me,
            services: service,
            now: fixedSettingsNow
        )
        let saved = await editor.save()
        #expect(saved)
        #expect(service.updateMeBodies.isEmpty)
        #expect(editor.savedResponse?.user == me.user)
    }

    @Test func clearingAnExistingFieldStaysValidated() async throws {
        let service = fakeSettingsService()
        let editor = try makeEditor(service: service)
        editor.birthYear = ""
        editor.heightCm = ""
        editor.weightKg = ""
        #expect(!editor.validate())
        #expect(editor.birthYearError != nil)
        #expect(editor.heightError != nil)
        #expect(editor.weightError != nil)
        let saved = await editor.save()
        #expect(!saved)
        #expect(service.updateMeBodies.isEmpty)
    }

    @Test func missingOptionalFieldsCanStayEmpty() async throws {
        let service = fakeSettingsService()
        let empty = try SettingsFixtures.makeMe(displayName: nil, includePersonalDetails: false)
        let editor = SettingsProfileEditorViewModel(
            response: empty,
            services: service,
            now: fixedSettingsNow
        )
        editor.birthYear = ""
        editor.heightCm = ""
        editor.weightKg = ""
        editor.displayName = ""
        #expect(editor.validate())
        #expect(!editor.hasChanges)
    }

    @Test func saveFailureAndOfflineSetErrors() async throws {
        let service = fakeSettingsService()
        service.updateMeResult = .failure(APIError(code: .validationError, message: "Bad"))
        let editor = try makeEditor(service: service)
        editor.displayName = "New Name"
        let failed = await editor.save()
        #expect(!failed)
        #expect(editor.saveError == .api(.validationError))
        #expect(editor.savedResponse == nil)

        service.updateMeResult = .offline
        let offline = await editor.save()
        #expect(!offline)
        #expect(editor.saveError == .offline)
    }
}
