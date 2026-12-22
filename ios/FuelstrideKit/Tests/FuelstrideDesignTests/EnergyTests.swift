import Testing
@testable import FuelstrideDesign

@Suite struct EnergyTests {
    @Test func everyEnergyExposesItsGeneratedField() {
        #expect(Energy.allCases == [.stride, .fuel, .dusk, .dawn])
        #expect(Energy.stride.field == GeneratedTokens.Fields.stride)
        #expect(Energy.fuel.field == GeneratedTokens.Fields.fuel)
        #expect(Energy.dusk.field == GeneratedTokens.Fields.dusk)
        #expect(Energy.dawn.field == GeneratedTokens.Fields.dawn)
        for energy in Energy.allCases {
            #expect(energy.fieldColors(isDark: false).count == 4)
            #expect(energy.fieldColors(isDark: true).count == 4)
            #expect(!energy.label.isEmpty)
        }
    }

    @Test func energiesMapToTheirRoleFamilies() {
        #expect(Energy.stride.role.accent == .primary)
        #expect(Energy.stride.role.container == .primaryContainer)
        #expect(Energy.fuel.role.accent == .tertiary)
        #expect(Energy.fuel.role.onContainer == .onTertiaryContainer)
        #expect(Energy.dusk.role.accent == .secondary)
        #expect(Energy.dusk.role.onContainer == .onSecondaryContainer)
        #expect(Energy.dawn.role == Energy.stride.role)
        #expect(Energy.dawn.fixedEnergy == .stride)
    }

    @Test func smallFieldTextMeetsFourPointFiveAgainstDeepAndMid() {
        for energy in Energy.allCases {
            for isDark in [false, true] {
                let colors = energy.fieldColors(isDark: isDark)
                let onField = energy.field.onField
                for index in 0..<2 {
                    let ratio = Contrast.ratio(onField, colors[index])
                    #expect(ratio >= 4.5, "\(energy) \(isDark) stop \(index): \(ratio)")
                }
            }
        }
    }

    @Test func largeFieldTextMeetsThreeToOneOverVividWithTheScrim() {
        let scrim = GeneratedTokens.Fields.scrim
        for energy in Energy.allCases {
            for isDark in [false, true] {
                let colors = energy.fieldColors(isDark: isDark)
                let underScrim = Contrast.composite(
                    foreground: scrim.color,
                    over: colors[2],
                    alpha: scrim.bottomOpacity
                )
                let ratio = Contrast.ratio(energy.field.onField, underScrim)
                #expect(ratio >= 3, "\(energy) \(isDark) vivid: \(ratio)")
                #expect(scrim.topOpacity == 0)
                #expect(scrim.bottomOpacity <= 0.35)
            }
        }
    }

    @Test func paperToneTextMeetsFourPointFiveInBothSchemes() {
        for seed in GeneratedTokens.Seed.allCases {
            for isDark in [false, true] {
                let paper = Scheme(seed: seed, isDark: isDark).paper
                #expect((paper.surface >> 24) & 0xFF == 0xFF)
                #expect(Contrast.ratio(paper.onSurface, paper.surface) >= 4.5)
                #expect(Contrast.ratio(paper.variant, paper.surface) >= 4.5)
            }
        }
    }

    @Test func bubbleColoursMeetFourPointFiveForEveryEnergy() {
        for energy in Energy.allCases {
            for isDark in [false, true] {
                let stops = energy.bubbleColors(isDark: isDark)
                #expect(stops.count == 2)
                for stop in stops {
                    let ratio = Contrast.ratio(energy.field.onField, stop)
                    #expect(ratio >= 4.5, "\(energy) \(isDark) bubble stop: \(ratio)")
                }
            }
        }
        let dusk = Energy.dusk.fieldColors(isDark: false)
        let stride = Energy.stride.fieldColors(isDark: false)
        #expect(Energy.dusk.bubbleColors(isDark: false) == [dusk[1], dusk[2]])
        #expect(Energy.stride.bubbleColors(isDark: false) == [stride[0], stride[1]])
        #expect(Energy.fuel.bubbleColors(isDark: false) == [
            Energy.fuel.fieldColors(isDark: false)[0],
            Energy.fuel.fieldColors(isDark: false)[1]
        ])
    }

    @Test func lightPaperUsesLowestSurfaceAndOutlineVariantHairline() throws {
        let light = try #require(GeneratedTokens.lightSchemes[.brand])
        let paper = Scheme(seed: .brand, isDark: false).paper
        #expect(paper.surface == light.surfaceContainerLowest)
        #expect(paper.onSurface == light.onSurface)
        #expect(paper.variant == light.onSurfaceVariant)
        #expect(paper.rule == light.outlineVariant)
    }

    @Test func compositeBlendsBetweenTwoOpaqueColours() {
        #expect(Contrast.composite(foreground: 0xFF000000, over: 0xFFFFFFFF, alpha: 0) == 0xFFFF_FFFF)
        #expect(Contrast.composite(foreground: 0xFF000000, over: 0xFFFFFFFF, alpha: 1) == 0xFF00_0000)
        let midpoint = Contrast.composite(foreground: 0xFFFFFFFF, over: 0xFF000000, alpha: 0.5)
        #expect(midpoint == 0xFF80_8080)
    }
}
