import Charts
import FuelstrideDesign
import SwiftUI

/// A five-zone heart-rate bar in the fixed zone colours, always paired with zone labels.
struct ZoneBar: View {
    private let values: [Double]
    private let title: String

    @Environment(\.scheme) private var scheme

    init(_ values: [Double], title: String = "Heart rate zones") {
        self.values = values
        self.title = title
    }

    var body: some View {
        Surface(level: .low, shape: .lg, padding: GeneratedTokens.Spacing.cardPadding) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                Text(title, role: .titleMedium)
                bar
                legend
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityValue(AccessibilitySummary.zones(values: paddedValues))
    }

    private var bar: some View {
        let active = HeartRateZone.allCases.filter { share(for: $0) > 0 }
        let gap: CGFloat = 3
        let totalGap = CGFloat(max(active.count - 1, 0)) * gap
        return GeometryReader { geometry in
            let available = max(geometry.size.width - totalGap, 0)
            HStack(spacing: gap) {
                ForEach(active, id: \.rawValue) { zone in
                    Capsule()
                        .fill(scheme.dataColor(zone.color))
                        .frame(width: available * CGFloat(share(for: zone)))
                }
            }
        }
        .frame(height: 20)
    }

    private var legend: some View {
        LazyVGrid(
            columns: [
                GridItem(.adaptive(minimum: 100), spacing: GeneratedTokens.Spacing.sm, alignment: .leading)
            ],
            alignment: .leading,
            spacing: GeneratedTokens.Spacing.xs
        ) {
            ForEach(HeartRateZone.allCases, id: \.rawValue) { zone in
                HStack(spacing: GeneratedTokens.Spacing.xs) {
                    Circle()
                        .fill(scheme.dataColor(zone.color))
                        .frame(width: 8, height: 8)
                    Text(
                        "\(zone.shortLabel) \(AccessibilitySummary.percent(share(for: zone)))",
                        role: .labelMedium,
                        colorRole: .onSurfaceVariant,
                        monospacedDigits: true
                    )
                }
            }
        }
    }

    private var paddedValues: [Double] {
        let kept = values.prefix(5).map { max($0, 0) }
        return Array(kept) + Array(repeating: 0, count: max(0, 5 - kept.count))
    }

    private var shares: [Double] {
        AccessibilitySummary.shares(of: paddedValues)
    }

    private func share(for zone: HeartRateZone) -> Double {
        let index = zone.rawValue - 1
        guard shares.indices.contains(index) else {
            return 0
        }
        return shares[index]
    }
}

/// A stacked protein, carbohydrate and fat bar in the fixed macro colours, with labels in grams.
struct MacroBar: View {
    private let proteinG: Double
    private let carbsG: Double
    private let fatG: Double

    @Environment(\.scheme) private var scheme

    init(proteinG: Double, carbsG: Double, fatG: Double) {
        self.proteinG = proteinG
        self.carbsG = carbsG
        self.fatG = fatG
    }

    var body: some View {
        Surface(level: .low, shape: .lg, padding: GeneratedTokens.Spacing.cardPadding) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                Text("Macros", role: .titleMedium)
                GeometryReader { geometry in
                    HStack(spacing: 0) {
                        ForEach(Macro.allCases, id: \.rawValue) { macro in
                            Rectangle()
                                .fill(scheme.dataColor(macro.color))
                                .frame(width: geometry.size.width * CGFloat(share(for: macro)), height: 12)
                        }
                    }
                }
                .frame(height: 12)
                .clipShape(ShapeScale.full.roundedRectangle)
                .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.full.roundedRectangle)
                legend
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Macro split")
        .accessibilityValue(AccessibilitySummary.macros(proteinG: proteinG, carbsG: carbsG, fatG: fatG))
    }

    private var legend: some View {
        LazyVGrid(
            columns: [
                GridItem(.adaptive(minimum: 160), spacing: GeneratedTokens.Spacing.sm, alignment: .leading)
            ],
            alignment: .leading,
            spacing: GeneratedTokens.Spacing.xs
        ) {
            ForEach(Macro.allCases, id: \.rawValue) { macro in
                HStack(spacing: GeneratedTokens.Spacing.xs) {
                    Circle()
                        .fill(scheme.dataColor(macro.color))
                        .frame(width: 8, height: 8)
                    Text(
                        "\(macro.label) \(DesignFormat.number(grams(for: macro))) g",
                        role: .labelMedium,
                        colorRole: .onSurfaceVariant,
                        monospacedDigits: true
                    )
                }
            }
        }
    }

    private func grams(for macro: Macro) -> Double {
        switch macro {
        case .protein: max(proteinG, 0)
        case .carbs: max(carbsG, 0)
        case .fat: max(fatG, 0)
        }
    }

    private func share(for macro: Macro) -> Double {
        let values = Macro.allCases.map { max(grams(for: $0), 0) }
        let shares = AccessibilitySummary.shares(of: values)
        switch macro {
        case .protein: return shares[0]
        case .carbs: return shares[1]
        case .fat: return shares[2]
        }
    }
}
