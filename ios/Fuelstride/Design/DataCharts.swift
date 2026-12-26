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
    /// Its place on the time axis, for series with missing days; points are side by side without one.
    let position: Int?

    init(id: String? = nil, label: String, value: Double, position: Int? = nil) {
        self.id = id ?? label
        self.label = label
        self.value = value
        self.position = position
    }
}

/// A run of points with no day missing between them.
private struct TrendSegment: Identifiable {
    let id: Int
    var points: [(position: Int, point: TrendPoint)]
}

/// A line chart of values over time, scaled from its lowest to its highest value, with both ends
/// of the time axis written under it and a text accessibility summary. Missing days are gaps.
struct TrendChart<Controls: View>: View {
    private let title: String
    private let points: [TrendPoint]
    private let unit: String?
    private let colorRole: ColorRole
    private let summaryOverride: String?
    private let span: Int?
    private let dates: (first: String, last: String)?
    private let emptyMessage: String
    private let formatValue: ((Double) -> String)?
    private let controls: Controls

    @Environment(\.scheme) private var scheme

    init(
        _ title: String,
        points: [TrendPoint],
        unit: String? = nil,
        colorRole: ColorRole = .primary,
        accessibilitySummary: String? = nil,
        span: Int? = nil,
        dates: (first: String, last: String)? = nil,
        emptyMessage: String = "No data yet.",
        formatValue: ((Double) -> String)? = nil,
        @ViewBuilder controls: () -> Controls
    ) {
        self.title = title
        self.points = points
        self.unit = unit
        self.colorRole = colorRole
        self.summaryOverride = accessibilitySummary
        self.span = span
        self.dates = dates
        self.emptyMessage = emptyMessage
        self.formatValue = formatValue
        self.controls = controls()
    }

    var body: some View {
        Surface(level: .low, shape: .lg, padding: GeneratedTokens.Spacing.cardPadding) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                Text(title, role: .titleMedium)
                    .accessibilityHidden(true)
                controls
                reading
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(title)
                    .accessibilityValue(spokenValue)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .contain)
    }

    @ViewBuilder
    private var reading: some View {
        if points.isEmpty {
            Text(emptyMessage, role: .bodyMedium, colorRole: .onSurfaceVariant)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text("High \(valueText(range.high))", role: .eyebrow, colorRole: .onSurfaceVariant)
                chart
                Text("Low \(valueText(range.low))", role: .eyebrow, colorRole: .onSurfaceVariant)
                dateRow
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var spokenValue: String {
        if points.isEmpty { return emptyMessage }
        return summaryOverride ?? AccessibilitySummary.trend(values: points.map(\.value), unit: unit)
    }

    private var dateRow: some View {
        let first = dates?.first ?? points.first?.label ?? ""
        let last = dates?.last ?? points.last?.label ?? ""
        return ViewThatFits(in: .horizontal) {
            HStack {
                dateText(first)
                Spacer(minLength: GeneratedTokens.Spacing.md)
                dateText(last)
            }
            VStack(alignment: .leading) {
                dateText(first)
                dateText("to \(last)")
            }
        }
    }

    private func dateText(_ value: String) -> some View {
        Text(value, role: .labelMedium, colorRole: .onSurfaceVariant, monospacedDigits: true)
    }

    private var accent: Color {
        scheme.color(colorRole)
    }

    private var segments: [TrendSegment] {
        var result: [TrendSegment] = []
        for (index, point) in points.enumerated() {
            let position = point.position ?? index
            if let last = result.last?.points.last, position == last.position + 1 {
                result[result.count - 1].points.append((position, point))
            } else {
                result.append(TrendSegment(id: result.count, points: [(position, point)]))
            }
        }
        return result
    }

    /// The plotted values run from the lowest to the highest; equal values sit in the middle.
    private var domain: ClosedRange<Double> {
        let (low, high) = range
        guard low < high else {
            let pad = max(abs(low) * 0.05, 1)
            return (low - pad)...(low + pad)
        }
        return low...high
    }

    private var chart: some View {
        let surface = scheme.color(.surface)
        let domain = domain
        let positions = max((span ?? points.count) - 1, 1)
        return Chart {
            ForEach(segments) { segment in
                ForEach(segment.points, id: \.position) { item in
                    AreaMark(
                        x: .value("Day", item.position),
                        yStart: .value("Base", domain.lowerBound),
                        yEnd: .value("Value", item.point.value),
                        series: .value("Run", segment.id)
                    )
                    .interpolationMethod(.monotone)
                    .foregroundStyle(
                        LinearGradient(
                            colors: [accent.opacity(0.38), surface.opacity(0)],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                    LineMark(
                        x: .value("Day", item.position),
                        y: .value("Value", item.point.value),
                        series: .value("Run", segment.id)
                    )
                    .interpolationMethod(.monotone)
                    .lineStyle(StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
                    .foregroundStyle(accent)
                }
                // A day on its own has no line to be part of.
                if segment.points.count == 1, let only = segment.points.first {
                    PointMark(x: .value("Day", only.position), y: .value("Value", only.point.value))
                        .symbolSize(50)
                        .foregroundStyle(accent)
                }
            }
            if let latest = segments.last?.points.last {
                dot(latest, size: 340, color: accent.opacity(0.22))
                dot(latest, size: 110, color: accent)
                dot(latest, size: 28, color: surface)
            }
        }
        .chartXScale(domain: 0...positions, range: .plotDimension(padding: 12))
        .chartYScale(domain: domain, range: .plotDimension(padding: 12))
        .chartXAxis(.hidden)
        .chartYAxis(.hidden)
        .frame(height: 140)
        .accessibilityHidden(true)
    }

    private func dot(
        _ item: (position: Int, point: TrendPoint),
        size: CGFloat,
        color: Color
    ) -> some ChartContent {
        PointMark(x: .value("Day", item.position), y: .value("Value", item.point.value))
            .symbolSize(size)
            .foregroundStyle(color)
    }

    private var range: (low: Double, high: Double) {
        let values = points.map(\.value)
        return (values.min() ?? 0, values.max() ?? 0)
    }

    private func valueText(_ value: Double) -> String {
        if let formatValue { return formatValue(value) }
        let suffix = unit.map { " \($0)" } ?? ""
        return "\(DesignFormat.number(value))\(suffix)"
    }
}

extension TrendChart where Controls == EmptyView {
    init(
        _ title: String,
        points: [TrendPoint],
        unit: String? = nil,
        colorRole: ColorRole = .primary,
        accessibilitySummary: String? = nil,
        emptyMessage: String = "No data yet."
    ) {
        self.init(
            title,
            points: points,
            unit: unit,
            colorRole: colorRole,
            accessibilitySummary: accessibilitySummary,
            emptyMessage: emptyMessage
        ) {
            EmptyView()
        }
    }
}
