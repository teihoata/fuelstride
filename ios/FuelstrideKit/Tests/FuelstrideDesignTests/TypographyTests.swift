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
        #expect(TextRole.allCases.count == 15)
        #expect(TextRole.displayLarge.token == GeneratedTokens.TypeScale.displayLarge)
        #expect(TextRole.bodyLarge.token == GeneratedTokens.TypeScale.bodyLarge)
        #expect(TextRole.labelSmall.token == GeneratedTokens.TypeScale.labelSmall)
        #expect(TextRole.titleMedium.token.weight == 600)
        for role in TextRole.allCases {
            #expect(role.token.size > 0)
            #expect(role.token.lineHeight > 0)
        }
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
        #expect(ShapeScale.full.radius == 999)
        #expect(ShapeScale.full.isFull)
        #expect(!ShapeScale.lg.isFull)
        #expect(ShapeScale.allCases.count == 5)
    }
}
