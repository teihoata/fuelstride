import Foundation
import Testing
@testable import FuelstrideDesign

@Suite struct SchemeTests {
    private let surfaceRoles: [ColorRole] = [
        .surface,
        .surfaceContainerLowest,
        .surfaceContainerLow,
        .surfaceContainer,
        .surfaceContainerHigh,
        .surfaceContainerHighest
    ]

    private let textPairs: [(foreground: ColorRole, background: ColorRole)] = [
        (.onPrimary, .primary),
        (.onPrimaryContainer, .primaryContainer),
        (.onSecondary, .secondary),
        (.onSecondaryContainer, .secondaryContainer),
        (.onTertiary, .tertiary),
        (.onTertiaryContainer, .tertiaryContainer),
        (.onError, .error),
        (.onErrorContainer, .errorContainer),
        (.inverseOnSurface, .inverseSurface),
        (.onSurface, .surface),
        (.onSurfaceVariant, .surface),
        (.onSurface, .surfaceContainerLowest),
        (.onSurfaceVariant, .surfaceContainerLowest),
        (.onSurface, .surfaceContainerLow),
        (.onSurfaceVariant, .surfaceContainerLow),
        (.onSurface, .surfaceContainer),
        (.onSurfaceVariant, .surfaceContainer),
        (.onSurface, .surfaceContainerHigh),
        (.onSurfaceVariant, .surfaceContainerHigh),
        (.onSurface, .surfaceContainerHighest),
        (.onSurfaceVariant, .surfaceContainerHighest)
    ]

    private let graphicRoles: [ColorRole] = [.primary, .secondary, .tertiary, .error, .outline]

    @Test func resolvesEveryRoleFromTheGeneratedTables() {
        for seed in GeneratedTokens.Seed.allCases {
            for isDark in [false, true] {
                let scheme = Scheme(seed: seed, isDark: isDark)
                let table = isDark ? GeneratedTokens.darkSchemes : GeneratedTokens.lightSchemes
                let expected = table[seed]
                #expect(scheme.seed == seed)
                #expect(scheme.isDark == isDark)
                #expect(scheme[.primary] == expected?.primary)
                #expect(scheme[.surface] == expected?.surface)
                #expect(scheme[.onSurfaceVariant] == expected?.onSurfaceVariant)
                #expect(scheme[.inverseOnSurface] == expected?.inverseOnSurface)
            }
        }
    }

    @Test func everyColorRoleResolvesToAnOpaqueColour() {
        for role in ColorRole.allCases {
            for seed in GeneratedTokens.Seed.allCases {
                for isDark in [false, true] {
                    let argb = Scheme(seed: seed, isDark: isDark)[role]
                    #expect((argb >> 24) & 0xFF == 0xFF)
                }
            }
        }
        #expect(ColorRole.allCases.count == 29)
    }

    @Test func surfaceLevelsMapToTheirRoles() {
        #expect(SurfaceLevel.lowest.role == .surfaceContainerLowest)
        #expect(SurfaceLevel.low.role == .surfaceContainerLow)
        #expect(SurfaceLevel.container.role == .surfaceContainer)
        #expect(SurfaceLevel.high.role == .surfaceContainerHigh)
        #expect(SurfaceLevel.highest.role == .surfaceContainerHighest)
        #expect(SurfaceLevel.allCases.count == 5)
    }

    @Test func appearanceResolvesTheScheme() {
        let settings = AppearanceSettings(seed: .ocean, appearance: .system)
        #expect(!settings.scheme(systemIsDark: false).isDark)
        #expect(settings.scheme(systemIsDark: true).isDark)
        #expect(!AppearanceSettings(seed: .gold, appearance: .light).scheme(systemIsDark: true).isDark)
        #expect(AppearanceSettings(seed: .rose, appearance: .dark).scheme(systemIsDark: false).isDark)
        #expect(Appearance.system.forcedDark == nil)
        #expect(Appearance.light.forcedDark == false)
        #expect(Appearance.dark.forcedDark == true)
    }

    @Test func appearanceStoreRoundTripsAndFallsBackToDefaults() throws {
        let suiteName = "AppearanceStoreTests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suiteName))
        defer { defaults.removePersistentDomain(forName: suiteName) }
        let store = AppearanceStore(defaults: defaults)
        #expect(store.load() == AppearanceSettings())

        let chosen = AppearanceSettings(seed: .violet, appearance: .dark)
        store.save(chosen)
        #expect(store.load() == chosen)

        defaults.set("not-a-seed", forKey: AppearanceStore.seedKey)
        defaults.set("not-appearance", forKey: AppearanceStore.appearanceKey)
        #expect(store.load() == AppearanceSettings())
    }

