import Foundation

extension GeneratedTokens.DataColor {
    /// The light or dark tone of this fixed data colour.
    public func argb(isDark: Bool) -> UInt32 {
        isDark ? dark : light
    }
}

/// The five heart-rate zones, each with a fixed tonal data colour.
public enum HeartRateZone: Int, CaseIterable, Sendable {
    case zone1 = 1
    case zone2
    case zone3
    case zone4
    case zone5

    /// The generated data colour for this zone.
    public var color: GeneratedTokens.DataColor {
        switch self {
        case .zone1: GeneratedTokens.HeartRateZones.zone1
        case .zone2: GeneratedTokens.HeartRateZones.zone2
        case .zone3: GeneratedTokens.HeartRateZones.zone3
        case .zone4: GeneratedTokens.HeartRateZones.zone4
        case .zone5: GeneratedTokens.HeartRateZones.zone5
        }
    }

    /// A short label such as `Z1`.
    public var shortLabel: String {
        "Z\(rawValue)"
    }
}

/// The sleep stages with fixed tonal data colours.
public enum SleepStage: String, CaseIterable, Sendable {
    case awake
    case light
    case deep
    case rem

    /// The generated data colour for this stage.
    public var color: GeneratedTokens.DataColor {
        switch self {
        case .awake: GeneratedTokens.SleepStages.awake
        case .light: GeneratedTokens.SleepStages.light
        case .deep: GeneratedTokens.SleepStages.deep
        case .rem: GeneratedTokens.SleepStages.rem
        }
    }

    /// A plain label for legends and accessibility.
    public var label: String {
        switch self {
        case .awake: "Awake"
        case .light: "Light sleep"
        case .deep: "Deep sleep"
        case .rem: "REM sleep"
        }
    }
}

/// The three macronutrients with fixed tonal data colours.
public enum Macro: String, CaseIterable, Sendable {
    case protein
    case carbs
    case fat

    /// The generated data colour for this macro.
    public var color: GeneratedTokens.DataColor {
        switch self {
        case .protein: GeneratedTokens.Macros.protein
        case .carbs: GeneratedTokens.Macros.carbs
        case .fat: GeneratedTokens.Macros.fat
        }
    }

    /// A plain label for legends and accessibility.
    public var label: String {
        switch self {
        case .protein: "Protein"
        case .carbs: "Carbohydrate"
        case .fat: "Fat"
        }
    }
}
