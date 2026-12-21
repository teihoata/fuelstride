import Foundation
import FuelstrideDesign
import FuelstrideKit

/// Plain copy shared by the Settings screens.
enum SettingsLabels {
    static func sourceName(_ source: SourceId) -> String {
        OnboardingLabels.sourceName(source)
    }

    static func policyNote(_ source: SourceId) -> String {
        switch source {
        case .strava:
            "Shown to you only, never used by AI, kept 7 days."
        case .garmin:
            "Available where Garmin's partner programme allows it. Not sent to AI unless you allow it."
        case .googleHealth:
            "Not sent to AI unless you allow it in Privacy and data."
        case .appleHealth:
            "Read on this phone and synced to your Fuelstride account."
        default:
            "Not sent to AI unless you allow it in Privacy and data."
        }
    }

    // swiftlint:disable:next cyclomatic_complexity
    static func aiSourceNote(_ source: SourceId) -> String {
        switch source {
        case .appleHealth:
            "Workouts, heart rate, sleep, steps and body measurements from Apple Health."
        case .oura:
            "Recovery, sleep and heart-rate data from Oura."
        case .whoop:
            "Recovery, strain and sleep data from WHOOP."
        case .polar:
            "Training and recovery data from Polar."
        case .withings:
            "Weight and body composition data from Withings."
        case .garmin:
            "Workouts and activity data from Garmin."
        case .googleHealth:
            "Fitness and health data from Google Health."
        case .fileImport:
            "Workouts from files you imported."
        case .strava:
            "Strava data is never sent to AI."
        case .healthConnect:
            "Health Connect data."
        case .manual:
            "Data you entered by hand."
        }
    }

    static func sex(_ sex: Sex) -> String {
        OnboardingLabels.sex(sex)
    }

    static func appearance(_ appearance: Appearance) -> String {
        switch appearance {
        case .system: "System"
        case .light: "Light"
        case .dark: "Dark"
        }
    }

    static func seed(_ seed: GeneratedTokens.Seed) -> String {
        seed.rawValue.prefix(1).uppercased() + seed.rawValue.dropFirst()
    }

    static func energyUnit(_ unit: EnergyUnit) -> String {
        switch unit {
        case .kJ: "Kilojoules (kJ)"
        case .kcal: "Kilocalories (kcal)"
        }
    }

    static func scopeTitle(_ scope: AccessTokenScope) -> String {
        switch scope {
        case .readTraining: "Training"
        case .readRecovery: "Recovery"
        case .readNutrition: "Nutrition"
        case .readGrocery: "Grocery"
        }
    }

    static func scopeDetail(_ scope: AccessTokenScope) -> String {
        switch scope {
        case .readTraining: "Workouts, plans and training load"
        case .readRecovery: "Sleep, HRV, resting heart rate and readiness"
        case .readNutrition: "Nutrition targets, meal plans and recipes"
        case .readGrocery: "Grocery lists, pantry and prices"
        }
    }
}

/// Formatting shared by the Settings screens.
enum SettingsFormat {
    static func number(_ value: Double) -> String {
        if value == value.rounded() {
            return String(format: "%.0f", value)
        }
        return String(format: "%.1f", value)
    }

    static func dateTime(_ date: Date) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Formatters.pacificAuckland
        let parts = calendar.dateComponents([.hour, .minute], from: date)
        let hour = parts.hour ?? 0
        let minute = parts.minute ?? 0
        let displayHour = hour % 12 == 0 ? 12 : hour % 12
        let suffix = hour < 12 ? "am" : "pm"
        let time = String(format: "%d:%02d %@", displayHour, minute, suffix)
        return "\(Formatters.formatDate(date)) at \(time)"
    }

    static func dateTime(_ iso: String) -> String? {
        guard let date = Formatters.parseISODateTime(iso) else { return nil }
        return dateTime(date)
    }

    static func dateTimeOrDate(_ iso: String) -> String? {
        guard let date = Formatters.parseISODateTime(iso) else { return nil }
        return Formatters.formatDate(date)
    }

    static func importFormat(for filename: String) -> ImportFormat? {
        switch (filename as NSString).pathExtension.lowercased() {
        case "fit": .fit
        case "gpx": .gpx
        case "tcx": .tcx
        default: nil
        }
    }

    static func mcpEndpoint(baseURL: URL) -> String {
        var raw = baseURL.absoluteString
        while raw.hasSuffix("/") {
            raw.removeLast()
        }
        return "\(raw)/mcp"
    }

    static func exportFileName(now: Date = Date()) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_NZ")
        formatter.timeZone = Formatters.pacificAuckland
        formatter.dateFormat = "yyyy-MM-dd"
        return "fuelstride-export-\(formatter.string(from: now)).json"
    }
}
