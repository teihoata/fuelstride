import FuelstrideDesign
import SwiftUI

/// The macro split as a thick three-part ring ("the plate") with the energy as a hero number in
/// the middle. `kilojoules` is shown as given, beside `unit` (kcal for people who choose it).
struct PlateRing: View {
    private let proteinG: Double
    private let carbsG: Double
    private let fatG: Double
    private let kilojoules: Double
    private let eyebrow: String?
    private let size: CGFloat
    private let thickness: CGFloat?
    private let unit: String

    @Environment(\.scheme) private var scheme
    @Environment(\.isOnFieldContent) private var isOnField
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isDesignFrozen) private var isFrozen

    @State private var revealed = false

    init(
        proteinG: Double,
        carbsG: Double,
        fatG: Double,
        kilojoules: Double,
        eyebrow: String? = nil,
        unit: String = "kJ",
        size: CGFloat = 220,
        thickness: CGFloat? = nil
    ) {
        self.unit = unit
        self.thickness = thickness
        self.proteinG = proteinG
        self.carbsG = carbsG
        self.fatG = fatG
        self.kilojoules = kilojoules
        self.eyebrow = eyebrow
        self.size = size
    }

    var body: some View {
        ZStack {
            ringSegments
            HeroNumber(
                eyebrow: eyebrow,
                value: kilojoules,
                format: { DesignFormat.grouped($0) },
                unit: unit,
                role: .heroSmall,
                alignment: .center
            )
            .padding(.horizontal, lineWidth + GeneratedTokens.Spacing.md)
        }
        .frame(width: size, height: size)
        .onAppear { revealed = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(AccessibilityText.plateLabel)
        .accessibilityValue(AccessibilityText.plateValue(
            proteinG: proteinG,
            carbsG: carbsG,
            fatG: fatG,
            total: "\(DesignFormat.grouped(kilojoules)) \(unit)"
        ))
    }

    private var lineWidth: CGFloat {
        thickness ?? size * (22.0 / 130.0)
    }

    private var ringSegments: some View {
        let values = [proteinG, carbsG, fatG].map { max($0, 0) }
        let shares = AccessibilitySummary.shares(of: values)
        let sweep = revealed || isFrozen || reduceMotion ? 1.0 : 0.0
        let width = lineWidth
        let radius = max((size - width) / 2, 1)
        let gap = Double((width + 4) / (4 * .pi * radius))
        let segments = Self.segments(shares: shares, sweep: sweep, gapBase: gap)
        return ZStack {
            ForEach(segments) { segment in
                Circle()
                    .trim(from: segment.from, to: segment.to)
                    .stroke(
                        color(for: segment.macro),
                        style: StrokeStyle(lineWidth: width, lineCap: .round)
                    )
                    .rotationEffect(.degrees(-90))
            }
        }
        .padding(width / 2)
        .animation(
            isFrozen ? nil : (reduceMotion ? DesignMotion.crossfade : DesignMotion.spring(.spatialDefault)),
            value: revealed
        )
    }

    private func color(for macro: Macro) -> Color {
        isOnField ? Color(argb: macro.color.argb(isDark: true)) : scheme.dataColor(macro.color)
    }

    private struct RingSegment: Identifiable {
        let macro: Macro
        let from: CGFloat
        let to: CGFloat
        var id: String { macro.rawValue }
    }

    private static func segments(shares: [Double], sweep: Double, gapBase: Double) -> [RingSegment] {
        var result: [RingSegment] = []
        var start = 0.0
        for (index, macro) in Macro.allCases.enumerated() {
            let share = shares[index]
            guard share > 0 else { continue }
            let gap = min(gapBase, share * 0.25)
            let from = start + gap
            let to = from + max(share - 2 * gap, 0) * sweep
            if to > from {
                result.append(RingSegment(macro: macro, from: CGFloat(from), to: CGFloat(to)))
            }
            start += share
        }
        return result
    }
}

