// Generated, do not edit. Source: design/src/tokens.ts, written by npm run tokens.

import Foundation

public enum GeneratedTokens {
    public enum Seed: String, CaseIterable, Sendable {
        case brand = "brand"
        case ember = "ember"
        case ocean = "ocean"
        case violet = "violet"
        case rose = "rose"
        case gold = "gold"

        public var hex: String {
            switch self {
            case .brand: "#1F8A70"
            case .ember: "#FF8A3D"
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
            0xFF126B56, 0xFFFFFFFF, 0xFFA3F2D7, 0xFF005140, 0xFF4B635A, 0xFFFFFFFF, 0xFFCEE9DD, 0xFF344C43, 0xFF406376,
            0xFFFFFFFF, 0xFFC4E7FF, 0xFF284B5D, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFF5FBF6, 0xFF171D1A,
            0xFF3F4945, 0xFFFFFFFF, 0xFFEFF5F1, 0xFFE9EFEB, 0xFFE4EAE5, 0xFFDEE4E0, 0xFF6F7975, 0xFFBFC9C3, 0xFF000000,
            0xFF2B322F, 0xFFECF2EE
        ]),
        .ember: ColorScheme([
            0xFF8C4F28, 0xFFFFFFFF, 0xFFFFDBC9, 0xFF6F3812, 0xFF765847, 0xFFFFFFFF, 0xFFFFDBC9, 0xFF5C4131, 0xFF626032,
            0xFFFFFFFF, 0xFFE9E5AB, 0xFF4A481D, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFFF8F6, 0xFF221A15,
            0xFF52443C, 0xFFFFFFFF, 0xFFFFF1EB, 0xFFFCEAE2, 0xFFF6E5DD, 0xFFF0DFD7, 0xFF85746B, 0xFFD7C2B8, 0xFF000000,
            0xFF382E29, 0xFFFFEDE5
        ]),
        .ocean: ColorScheme([
            0xFF445E91, 0xFFFFFFFF, 0xFFD8E2FF, 0xFF2C4678, 0xFF575E71, 0xFFFFFFFF, 0xFFDBE2F9, 0xFF3F4759, 0xFF715573,
            0xFFFFFFFF, 0xFFFCD7FB, 0xFF583E5B, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFF9F9FF, 0xFF1A1B20,
            0xFF44474F, 0xFFFFFFFF, 0xFFF3F3FA, 0xFFEEEDF4, 0xFFE8E7EF, 0xFFE2E2E9, 0xFF75777F, 0xFFC5C6D0, 0xFF000000,
            0xFF2F3036, 0xFFF0F0F7
        ]),
        .violet: ColorScheme([
            0xFF67548E, 0xFFFFFFFF, 0xFFEADDFF, 0xFF4F3D74, 0xFF635B70, 0xFFFFFFFF, 0xFFE9DEF8, 0xFF4B4358, 0xFF7E525E,
            0xFFFFFFFF, 0xFFFFD9E1, 0xFF643B46, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFEF7FF, 0xFF1D1B20,
            0xFF49454E, 0xFFFFFFFF, 0xFFF8F1FA, 0xFFF2ECF4, 0xFFECE6EE, 0xFFE7E0E8, 0xFF7A757F, 0xFFCBC4CF, 0xFF000000,
            0xFF322F35, 0xFFF5EFF7
        ]),
        .rose: ColorScheme([
            0xFF8C4A5E, 0xFFFFFFFF, 0xFFFFD9E1, 0xFF703346, 0xFF74565E, 0xFFFFFFFF, 0xFFFFD9E1, 0xFF5B3F46, 0xFF7C5734,
            0xFFFFFFFF, 0xFFFFDCC0, 0xFF613F1F, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFFF8F8, 0xFF22191B,
            0xFF514346, 0xFFFFFFFF, 0xFFFFF0F2, 0xFFFBEAEC, 0xFFF5E4E7, 0xFFEFDFE1, 0xFF847376, 0xFFD6C2C5, 0xFF000000,
            0xFF382E30, 0xFFFEEDEF
        ]),
        .gold: ColorScheme([
            0xFF785A0B, 0xFFFFFFFF, 0xFFFFDEA0, 0xFF5C4300, 0xFF6C5C3F, 0xFFFFFFFF, 0xFFF5E0BB, 0xFF53452A, 0xFF4B6546,
            0xFFFFFFFF, 0xFFCCEBC4, 0xFF334D30, 0xFFBA1A1A, 0xFFFFFFFF, 0xFFFFDAD6, 0xFF93000A, 0xFFFFF8F2, 0xFF1F1B13,
            0xFF4D4639, 0xFFFFFFFF, 0xFFFDF2E5, 0xFFF7ECDF, 0xFFF1E7D9, 0xFFEBE1D4, 0xFF7F7667, 0xFFD0C5B4, 0xFF000000,
            0xFF353027, 0xFFFAEFE2
        ])
    ]

