import Foundation
import Testing
@testable import FuelstrideDesign

@Suite struct TypographyTests {
    @Test func largeIsTheUnscaledBaseline() {
        #expect(TypeSizeStep.large.scale == 1)
        #expect(TypeSizeStep.allCases.count == 12)
        #expect(TypeSizeStep.xSmall.scale < 1)
        #expect(TypeSizeStep.xLarge.scale > 1)
    }

    @Test func sizesIncreaseAndCapAtTwoHundredPercent() {
        let scales = TypeSizeStep.allCases.map(\.scale)
        #expect(scales == scales.sorted())
        #expect(scales.first ?? 0 > 0)
        #expect(scales.last == 2)
        #expect(TypeSizeStep.accessibility5.rawScale > TypeSizeStep.maximumScale)
        #expect(TypeSizeStep.accessibility5.scale == 2)
        #expect(TypeSizeStep.accessibility3.scale == 2)
        #expect(TypeSizeStep.accessibility2.scale < 2)
    }

    @Test func textRolesMatchTheGeneratedScale() {
        #expect(TextRole.allCases.count == 19)
        #expect(TextRole.displayLarge.token == GeneratedTokens.TypeScale.displayLarge)
        #expect(TextRole.bodyLarge.token == GeneratedTokens.TypeScale.bodyLarge)
        #expect(TextRole.labelSmall.token == GeneratedTokens.TypeScale.labelSmall)
        #expect(TextRole.titleMedium.token.weight == 600)
        #expect(TextRole.hero.token == GeneratedTokens.TypeScale.hero)
        #expect(TextRole.heroSmall.token == GeneratedTokens.TypeScale.heroSmall)
        #expect(TextRole.statement.token == GeneratedTokens.TypeScale.statement)
        #expect(TextRole.eyebrow.token == GeneratedTokens.TypeScale.eyebrow)
        for role in TextRole.allCases {
            #expect(role.token.size > 0)
            #expect(role.token.lineHeight > 0)
        }
    }

    @Test func capsHeroAndStatementAtOneHundredAndThirtyPercent() {
        #expect(TextRole.hero.maximumScale == 1.3)
        #expect(TextRole.statement.maximumScale == 1.3)
        #expect(TextRole.heroSmall.maximumScale == 2)
        #expect(TextRole.bodyLarge.maximumScale == 2)
        let hero = TextRole.hero.style(at: .accessibility5)
        #expect(abs(hero.size - 96 * 1.3) < 0.001)
        #expect(hero.weight == 800)
        #expect(hero.width == .expanded)
        let statement = TextRole.statement.style(at: .accessibility5)
        #expect(abs(statement.size - 40 * 1.3) < 0.001)
        #expect(statement.width == .expanded)
        let heroSmall = TextRole.heroSmall.style(at: .accessibility5)
        #expect(abs(heroSmall.size - 72 * 2) < 0.001)
        let eyebrow = TextRole.eyebrow.style(at: .large)
        #expect(eyebrow.uppercase)
        #expect(abs(eyebrow.letterSpacing - 0.96) < 0.001)
        #expect(eyebrow.width == .normal)
    }

    @Test func resolvesStyleAtAStep() {
        let large = TextRole.bodyLarge.style(at: .large)
        #expect(large.size == 16)
        #expect(large.lineHeight == 24)
        #expect(large.letterSpacing == 0.5)
        #expect(large.weight == 400)

        let scaled = TextRole.bodyLarge.style(at: .accessibility5)
        #expect(scaled.size == 32)
        #expect(scaled.lineHeight == 48)
        #expect(scaled.letterSpacing == 1)
        #expect(scaled.weight == 400)
    }

    @Test func shapeScaleMatchesTheGeneratedRadii() {
        #expect(ShapeScale.xs.radius == 8)
        #expect(ShapeScale.sm.radius == 12)
        #expect(ShapeScale.md.radius == 16)
        #expect(ShapeScale.lg.radius == 28)
        #expect(ShapeScale.xl.radius == 40)
        #expect(ShapeScale.full.radius == 999)
        #expect(ShapeScale.full.isFull)
        #expect(!ShapeScale.lg.isFull)
        #expect(ShapeScale.allCases.count == 6)
    }
}