/// Generated cover art for a recipe: one of three layouts coloured from its three heaviest
/// ingredient aisles, identical on iOS and Android through `RecipeCoverRules`.
struct RecipeCover: View {
    private let art: RecipeCoverArt

    init(recipeID: String, ingredients: [RecipeCoverIngredient]) {
        self.art = RecipeCoverRules.art(recipeID: recipeID, ingredients: ingredients)
    }

    var body: some View {
        Canvas { context, size in
            // A cover is artwork: the bright tones in both schemes.
            let colors = art.argb(isDark: true).map { Color(argb: $0) }
            let side = max(size.width, size.height)
            let origin = CGPoint(x: (size.width - side) / 2, y: (size.height - side) / 2)
            switch art.layout {
            case .arcs:
                drawArcs(&context, origin: origin, side: side, colors: colors)
            case .circles:
                drawCircles(&context, origin: origin, side: side, colors: colors)
            case .bands:
                drawBands(&context, origin: origin, side: side, colors: colors)
            }
        }
        .clipped()
        .accessibilityHidden(true)
    }

    private func drawArcs(
        _ context: inout GraphicsContext,
        origin: CGPoint,
        side: CGFloat,
        colors: [Color]
    ) {
        context.fill(Path(CGRect(x: origin.x, y: origin.y, width: side, height: side)), with: .color(colors[0]))
        let center = point(0.5, 1.10, origin: origin, side: side)
        context.fill(circle(center: center, radius: 0.77 * side), with: .color(colors[1]))
        context.fill(circle(center: center, radius: 0.50 * side), with: .color(colors[2]))
        context.fill(circle(center: center, radius: 0.25 * side), with: .color(colors[0]))
    }

    private func drawCircles(
        _ context: inout GraphicsContext,
        origin: CGPoint,
        side: CGFloat,
        colors: [Color]
    ) {
        context.fill(Path(CGRect(x: origin.x, y: origin.y, width: side, height: side)), with: .color(colors[2]))
        let first = point(0.32, 0.39, origin: origin, side: side)
        let second = point(0.73, 0.66, origin: origin, side: side)
        context.fill(circle(center: first, radius: 0.357 * side), with: .color(colors[0]))
        context.blendMode = .multiply
        context.fill(circle(center: second, radius: 0.357 * side), with: .color(colors[1]))
        context.blendMode = .normal
    }

    private func drawBands(
        _ context: inout GraphicsContext,
        origin: CGPoint,
        side: CGFloat,
        colors: [Color]
    ) {
        context.fill(Path(CGRect(x: origin.x, y: origin.y, width: side, height: side)), with: .color(colors[0]))
        var first = Path()
        first.move(to: point(-0.09, 0.625, origin: origin, side: side))
        first.addLine(to: point(0.625, -0.09, origin: origin, side: side))
        first.addLine(to: point(1.018, -0.09, origin: origin, side: side))
        first.addLine(to: point(-0.09, 1.018, origin: origin, side: side))
        first.closeSubpath()
        context.fill(first, with: .color(colors[1]))
        var second = Path()
        second.move(to: point(0.268, 1.089, origin: origin, side: side))
        second.addLine(to: point(1.089, 0.268, origin: origin, side: side))
        second.addLine(to: point(1.089, 0.661, origin: origin, side: side))
        second.addLine(to: point(0.661, 1.089, origin: origin, side: side))
        second.closeSubpath()
        context.fill(second, with: .color(colors[2]))
    }

    private func point(_ unitX: Double, _ unitY: Double, origin: CGPoint, side: CGFloat) -> CGPoint {
        CGPoint(x: origin.x + CGFloat(unitX) * side, y: origin.y + CGFloat(unitY) * side)
    }

    private func circle(center: CGPoint, radius: CGFloat) -> Path {
        Path(ellipseIn: CGRect(
            x: center.x - radius,
            y: center.y - radius,
            width: radius * 2,
            height: radius * 2
        ))
    }
}
