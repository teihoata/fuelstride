import Testing
@testable import FuelstrideDesign

@Suite struct GeneratedTokensTests {
    @Test func readsGeneratedSchemeTokens() {
        #expect(GeneratedTokens.Seed.allCases.count == 6)
        #expect(GeneratedTokens.Seed.brand.hex == "#00C48C")
        #expect(GeneratedTokens.Seed.gold.hex == "#B5891B")
        #expect(GeneratedTokens.lightSchemes[.brand]?.primary == 0xFF006C4B)
        #expect(GeneratedTokens.darkSchemes[.ember]?.surface != nil)
        #expect(GeneratedTokens.lightSchemes[.ocean]?.onSurfaceVariant != nil)
    }

    @Test func readsGeneratedShapeSpacingTypeAndMotionTokens() {
        #expect(GeneratedTokens.Shape.lg == 28)
        #expect(GeneratedTokens.Spacing.screenGutter == 20)
        #expect(GeneratedTokens.Spacing.xxxxl == 64)
        #expect(GeneratedTokens.TypeScale.bodyLarge.size == 16)
        #expect(GeneratedTokens.TypeScale.labelSmall.weight == 600)
        #expect(GeneratedTokens.Motion.spatialFast.stiffness == 1400)
        #expect(GeneratedTokens.Motion.spatialDefault.response == 0.2375)
        #expect(GeneratedTokens.Motion.effectsDefault.dampingRatio == 1)
    }

    @Test func readsGeneratedDataColours() {
        #expect(GeneratedTokens.HeartRateZones.zone1.light == 0xFF1F5FE0)
        #expect(GeneratedTokens.HeartRateZones.zone5.dark == 0xFFFF6E9C)
        #expect(GeneratedTokens.SleepStages.deep.light == 0xFF4338CA)
        #expect(GeneratedTokens.SleepStages.rem.dark == 0xFFD6A6FF)
        #expect(GeneratedTokens.Macros.protein.light == 0xFF007F5F)
        #expect(GeneratedTokens.Macros.fat.dark == 0xFFFF8FB8)
    }

    @Test func readsVersion2Tokens() {
        #expect(GeneratedTokens.Shape.xl == 40)
        #expect(GeneratedTokens.Shape.scallop.lobes == 12)
        #expect(GeneratedTokens.Shape.scallop.depth == 0.12)
        #expect(GeneratedTokens.TypeScale.hero.size == 96)
        #expect(GeneratedTokens.TypeScale.hero.width == .expanded)
        #expect(GeneratedTokens.TypeScale.eyebrow.uppercase)
        #expect(GeneratedTokens.Motion.spatialBouncy.response == 0.3142)
        #expect(GeneratedTokens.Aisles.meatSeafood.light == 0xFFA9432A)
        #expect(GeneratedTokens.Fields.stride.onField == 0xFFFFFFFF)
        #expect(GeneratedTokens.Fields.scrim.opacity == 0.35)
        #expect(GeneratedTokens.Fields.scrim.topOpacity == 0)
        #expect(GeneratedTokens.Fields.scrim.bottomOpacity == 0.35)
        #expect(GeneratedTokens.Glyphs.all.count == 6)
        #expect(GeneratedTokens.Glyphs.appMark.id.label == "App mark")
    }
}
