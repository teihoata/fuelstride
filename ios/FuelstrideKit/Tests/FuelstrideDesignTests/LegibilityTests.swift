import Testing
@testable import FuelstrideDesign

@Suite struct LegibilityTests {
    private let white: UInt32 = 0xFFFF_FFFF

    @Test(arguments: [false, true])
    func smallTextReadsOverTheShadedTopOfEveryField(isDark: Bool) {
        for energy in Energy.allCases {
            let colors = energy.fieldColors(isDark: isDark)
            for color in colors {
                let shaded = Contrast.composite(foreground: colors[0], over: color, alpha: Legibility.fieldTopShade)
                #expect(Contrast.ratio(white, shaded) >= 4.5, "\(energy) over \(color)")
            }
        }
    }

    @Test(arguments: [false, true])
    func aTitleReadsOverEveryCoverColour(isDark: Bool) {
        for aisle in DesignAisle.allCases {
            let shaded = Contrast.composite(
                foreground: 0xFF00_0000,
                over: aisle.argb(isDark: isDark),
                alpha: Legibility.coverTitleShade
            )
            #expect(Contrast.ratio(white, shaded) >= 4.5, "\(aisle)")
        }
    }

    @Test(arguments: [false, true])
    func theMacroRingStandsOutOnTheFuelField(isDark: Bool) {
        let colors = Energy.fuel.fieldColors(isDark: isDark)
        for macro in Macro.allCases {
            for background in [colors[0], colors[1]] {
                #expect(Contrast.ratio(macro.color.argb(isDark: true), background) >= 3, "\(macro)")
            }
        }
    }
}
