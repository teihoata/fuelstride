// Generated, do not edit. Source: design/src/tokens.ts, written by npm run tokens.

import Foundation

public enum GeneratedTokens {
    public enum Seed: String, CaseIterable, Sendable {
        case brand
        case ember
        case ocean
        case violet
        case rose
        case gold

        public var hex: String {
            switch self {
            case .brand: "#00C48C"
            case .ember: "#B5891B"
            case .ocean: "#2A6FDB"
            case .violet: "#7A4FCC"
            case .rose: "#C23B6E"
            case .gold: "#B5891B"
            }
        }
    }

    public struct ColorScheme: Sendable, Equatable {
        private let values: [UInt32]

        internal init(_ values: [UInt32]) {
            self.values = values
        }

        public var primary: UInt32 { values[0] }
        public var onPrimary: UInt32 { values[1] }
        public var primaryContainer: UInt32 { values[2] }
        public var onPrimaryContainer: UInt32 { values[3] }
        public var secondary: UInt32 { values[4] }
        public var onSecondary: UInt32 { values[5] }
        public var secondaryContainer: UInt32 { values[6] }
        public var onSecondaryContainer: UInt32 { values[7] }
        public var tertiary: UInt32 { values[8] }
        public var onTertiary: UInt32 { values[9] }
        public var tertiaryContainer: UInt32 { values[10] }
        public var onTertiaryContainer: UInt32 { values[11] }
        public var error: UInt32 { values[12] }
        public var onError: UInt32 { values[13] }
        public var errorContainer: UInt32 { values[14] }
        public var onErrorContainer: UInt32 { values[15] }
        public var surface: UInt32 { values[16] }
        public var onSurface: UInt32 { values[17] }
        public var onSurfaceVariant: UInt32 { values[18] }
        public var surfaceContainerLowest: UInt32 { values[19] }
        public var surfaceContainerLow: UInt32 { values[20] }
        public var surfaceContainer: UInt32 { values[21] }
        public var surfaceContainerHigh: UInt32 { values[22] }
        public var surfaceContainerHighest: UInt32 { values[23] }
        public var outline: UInt32 { values[24] }
        public var outlineVariant: UInt32 { values[25] }
        public var scrim: UInt32 { values[26] }
        public var inverseSurface: UInt32 { values[27] }
        public var inverseOnSurface: UInt32 { values[28] }
    }