    public static let darkSchemes: [Seed: ColorScheme] = [
        .brand: ColorScheme([
            0xFF87D6BC, 0xFF00382B, 0xFF005140, 0xFFA3F2D7, 0xFFB2CCC1, 0xFF1E352D, 0xFF344C43, 0xFFCEE9DD, 0xFFA8CBE2,
            0xFF0D3446, 0xFF284B5D, 0xFFC4E7FF, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF0F1512, 0xFFDEE4E0,
            0xFFBFC9C3, 0xFF090F0D, 0xFF171D1A, 0xFF1B211E, 0xFF252B29, 0xFF303633, 0xFF89938E, 0xFF3F4945, 0xFF000000,
            0xFFDEE4E0, 0xFF2B322F
        ]),
        .ember: ColorScheme([
            0xFFFFB68D, 0xFF532200, 0xFF6F3812, 0xFFFFDBC9, 0xFFE5BFAA, 0xFF432B1D, 0xFF5C4131, 0xFFFFDBC9, 0xFFCDC991,
            0xFF333208, 0xFF4A481D, 0xFFE9E5AB, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF1A120D, 0xFFF0DFD7,
            0xFFD7C2B8, 0xFF140D08, 0xFF221A15, 0xFF271E19, 0xFF312823, 0xFF3D332D, 0xFF9F8D84, 0xFF52443C, 0xFF000000,
            0xFFF0DFD7, 0xFF382E29
        ]),
        .ocean: ColorScheme([
            0xFFAEC6FF, 0xFF112F60, 0xFF2C4678, 0xFFD8E2FF, 0xFFBFC6DC, 0xFF293041, 0xFF3F4759, 0xFFDBE2F9, 0xFFDEBCDF,
            0xFF402843, 0xFF583E5B, 0xFFFCD7FB, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF111318, 0xFFE2E2E9,
            0xFFC5C6D0, 0xFF0C0E13, 0xFF1A1B20, 0xFF1E1F25, 0xFF282A2F, 0xFF33353A, 0xFF8E9099, 0xFF44474F, 0xFF000000,
            0xFFE2E2E9, 0xFF2F3036
        ]),
        .violet: ColorScheme([
            0xFFD2BCFD, 0xFF38265C, 0xFF4F3D74, 0xFFEADDFF, 0xFFCDC2DB, 0xFF342D40, 0xFF4B4358, 0xFFE9DEF8, 0xFFF0B7C5,
            0xFF4A2530, 0xFF643B46, 0xFFFFD9E1, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF151218, 0xFFE7E0E8,
            0xFFCBC4CF, 0xFF0F0D13, 0xFF1D1B20, 0xFF211F24, 0xFF2B292F, 0xFF36343A, 0xFF948F99, 0xFF49454E, 0xFF000000,
            0xFFE7E0E8, 0xFF322F35
        ]),
        .rose: ColorScheme([
            0xFFFFB1C6, 0xFF551D30, 0xFF703346, 0xFFFFD9E1, 0xFFE3BDC5, 0xFF422930, 0xFF5B3F46, 0xFFFFD9E1, 0xFFEEBD93,
            0xFF472A0A, 0xFF613F1F, 0xFFFFDCC0, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF191113, 0xFFEFDFE1,
            0xFFD6C2C5, 0xFF140C0E, 0xFF22191B, 0xFF261D1F, 0xFF31282A, 0xFF3C3234, 0xFF9E8C90, 0xFF514346, 0xFF000000,
            0xFFEFDFE1, 0xFF382E30
        ]),
        .gold: ColorScheme([
            0xFFEAC16C, 0xFF402D00, 0xFF5C4300, 0xFFFFDEA0, 0xFFD8C4A0, 0xFF3B2F15, 0xFF53452A, 0xFFF5E0BB, 0xFFB1CFA9,
            0xFF1D361B, 0xFF334D30, 0xFFCCEBC4, 0xFFFFB4AB, 0xFF690005, 0xFF93000A, 0xFFFFDAD6, 0xFF17130B, 0xFFEBE1D4,
            0xFFD0C5B4, 0xFF110E07, 0xFF1F1B13, 0xFF241F17, 0xFF2E2921, 0xFF39342B, 0xFF998F80, 0xFF4D4639, 0xFF000000,
            0xFFEBE1D4, 0xFF353027
        ])
    ]

    public struct DataColor: Sendable, Equatable {
        public let light: UInt32
        public let dark: UInt32
    }