    @Test func textPairsMeetFourPointFiveToOne() {
        for seed in GeneratedTokens.Seed.allCases {
            for isDark in [false, true] {
                let scheme = Scheme(seed: seed, isDark: isDark)
                for pair in textPairs {
                    let ratio = Contrast.ratio(scheme[pair.foreground], scheme[pair.background])
                    #expect(ratio >= 4.5, "\(seed) \(isDark): \(pair.foreground) on \(pair.background) is \(ratio)")
                }
            }
        }
        #expect(textPairs.count >= 21)
    }

    @Test func graphicRolesMeetThreeToOneOnEverySurface() {
        for seed in GeneratedTokens.Seed.allCases {
            for isDark in [false, true] {
                let scheme = Scheme(seed: seed, isDark: isDark)
                for role in graphicRoles {
                    for surface in surfaceRoles {
                        let ratio = Contrast.ratio(scheme[role], scheme[surface])
                        #expect(ratio >= 3, "\(seed) \(isDark): \(role) on \(surface) is \(ratio)")
                    }
                }
            }
        }
        #expect(graphicRoles.count * surfaceRoles.count >= 30)
    }

    @Test func dataColoursMeetThreeToOneOnEverySurface() {
        let tokens = HeartRateZone.allCases.map(\.color)
            + SleepStage.allCases.map(\.color)
            + Macro.allCases.map(\.color)
            + DesignAisle.allCases.map(\.color)
        for seed in GeneratedTokens.Seed.allCases {
            for isDark in [false, true] {
                let scheme = Scheme(seed: seed, isDark: isDark)
                for token in tokens {
                    for surface in surfaceRoles {
                        let ratio = Contrast.ratio(scheme.argb(for: token), scheme[surface])
                        #expect(ratio >= 3, "\(seed) \(isDark): data colour on \(surface) is \(ratio)")
                    }
                }
            }
        }
    }

    @Test func dataColoursResolveTheirLightAndDarkTones() {
        let scheme = Scheme(seed: .brand, isDark: false)
        #expect(scheme.argb(for: HeartRateZone.zone1.color) == 0xFF1F5FE0)
        #expect(scheme.argb(for: SleepStage.deep.color) == 0xFF4338CA)
        #expect(scheme.argb(for: Macro.protein.color) == 0xFF007F5F)
        let dark = Scheme(seed: .brand, isDark: true)
        #expect(dark.argb(for: HeartRateZone.zone5.color) == 0xFFFF6E9C)
        #expect(HeartRateZone.zone3.shortLabel == "Z3")
        #expect(HeartRateZone.allCases.count == 5)
        #expect(SleepStage.allCases.count == 4)
        #expect(Macro.allCases.count == 3)
    }

    @Test func contrastHelpersMatchKnownValues() {
        #expect(Contrast.relativeLuminance(of: 0xFF000000) == 0)
        #expect(abs(Contrast.relativeLuminance(of: 0xFFFFFFFF) - 1) < 0.00001)
        #expect(abs(Contrast.ratio(0xFF000000, 0xFFFFFFFF) - 21) < 0.00001)
        #expect(abs(Contrast.ratio(0xFF00C48C, 0xFF00C48C) - 1) < 0.00001)
    }
}

@Suite struct DisabledFillTests {
    @Test(arguments: GeneratedTokens.Seed.allCases, [false, true])
    func theLabelStaysReadableAndLooksDisabled(seed: GeneratedTokens.Seed, isDark: Bool) {
        let scheme = Scheme(seed: seed, isDark: isDark)
        let ink = scheme[.onSurface]
        let behind: [ColorRole] = [.surface, .surfaceContainerLow, .surfaceContainer, .surfaceContainerHighest]
        for role in behind {
            let fill = Contrast.composite(foreground: ink, over: scheme[role], alpha: DisabledFill.fillOpacity)
            let label = Contrast.composite(foreground: ink, over: fill, alpha: DisabledFill.labelOpacity)
            let ratio = Contrast.ratio(label, fill)
            #expect(ratio >= 3, "\(seed) \(isDark) on \(role): \(ratio)")
            // Well short of an enabled button's label, so the two are not mistaken for each other.
            #expect(ratio < Contrast.ratio(ink, fill) * 0.6, "\(seed) \(isDark) on \(role): \(ratio)")
        }
    }
}
