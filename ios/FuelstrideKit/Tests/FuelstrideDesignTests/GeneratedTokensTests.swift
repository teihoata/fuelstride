import Testing
@testable import FuelstrideDesign

@Suite struct GeneratedTokensTests {
    @Test func readsGeneratedSchemeTokens() {
        #expect(GeneratedTokens.Seed.allCases.count == 6)
        #expect(GeneratedTokens.Seed.brand.hex == "#1F8A70")
        #expect(GeneratedTokens.Seed.gold.hex == "#B5891B")
        #expect(GeneratedTokens.lightSchemes[.brand]?.primary == 0xFF126B56)
        #expect(GeneratedTokens.darkSchemes[.ember]?.surface != nil)
        #expect(GeneratedTokens.lightSchemes[.ocean]?.onSurfaceVariant != nil)
    }

    @Test func readsGeneratedShapeSpacingTypeAndMotionTokens() {
        #expect(GeneratedTokens.Shape.lg == 28)
        #expect(GeneratedTokens.Spacing.screenGutter == 16)
        #expect(GeneratedTokens.TypeScale.bodyLarge.size == 16)
        #expect(GeneratedTokens.TypeScale.labelSmall.weight == 500)
        #expect(GeneratedTokens.Motion.spatialFast.stiffness == 1400)
        #expect(GeneratedTokens.Motion.spatialDefault.response == 0.2375)
        #expect(GeneratedTokens.Motion.effectsDefault.dampingRatio == 1)
    }

    @Test func readsGeneratedDataColours() {
        #expect(GeneratedTokens.DataColors.HeartRateZones.zone1.light == 0xFF2F6BD8)
        #expect(GeneratedTokens.DataColors.HeartRateZones.zone5.dark == 0xFFFF8A80)
        #expect(GeneratedTokens.DataColors.SleepStages.deep.light == 0xFF3F4B9E)
        #expect(GeneratedTokens.DataColors.SleepStages.rem.dark == 0xFFE0A6F0)
        #expect(GeneratedTokens.DataColors.Macros.protein.light == 0xFF2E7D5B)
        #expect(GeneratedTokens.DataColors.Macros.fat.dark == 0xFFF2A1C8)
    }
}
