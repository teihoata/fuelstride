import Testing
@testable import FuelstrideDesign

@Suite struct FieldBlendTests {
    @Test func mixEndsAtEachColour() {
        #expect(FieldBlend.mix(0xFF00_0000, 0xFFFF_8040, amount: 0) == 0xFF00_0000)
        #expect(FieldBlend.mix(0xFF00_0000, 0xFFFF_8040, amount: 1) == 0xFFFF_8040)
        #expect(FieldBlend.mix(0xFF00_0000, 0xFFFF_8040, amount: 0.5) == 0xFF80_4020)
    }

    @Test func blendingTowardTheSameOrNoEnergyKeepsTheBase() {
        #expect(FieldBlend.colors(.dawn, toward: nil, isDark: false) == Energy.dawn.fieldColors(isDark: false))
        #expect(FieldBlend.colors(.dawn, toward: .dawn, isDark: true) == Energy.dawn.fieldColors(isDark: true))
    }

    @Test(arguments: Energy.allCases, [false, true])
    func smallWhiteTextPassesOnTheDeepAndMidOfEveryPageField(energy: Energy, isDark: Bool) {
        let colors = FieldBlend.colors(.dawn, toward: energy, isDark: isDark)
        for color in colors.prefix(2) {
            #expect(Contrast.ratio(energy.field.onField, color) >= 4.5)
        }
    }
}