    public static let lightSchemes: [Seed: ColorScheme] = [
        .brand: ColorScheme([
            0xFF006C4B, 0xFFFFFFFF, 0xFF00C48C, 0xFF004A33, 0xFF532DDB, 0xFFFFFFFF, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFA83900,
            0xFFFFFFFF, 0xFFFF6B2C, 0xFF5C1C00, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFBF6EE, 0xFF1D1B16,
            0xFF504A40, 0xFFFEFBF5, 0xFFF7F1E8, 0xFFF4EDE3, 0xFFF0E9DF, 0xFFEDE6DA, 0xFF7D7466, 0xFFD2C9BA, 0xFF000000,
            0xFF302E29, 0xFFF4EFE6
        ]),
        .ember: ColorScheme([
            0xFF765700, 0xFFFFFFFF, 0xFF956E00, 0xFFFFFBFF, 0xFF532DDB, 0xFFFFFFFF, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFA83900,
            0xFFFFFFFF, 0xFFFF6B2C, 0xFF5C1C00, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFBF6EE, 0xFF1D1B16,
            0xFF504A40, 0xFFFEFBF5, 0xFFF7F1E8, 0xFFF4EDE3, 0xFFF0E9DF, 0xFFEDE6DA, 0xFF7D7466, 0xFFD2C9BA, 0xFF000000,
            0xFF302E29, 0xFFF4EFE6
        ]),
        .ocean: ColorScheme([
            0xFF0056BB, 0xFFFFFFFF, 0xFF2A6FDB, 0xFFF9F9FF, 0xFF532DDB, 0xFFFFFFFF, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFA83900,
            0xFFFFFFFF, 0xFFFF6B2C, 0xFF5C1C00, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFBF6EE, 0xFF1D1B16,
            0xFF504A40, 0xFFFEFBF5, 0xFFF7F1E8, 0xFFF4EDE3, 0xFFF0E9DF, 0xFFEDE6DA, 0xFF7D7466, 0xFFD2C9BA, 0xFF000000,
            0xFF302E29, 0xFFF4EFE6
        ]),
        .violet: ColorScheme([
            0xFF6134B2, 0xFFFFFFFF, 0xFF7A4FCC, 0xFFF0E5FF, 0xFF532DDB, 0xFFFFFFFF, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFA83900,
            0xFFFFFFFF, 0xFFFF6B2C, 0xFF5C1C00, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFBF6EE, 0xFF1D1B16,
            0xFF504A40, 0xFFFEFBF5, 0xFFF7F1E8, 0xFFF4EDE3, 0xFFF0E9DF, 0xFFEDE6DA, 0xFF7D7466, 0xFFD2C9BA, 0xFF000000,
            0xFF302E29, 0xFFF4EFE6
        ]),
        .rose: ColorScheme([
            0xFFA12056, 0xFFFFFFFF, 0xFFC23B6E, 0xFFFFEFF1, 0xFF532DDB, 0xFFFFFFFF, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFA83900,
            0xFFFFFFFF, 0xFFFF6B2C, 0xFF5C1C00, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFBF6EE, 0xFF1D1B16,
            0xFF504A40, 0xFFFEFBF5, 0xFFF7F1E8, 0xFFF4EDE3, 0xFFF0E9DF, 0xFFEDE6DA, 0xFF7D7466, 0xFFD2C9BA, 0xFF000000,
            0xFF302E29, 0xFFF4EFE6
        ]),
        .gold: ColorScheme([
            0xFF765700, 0xFFFFFFFF, 0xFF956E00, 0xFFFFFBFF, 0xFF532DDB, 0xFFFFFFFF, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFA83900,
            0xFFFFFFFF, 0xFFFF6B2C, 0xFF5C1C00, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFBF6EE, 0xFF1D1B16,
            0xFF504A40, 0xFFFEFBF5, 0xFFF7F1E8, 0xFFF4EDE3, 0xFFF0E9DF, 0xFFEDE6DA, 0xFF7D7466, 0xFFD2C9BA, 0xFF000000,
            0xFF302E29, 0xFFF4EFE6
        ])
    ]

    public static let darkSchemes: [Seed: ColorScheme] = [
        .brand: ColorScheme([
            0xFF41E0A6, 0xFF003825, 0xFF00C48C, 0xFF004A33, 0xFFC9BFFF, 0xFF2F009C, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFFFB59A,
            0xFF5B1B00, 0xFFFF6B2C, 0xFF5C1C00, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF0A0F0D, 0xFFE2E8E3,
            0xFFB9C4BC, 0xFF070B09, 0xFF101613, 0xFF141B18, 0xFF18201C, 0xFF1C2420, 0xFF87948C, 0xFF3B4640, 0xFF000000,
            0xFFE2E8E3, 0xFF1B231F
        ]),
        .ember: ColorScheme([
            0xFFF1BF50, 0xFF402D00, 0xFFB68A1C, 0xFF372600, 0xFFC9BFFF, 0xFF2F009C, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFFFB59A,
            0xFF5B1B00, 0xFFFF6B2C, 0xFF5C1C00, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF0A0F0D, 0xFFE2E8E3,
            0xFFB9C4BC, 0xFF070B09, 0xFF101613, 0xFF141B18, 0xFF18201C, 0xFF1C2420, 0xFF87948C, 0xFF3B4640, 0xFF000000,
            0xFFE2E8E3, 0xFF1B231F
        ]),
        .ocean: ColorScheme([
            0xFFAEC6FF, 0xFF002E6A, 0xFF2A6FDB, 0xFFF9F9FF, 0xFFC9BFFF, 0xFF2F009C, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFFFB59A,
            0xFF5B1B00, 0xFFFF6B2C, 0xFF5C1C00, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF0A0F0D, 0xFFE2E8E3,
            0xFFB9C4BC, 0xFF070B09, 0xFF101613, 0xFF141B18, 0xFF18201C, 0xFF1C2420, 0xFF87948C, 0xFF3B4640, 0xFF000000,
            0xFFE2E8E3, 0xFF1B231F
        ]),
        .violet: ColorScheme([
            0xFFD3BBFF, 0xFF3F008E, 0xFF7A4FCC, 0xFFF0E5FF, 0xFFC9BFFF, 0xFF2F009C, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFFFB59A,
            0xFF5B1B00, 0xFFFF6B2C, 0xFF5C1C00, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF0A0F0D, 0xFFE2E8E3,
            0xFFB9C4BC, 0xFF070B09, 0xFF101613, 0xFF141B18, 0xFF18201C, 0xFF1C2420, 0xFF87948C, 0xFF3B4640, 0xFF000000,
            0xFFE2E8E3, 0xFF1B231F
        ]),
        .rose: ColorScheme([
            0xFFFFB1C6, 0xFF650030, 0xFFC23B6E, 0xFFFFEFF1, 0xFFC9BFFF, 0xFF2F009C, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFFFB59A,
            0xFF5B1B00, 0xFFFF6B2C, 0xFF5C1C00, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF0A0F0D, 0xFFE2E8E3,
            0xFFB9C4BC, 0xFF070B09, 0xFF101613, 0xFF141B18, 0xFF18201C, 0xFF1C2420, 0xFF87948C, 0xFF3B4640, 0xFF000000,
            0xFFE2E8E3, 0xFF1B231F
        ]),
        .gold: ColorScheme([
            0xFFF1BF50, 0xFF402D00, 0xFFB68A1C, 0xFF372600, 0xFFC9BFFF, 0xFF2F009C, 0xFF6C4DF4, 0xFFF2ECFF, 0xFFFFB59A,
            0xFF5B1B00, 0xFFFF6B2C, 0xFF5C1C00, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF0A0F0D, 0xFFE2E8E3,
            0xFFB9C4BC, 0xFF070B09, 0xFF101613, 0xFF141B18, 0xFF18201C, 0xFF1C2420, 0xFF87948C, 0xFF3B4640, 0xFF000000,
            0xFFE2E8E3, 0xFF1B231F
        ])
    ]