    public enum DataColors {
        public enum HeartRateZones {
            public static let zone1 = DataColor(light: 0xFF2F6BD8, dark: 0xFF8AB4FF)
            public static let zone2 = DataColor(light: 0xFF2E7D4F, dark: 0xFF7FD49A)
            public static let zone3 = DataColor(light: 0xFF7A5B00, dark: 0xFFE6C34A)
            public static let zone4 = DataColor(light: 0xFFB34A00, dark: 0xFFFFB07A)
            public static let zone5 = DataColor(light: 0xFFB3261E, dark: 0xFFFF8A80)
        }

        public enum SleepStages {
            public static let awake = DataColor(light: 0xFFA65E00, dark: 0xFFFFC26B)
            public static let light = DataColor(light: 0xFF3F6FB5, dark: 0xFF9CC2FF)
            public static let deep = DataColor(light: 0xFF3F4B9E, dark: 0xFFA3AEFF)
            public static let rem = DataColor(light: 0xFF8A3FA0, dark: 0xFFE0A6F0)
        }

        public enum Macros {
            public static let protein = DataColor(light: 0xFF2E7D5B, dark: 0xFF7AD5AA)
            public static let carbs = DataColor(light: 0xFF8A6500, dark: 0xFFF2C65C)
            public static let fat = DataColor(light: 0xFFA2477A, dark: 0xFFF2A1C8)
        }
    }

    public enum Shape {
        public static let xs: CGFloat = 8
        public static let sm: CGFloat = 12
        public static let md: CGFloat = 16
        public static let lg: CGFloat = 28
        public static let full: CGFloat = 999
    }

    public enum Spacing {
        public static let xs: CGFloat = 4
        public static let sm: CGFloat = 8
        public static let md: CGFloat = 12
        public static let lg: CGFloat = 16
        public static let xl: CGFloat = 24
        public static let xxl: CGFloat = 32
        public static let xxxl: CGFloat = 48
        public static let screenGutter: CGFloat = 16
        public static let cardPadding: CGFloat = 16
        public static let cardGap: CGFloat = 12
    }

    public struct TypeStyleToken: Sendable, Equatable {
        public let size: CGFloat
        public let lineHeight: CGFloat
        public let letterSpacing: CGFloat
        public let weight: Int
    }

    public enum TypeScale {
        public static let displayLarge = TypeStyleToken(size: 57, lineHeight: 64, letterSpacing: -0.25, weight: 400)
        public static let displayMedium = TypeStyleToken(size: 45, lineHeight: 52, letterSpacing: 0, weight: 400)
        public static let displaySmall = TypeStyleToken(size: 36, lineHeight: 44, letterSpacing: 0, weight: 400)
        public static let headlineLarge = TypeStyleToken(size: 32, lineHeight: 40, letterSpacing: 0, weight: 400)
        public static let headlineMedium = TypeStyleToken(size: 28, lineHeight: 36, letterSpacing: 0, weight: 400)
        public static let headlineSmall = TypeStyleToken(size: 24, lineHeight: 32, letterSpacing: 0, weight: 400)
        public static let titleLarge = TypeStyleToken(size: 22, lineHeight: 28, letterSpacing: 0, weight: 400)
        public static let titleMedium = TypeStyleToken(size: 16, lineHeight: 24, letterSpacing: 0.15, weight: 500)
        public static let titleSmall = TypeStyleToken(size: 14, lineHeight: 20, letterSpacing: 0.1, weight: 500)
        public static let bodyLarge = TypeStyleToken(size: 16, lineHeight: 24, letterSpacing: 0.5, weight: 400)
        public static let bodyMedium = TypeStyleToken(size: 14, lineHeight: 20, letterSpacing: 0.25, weight: 400)
        public static let bodySmall = TypeStyleToken(size: 12, lineHeight: 16, letterSpacing: 0.4, weight: 400)
        public static let labelLarge = TypeStyleToken(size: 14, lineHeight: 20, letterSpacing: 0.1, weight: 500)
        public static let labelMedium = TypeStyleToken(size: 12, lineHeight: 16, letterSpacing: 0.5, weight: 500)
        public static let labelSmall = TypeStyleToken(size: 11, lineHeight: 16, letterSpacing: 0.5, weight: 500)
    }

    public struct SpringToken: Sendable, Equatable {
        public let dampingRatio: Double
        public let stiffness: Double
        public let response: Double
    }

    public enum Motion {
        public static let spatialFast = SpringToken(dampingRatio: 0.9, stiffness: 1400, response: 0.1679)
        public static let spatialDefault = SpringToken(dampingRatio: 0.9, stiffness: 700, response: 0.2375)
        public static let effectsDefault = SpringToken(dampingRatio: 1, stiffness: 1600, response: 0.1571)
    }
}
