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
                        .overlay(alignment: .topLeading) {
                            Text("High \(valueText(range.high))", role: .eyebrow, colorRole: .onSurfaceVariant)
                        }
                        .overlay(alignment: .bottomLeading) {
                            Text("Low \(valueText(range.low))", role: .eyebrow, colorRole: .onSurfaceVariant)
                        }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityValue(summaryOverride ?? AccessibilitySummary.trend(values: points.map(\.value), unit: unit))
    }

    private var accent: Color {
        scheme.color(colorRole)
    }

    private var chart: some View {
        let surface = scheme.color(.surface)
        return Chart {
            ForEach(points) { point in
                AreaMark(
                    x: .value("Day", point.label),
                    y: .value("Value", point.value)
                )
                .interpolationMethod(.catmullRom)
                .foregroundStyle(
                    LinearGradient(
                        colors: [accent.opacity(0.38), surface.opacity(0)],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                )
                LineMark(
                    x: .value("Day", point.label),
                    y: .value("Value", point.value)
                )
                .interpolationMethod(.catmullRom)
                .lineStyle(StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
                .foregroundStyle(accent)
            }
            if let latest = points.last {
                PointMark(
                    x: .value("Day", latest.label),
                    y: .value("Value", latest.value)
                )
                .symbolSize(340)
                .foregroundStyle(accent.opacity(0.22))
                PointMark(
                    x: .value("Day", latest.label),
                    y: .value("Value", latest.value)
                )
                .symbolSize(110)
                .foregroundStyle(accent)
                PointMark(
                    x: .value("Day", latest.label),
                    y: .value("Value", latest.value)
                )
                .symbolSize(28)
                .foregroundStyle(surface)
            }
        }
        .chartXAxis(.hidden)
        .chartYAxis(.hidden)
        .frame(height: 140)
        .accessibilityHidden(true)
    }

    private var range: (low: Double, high: Double) {
        let values = points.map(\.value)
        return (values.min() ?? 0, values.max() ?? 0)
    }

    private func valueText(_ value: Double) -> String {
        let suffix = unit.map { " \($0)" } ?? ""
        return "\(DesignFormat.number(value))\(suffix)"
    }
}