    public struct DataColor: Sendable, Equatable {
        public let light: UInt32
        public let dark: UInt32
    }

    public enum HeartRateZones {
        public static let zone1 = DataColor(light: 0xFF1F5FE0, dark: 0xFF7FB2FF)
        public static let zone2 = DataColor(light: 0xFF00875F, dark: 0xFF3CE6AE)
        public static let zone3 = DataColor(light: 0xFF8B6500, dark: 0xFFFFC94D)
        public static let zone4 = DataColor(light: 0xFFC2410C, dark: 0xFFFF9A5C)
        public static let zone5 = DataColor(light: 0xFFC2185B, dark: 0xFFFF6E9C)
    }

    public enum SleepStages {
        public static let awake = DataColor(light: 0xFF8A5A00, dark: 0xFFFFC857)
        public static let light = DataColor(light: 0xFF1F6FBF, dark: 0xFF7CC4FF)
        public static let deep = DataColor(light: 0xFF4338CA, dark: 0xFFA5AEFF)
        public static let rem = DataColor(light: 0xFF7B2FBE, dark: 0xFFD6A6FF)
    }

    public enum Macros {
        public static let protein = DataColor(light: 0xFF007F5F, dark: 0xFF3CE6AE)
        public static let carbs = DataColor(light: 0xFF8B6500, dark: 0xFFFFC94D)
        public static let fat = DataColor(light: 0xFFB02663, dark: 0xFFFF8FB8)
    }

    public enum Aisles {
        public static let produce = DataColor(light: 0xFF1E7A3C, dark: 0xFF6EDB8A)
        public static let bakery = DataColor(light: 0xFF8A6418, dark: 0xFFF0C76A)
        public static let meatSeafood = DataColor(light: 0xFFA9432A, dark: 0xFFFF8E73)
        public static let dairyEggs = DataColor(light: 0xFF8A6A2F, dark: 0xFFFFE0A6)
        public static let chilled = DataColor(light: 0xFF0F766E, dark: 0xFF5EEAD4)
        public static let frozen = DataColor(light: 0xFF2F6FD0, dark: 0xFF8CC8FF)
        public static let pantry = DataColor(light: 0xFF9A5B00, dark: 0xFFFFB84D)
        public static let drinks = DataColor(light: 0xFF0E7490, dark: 0xFF67E8F9)
        public static let health = DataColor(light: 0xFF5C7A00, dark: 0xFFC7E86A)
        public static let household = DataColor(light: 0xFF52606D, dark: 0xFFAAB8C5)
        public static let other = DataColor(light: 0xFF7A7164, dark: 0xFFC9BFAE)
    }

    public struct Scallop: Sendable, Equatable {
        public let lobes: Int
        public let depth: Double
    }

