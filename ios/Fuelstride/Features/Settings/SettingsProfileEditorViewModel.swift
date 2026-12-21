import Foundation
import FuelstrideDesign
import FuelstrideKit
import Observation

/// Edits the optional profile fields and validates them before saving.
@MainActor
@Observable
final class SettingsProfileEditorViewModel {
    var displayName: String
    var birthYear: String
    var sex: Sex?
    var heightCm: String
    var weightKg: String

    private(set) var isSaving = false
    private(set) var saveError: SettingsError?
    private(set) var displayNameError: String?
    private(set) var birthYearError: String?
    private(set) var heightError: String?
    private(set) var weightError: String?
    private(set) var savedResponse: MeResponse?

    @ObservationIgnored private let services: any SettingsService
    @ObservationIgnored private let original: MeResponse
    @ObservationIgnored private let now: @Sendable () -> Date

    init(
        response: MeResponse,
        services: any SettingsService,
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.services = services
        self.original = response
        self.now = now
        let profile = response.profile
        self.displayName = profile.displayName ?? ""
        self.birthYear = profile.birthYear.map(String.init) ?? ""
        self.sex = profile.sex
        self.heightCm = profile.heightCm.map(SettingsFormat.number) ?? ""
        self.weightKg = profile.weightKg.map(SettingsFormat.number) ?? ""
    }

    func validate() -> Bool {
        displayNameError = validateDisplayName()
        birthYearError = validateBirthYear()
        heightError = validateHeight()
        weightError = validateWeight()
        return displayNameError == nil
            && birthYearError == nil
            && heightError == nil
            && weightError == nil
    }

    var hasChanges: Bool {
        let body = makeUpdateBody()
        return body.displayName != nil
            || body.birthYear != nil
            || body.sex != nil
            || body.heightCm != nil
            || body.weightKg != nil
    }

    func makeUpdateBody() -> UpdateMeBody {
        let profile = original.profile
        let trimmedName = trimmed(displayName)
        let parsedBirth = Int(trimmed(birthYear))
        let parsedHeight = parseNumber(heightCm)
        let parsedWeight = parseNumber(weightKg)
        return UpdateMeBody(
            displayName: trimmedName.isEmpty || trimmedName == profile.displayName ? nil : trimmedName,
            birthYear: parsedBirth == profile.birthYear ? nil : parsedBirth,
            sex: sex == profile.sex ? nil : sex,
            heightCm: parsedHeight == profile.heightCm ? nil : parsedHeight,
            weightKg: parsedWeight == profile.weightKg ? nil : parsedWeight
        )
    }

    /// Validates and saves the changed profile fields. Returns true on success.
    @discardableResult
    func save() async -> Bool {
        guard !isSaving else { return false }
        saveError = nil
        guard validate() else { return false }
        let body = makeUpdateBody()
        guard hasChanges else {
            savedResponse = original
            return true
        }
        isSaving = true
        defer { isSaving = false }
        let result = await services.updateMe(body)
        switch result {
        case .success(let response):
            savedResponse = response
            apply(response.profile)
            return true
        case .failure(let error):
            saveError = .api(error.code)
            return false
        case .offline:
            saveError = .offline
            return false
        }
    }

    private func apply(_ profile: Profile) {
        displayName = profile.displayName ?? ""
        birthYear = profile.birthYear.map(String.init) ?? ""
        sex = profile.sex
        heightCm = profile.heightCm.map(SettingsFormat.number) ?? ""
        weightKg = profile.weightKg.map(SettingsFormat.number) ?? ""
    }

    private func validateDisplayName() -> String? {
        let text = trimmed(displayName)
        if text.isEmpty, let existing = original.profile.displayName, !existing.isEmpty {
            return "Enter a display name, or cancel to keep your current details."
        }
        return nil
    }

    private func validateBirthYear() -> String? {
        let text = trimmed(birthYear)
        if text.isEmpty {
            if original.profile.birthYear != nil {
                return "Enter a birth year, or cancel to keep your current details."
            }
            return nil
        }
        let yearLimit = OnboardingDates.currentYear(now: now())
        guard let year = Int(text) else {
            return "Enter your birth year as a 4-digit number, for example 1990."
        }
        guard (1900...yearLimit).contains(year) else {
            return "Enter a birth year between 1900 and \(yearLimit)."
        }
        return nil
    }

    private func validateHeight() -> String? {
        let text = trimmed(heightCm)
        if text.isEmpty {
            if original.profile.heightCm != nil {
                return "Enter a height, or cancel to keep your current details."
            }
            return nil
        }
        guard let value = parseNumber(text), value.isFinite else {
            return "Enter your height in centimetres, for example 175."
        }
        guard (50...250).contains(value) else {
            return "Enter a height between 50 and 250 cm."
        }
        return nil
    }

    private func validateWeight() -> String? {
        let text = trimmed(weightKg)
        if text.isEmpty {
            if original.profile.weightKg != nil {
                return "Enter a weight, or cancel to keep your current details."
            }
            return nil
        }
        guard let value = parseNumber(text), value.isFinite else {
            return "Enter your weight in kilograms, for example 70."
        }
        guard (20...500).contains(value) else {
            return "Enter a weight between 20 and 500 kg."
        }
        return nil
    }

    private func parseNumber(_ text: String) -> Double? {
        Double(trimmed(text).replacingOccurrences(of: ",", with: "."))
    }

    private func trimmed(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
