import Foundation
import Observation

/// Drives the About you step: optional profile fields, validation and saving.
@MainActor
@Observable
public final class AboutYouViewModel {
    public var birthYear: String {
        didSet { persistDraft() }
    }

    public var sex: Sex? {
        didSet { persistDraft() }
    }

    public var heightCm: String {
        didSet { persistDraft() }
    }

    public var weightKg: String {
        didSet { persistDraft() }
    }

    public private(set) var isLoading = false
    public private(set) var error: OnboardingError?
    public private(set) var birthYearError: String?
    public private(set) var heightError: String?
    public private(set) var weightError: String?

    @ObservationIgnored private let account: any OnboardingAccountService
    @ObservationIgnored private let store: any OnboardingProgressStore
    @ObservationIgnored private let initialProgress: OnboardingProgress
    @ObservationIgnored private let now: @Sendable () -> Date

    public init(
        account: any OnboardingAccountService,
        store: any OnboardingProgressStore,
        initialProgress: OnboardingProgress = OnboardingProgress(),
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.account = account
        self.store = store
        self.initialProgress = initialProgress
        self.now = now
        self.birthYear = initialProgress.aboutYou.birthYear
        self.sex = initialProgress.aboutYou.sex
        self.heightCm = initialProgress.aboutYou.heightCm
        self.weightKg = initialProgress.aboutYou.weightKg
    }

    /// Fills the fields an existing account has already answered. Typed values are kept.
    public func loadSaved() async {
        guard birthYear.isEmpty, sex == nil, heightCm.isEmpty, weightKg.isEmpty,
              case .success(let me) = await account.getMe(),
              birthYear.isEmpty, sex == nil, heightCm.isEmpty, weightKg.isEmpty
        else { return }
        birthYear = me.profile.birthYear.map(String.init) ?? ""
        sex = me.profile.sex
        heightCm = me.profile.heightCm.map(Self.fieldText) ?? ""
        weightKg = me.profile.weightKg.map(Self.fieldText) ?? ""
    }

    private static func fieldText(_ value: Double) -> String {
        value == value.rounded() ? String(Int(value)) : String(value)
    }

    /// The error text for a banner, if any.
    public var errorMessage: String? {
        error?.message
    }

    /// Validates every entered field. Empty fields are valid because all are optional.
    public func validate() -> Bool {
        birthYearError = validateBirthYear()
        heightError = validateHeight()
        weightError = validateWeight()
        return birthYearError == nil && heightError == nil && weightError == nil
    }

    /// The profile update for the entered values, or nil when nothing was entered.
    public func makeUpdateBody() -> UpdateMeBody? {
        let body = UpdateMeBody(
            birthYear: parsedBirthYear(),
            sex: sex,
            heightCm: parsedHeight(),
            weightKg: parsedWeight()
        )
        let hasAny = body.birthYear != nil
            || body.sex != nil
            || body.heightCm != nil
            || body.weightKg != nil
        return hasAny ? body : nil
    }

    /// Saves the optional details and moves on. With nothing entered it skips the request.
    public func submit() async -> Bool {
        guard !isLoading else { return false }
        error = nil
        guard validate() else { return false }
        persistDraft()
        guard let body = makeUpdateBody() else {
            advance()
            return true
        }
        isLoading = true
        defer { isLoading = false }
        let result = await account.updateMe(body)
        switch result {
        case .success:
            advance()
            return true
        case .failure(let apiError):
            error = .api(apiError.code)
            return false
        case .offline:
            error = .offline
            return false
        }
    }

    /// Moves on without saving any of the optional details.
    public func skip() -> Bool {
        guard !isLoading else { return false }
        birthYearError = nil
        heightError = nil
        weightError = nil
        error = nil
        advance()
        return true
    }

    private func advance() {
        let draft = AboutYouDraft(
            birthYear: trimmed(birthYear),
            sex: sex,
            heightCm: trimmed(heightCm),
            weightKg: trimmed(weightKg)
        )
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.aboutYou = draft
            progress.currentStep = .goal
        }
    }

    private func persistDraft() {
        let draft = AboutYouDraft(
            birthYear: birthYear,
            sex: sex,
            heightCm: heightCm,
            weightKg: weightKg
        )
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.aboutYou = draft
        }
    }

    private func validateBirthYear() -> String? {
        let text = trimmed(birthYear)
        guard !text.isEmpty else { return nil }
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
        guard !text.isEmpty else { return nil }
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
        guard !text.isEmpty else { return nil }
        guard let value = parseNumber(text), value.isFinite else {
            return "Enter your weight in kilograms, for example 70."
        }
        guard (20...500).contains(value) else {
            return "Enter a weight between 20 and 500 kg."
        }
        return nil
    }

    private func parsedBirthYear() -> Int? {
        let text = trimmed(birthYear)
        return text.isEmpty ? nil : Int(text)
    }

    private func parsedHeight() -> Double? {
        let text = trimmed(heightCm)
        return text.isEmpty ? nil : parseNumber(text)
    }

    private func parsedWeight() -> Double? {
        let text = trimmed(weightKg)
        return text.isEmpty ? nil : parseNumber(text)
    }

    private func parseNumber(_ text: String) -> Double? {
        Double(text.replacingOccurrences(of: ",", with: "."))
    }

    private func trimmed(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
