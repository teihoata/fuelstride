import Charts
import FuelstrideDesign
import SwiftUI

/// A metric at a glance: title, value with optional unit, caption and icon.
struct MetricTile: View {
    private let title: String
    private let value: String
    private let unit: String?
    private let caption: String?
    private let systemImage: FuelstrideSymbol?
    private let colorRole: ColorRole

    @Environment(\.scheme) private var scheme

    init(
        _ title: String,
        value: String,
        unit: String? = nil,
        caption: String? = nil,
        systemImage: FuelstrideSymbol? = nil,
        colorRole: ColorRole = .primary
    ) {
        self.title = title
        self.value = value
        self.unit = unit
        self.caption = caption
        self.systemImage = systemImage
        self.colorRole = colorRole
    }

    var body: some View {
        Surface(level: .low, shape: .lg, padding: GeneratedTokens.Spacing.cardPadding) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                HStack(spacing: GeneratedTokens.Spacing.xs) {
                    if let systemImage {
                        Icon(systemImage, size: 16, colorRole: colorRole)
                    }
                    Text(title, role: .labelLarge, colorRole: .onSurfaceVariant)
                }
                HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.xs) {
                    Text(value, role: .headlineMedium, colorRole: .onSurface, monospacedDigits: true)
                    if let unit {
                        Text(unit, role: .labelLarge, colorRole: .onSurfaceVariant)
                    }
                }
                if let caption {
                    Text(caption, role: .bodySmall, colorRole: .onSurfaceVariant)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityValue([value, unit, caption].compactMap { $0 }.joined(separator: " "))
    }
}

/// A circular progress ring with an accessible label and percentage value.
struct Ring: View {
    private let progress: Double
    private let size: CGFloat
    private let lineWidth: CGFloat
    private let colorRole: ColorRole
    private let labelText: String
    private let centerText: String?

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(
        progress: Double,
        label: String,
        centerText: String? = nil,
        size: CGFloat = 96,
        lineWidth: CGFloat = 12,
        colorRole: ColorRole = .primary
    ) {
        self.progress = progress
        self.labelText = label
        self.centerText = centerText
        self.size = size
        self.lineWidth = lineWidth
        self.colorRole = colorRole
    }

    var body: some View {
        ZStack {
            Circle()
                .stroke(scheme.color(.surfaceContainerHighest), lineWidth: lineWidth * scale)
            Circle()
                .trim(from: 0, to: CGFloat(min(max(progress, 0), 1)))
                .stroke(
                    scheme.color(colorRole),
                    style: StrokeStyle(lineWidth: lineWidth * scale, lineCap: .round)
                )
                .rotationEffect(.degrees(-90))
            if let centerText {
                Text(centerText, role: .titleMedium, colorRole: .onSurface, monospacedDigits: true)
            }
        }
        .frame(width: size * scale, height: size * scale)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(labelText)
        .accessibilityValue(AccessibilitySummary.percent(progress))
    }

    private var scale: CGFloat {
        CGFloat(dynamicTypeSize.typeSizeStep.scale)
    }
}

/// One labelled point on a trend chart.
struct TrendPoint: Identifiable, Equatable, Sendable {
    let id: String
    let label: String
    let value: Double

    init(id: String? = nil, label: String, value: Double) {
        self.id = id ?? label
        self.label = label
        self.value = value
    }
}

/// A line chart of values over named points, with a visible range and a text accessibility summary.
struct TrendChart: View {
    private let title: String
    private let points: [TrendPoint]
    private let unit: String?
    private let colorRole: ColorRole
    private let summaryOverride: String?

    @Environment(\.scheme) private var scheme

    init(
        _ title: String,
        points: [TrendPoint],
        unit: String? = nil,
        colorRole: ColorRole = .primary,
        accessibilitySummary: String? = nil
    ) {
        self.title = title
        self.points = points
        self.unit = unit
        self.colorRole = colorRole
        self.summaryOverride = accessibilitySummary
    }

    var body: some View {
        Surface(level: .low, shape: .lg, padding: GeneratedTokens.Spacing.cardPadding) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                Text(title, role: .titleMedium)
                if points.isEmpty {
                    Text("No data yet.", role: .bodyMedium, colorRole: .onSurfaceVariant)
                } else {
                    chart
                    VStack(alignment: .leading, spacing: 2) {
                        if let first = points.first, let last = points.last {
                            Text("\(first.label) to \(last.label)", role: .labelSmall, colorRole: .onSurfaceVariant)
                        }
                        Text(rangeText, role: .labelSmall, colorRole: .onSurfaceVariant, monospacedDigits: true)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityValue(summaryOverride ?? AccessibilitySummary.trend(values: points.map(\.value), unit: unit))
    }

    private var chart: some View {
        Chart(points) { point in
            LineMark(
                x: .value("Day", point.label),
                y: .value("Value", point.value)
            )
            .foregroundStyle(scheme.color(colorRole))
            PointMark(
                x: .value("Day", point.label),
                y: .value("Value", point.value)
            )
            .foregroundStyle(scheme.color(colorRole))
        }
        .chartXAxis(.hidden)
        .chartYAxis(.hidden)
        .frame(height: 140)
        .accessibilityHidden(true)
    }

    private var rangeText: String {
        guard let high = points.map(\.value).max(), let low = points.map(\.value).min() else {
            return ""
        }
        let suffix = unit.map { " \($0)" } ?? ""
        return "High \(DesignFormat.number(high))\(suffix) · Low \(DesignFormat.number(low))\(suffix)"
    }
}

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
                GeometryReader { geometry in
                    HStack(spacing: 0) {
                        ForEach(HeartRateZone.allCases, id: \.rawValue) { zone in
                            Rectangle()
                                .fill(scheme.dataColor(zone.color))
                                .frame(width: geometry.size.width * CGFloat(share(for: zone)), height: 12)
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
        .accessibilityLabel(title)
        .accessibilityValue(AccessibilitySummary.zones(values: paddedValues))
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