    public enum Shape {
        public static let xs: CGFloat = 8
        public static let sm: CGFloat = 12
        public static let md: CGFloat = 16
        public static let lg: CGFloat = 28
        public static let xl: CGFloat = 40
        public static let full: CGFloat = 999
        public static let scallop = Scallop(lobes: 12, depth: 0.12)
    }

    public enum Spacing {
        public static let xs: CGFloat = 4
        public static let sm: CGFloat = 8
        public static let md: CGFloat = 12
        public static let lg: CGFloat = 16
        public static let xl: CGFloat = 24
        public static let xxl: CGFloat = 32
        public static let xxxl: CGFloat = 48
        public static let xxxxl: CGFloat = 64
        public static let screenGutter: CGFloat = 20
        public static let cardPadding: CGFloat = 20
        public static let cardGap: CGFloat = 12
    }

    public enum TextWidth: String, Sendable {
        case normal
        case expanded
    }

    public struct TypeStyleToken: Sendable, Equatable {
        public let size: CGFloat
        public let lineHeight: CGFloat
        public let letterSpacing: CGFloat
        public let weight: Int
        public let width: TextWidth
        public let uppercase: Bool
    }

    fileprivate static func style(
        _ size: CGFloat,
        _ lineHeight: CGFloat,
        _ letterSpacing: CGFloat,
        _ weight: Int
    ) -> TypeStyleToken {
        TypeStyleToken(
            size: size,
            lineHeight: lineHeight,
            letterSpacing: letterSpacing,
            weight: weight,
            width: .normal,
            uppercase: false
        )
    }

    public enum TypeScale {
        public static let displayLarge = GeneratedTokens.style(57, 64, -0.25, 700)
        public static let displayMedium = GeneratedTokens.style(45, 52, 0, 700)
        public static let displaySmall = GeneratedTokens.style(36, 44, 0, 700)
        public static let headlineLarge = GeneratedTokens.style(32, 40, 0, 700)
        public static let headlineMedium = GeneratedTokens.style(28, 36, 0, 700)
        public static let headlineSmall = GeneratedTokens.style(24, 32, 0, 700)
        public static let titleLarge = GeneratedTokens.style(22, 28, 0, 600)
        public static let titleMedium = GeneratedTokens.style(16, 24, 0.15, 600)
        public static let titleSmall = GeneratedTokens.style(14, 20, 0.1, 600)
        public static let bodyLarge = GeneratedTokens.style(16, 24, 0.5, 400)
        public static let bodyMedium = GeneratedTokens.style(14, 20, 0.25, 400)
        public static let bodySmall = GeneratedTokens.style(12, 16, 0.4, 400)
        public static let labelLarge = GeneratedTokens.style(14, 20, 0.1, 600)
        public static let labelMedium = GeneratedTokens.style(12, 16, 0.5, 600)
        public static let labelSmall = GeneratedTokens.style(11, 16, 0.5, 600)
        public static let hero = TypeStyleToken(
            size: 96,
            lineHeight: 92,
            letterSpacing: 0,
            weight: 800,
            width: .expanded,
            uppercase: false
        )
        public static let heroSmall = TypeStyleToken(
            size: 72,
            lineHeight: 70,
            letterSpacing: 0,
            weight: 800,
            width: .expanded,
            uppercase: false
        )
        public static let statement = TypeStyleToken(
            size: 40,
            lineHeight: 42,
            letterSpacing: 0,
            weight: 800,
            width: .expanded,
            uppercase: false
        )
        public static let eyebrow = TypeStyleToken(
            size: 12,
            lineHeight: 16,
            letterSpacing: 0.96,
            weight: 700,
            width: .normal,
            uppercase: true
        )
    }

    public struct SpringToken: Sendable, Equatable {
        public let dampingRatio: Double
        public let stiffness: Double
        public let response: Double
    }

    public enum Motion {
        public static let spatialFast = SpringToken(dampingRatio: 0.9, stiffness: 1400, response: 0.1679)
        public static let spatialDefault = SpringToken(dampingRatio: 0.9, stiffness: 700, response: 0.2375)
        public static let spatialBouncy = SpringToken(dampingRatio: 0.6, stiffness: 400, response: 0.3142)
        public static let effectsDefault = SpringToken(dampingRatio: 1, stiffness: 1600, response: 0.1571)
    }
}
