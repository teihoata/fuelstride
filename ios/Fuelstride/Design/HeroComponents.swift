import FuelstrideDesign
import SwiftUI

/// The 12-lobed scallop "cookie" shape from the generated token.
struct ScallopShape: Shape {
    var lobes: Int = ScallopGeometry.defaultLobes
    var depth: Double = ScallopGeometry.defaultDepth

    func path(in rect: CGRect) -> Path {
        let points = ScallopGeometry.points(lobes: lobes, depth: depth)
        var path = Path()
        guard let first = points.first else { return path }
        path.move(to: CGPoint(x: rect.minX + first.unitX * rect.width, y: rect.minY + first.unitY * rect.height))
        for point in points.dropFirst() {
            path.addLine(to: CGPoint(x: rect.minX + point.unitX * rect.width, y: rect.minY + point.unitY * rect.height))
        }
        path.closeSubpath()
        return path
    }
}

/// The spoken headline in the statement style, at most three lines.
struct Statement: View {
    private let text: String
    private let colorRole: ColorRole?

    @Environment(\.scheme) private var scheme
    @Environment(\.isOnFieldContent) private var isOnField

    init(_ text: String, colorRole: ColorRole? = nil) {
        self.text = text
        self.colorRole = colorRole
    }

    var body: some View {
        let lines = Statements.statementLines(text)
        let display = lines.joined(separator: "\n")
        Text(
            display,
            role: .statement,
            colorRole: colorRole,
            lineLimit: min(max(lines.count, 1), 3),
            minimumScaleFactor: 0.5
        )
        .foregroundStyle(scheme.inkColor(colorRole, onField: isOnField && colorRole == nil))
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityAddTraits(.isHeader)
    }
}

/// A number whose digits roll to a new value, from `docs/DESIGN_LANGUAGE.md` §8.
struct RollingNumber: View {
    private let value: Double
    private let format: (Double) -> String
    private let role: TextRole
    private let colorRole: ColorRole?

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isDesignFrozen) private var isFrozen
    @Environment(\.isOnFieldContent) private var isOnField

    @State private var fromText = "0"
    @State private var animationStart = Date()
    @State private var isRolling = false
    @State private var rollGeneration = 0
    @State private var hasArrived = false

    private let settleToken = MotionRole.spatialDefault.token

    init(
        value: Double,
        format: @escaping (Double) -> String = { DesignFormat.number($0) },
        role: TextRole = .hero,
        colorRole: ColorRole? = nil
    ) {
        self.value = value
        self.format = format
        self.role = role
        self.colorRole = colorRole
    }

    var body: some View {
        let settled = format(value)
        Group {
            if isFrozen || reduceMotion || !isRolling {
                settledView(settled)
            } else {
                rollingView(settled)
            }
        }
        .onAppear {
            // Arrive: roll up from zero the first time only.
            guard !hasArrived, !isFrozen, !reduceMotion else { return }
            hasArrived = true
            startRoll(from: format(0))
        }
        .onChange(of: settled) { oldValue, _ in
            startRoll(from: oldValue)
        }
        .animation(reduceMotion && !isFrozen ? DesignMotion.crossfade : nil, value: settled)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(settled)
    }

    private func rollingView(_ settled: String) -> some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60.0, paused: !isRolling)) { timeline in
            let elapsed = timeline.date.timeIntervalSince(animationStart)
            RollingDigits(
                from: fromText,
                to: settled,
                progress: settleToken.progress(at: elapsed),
                role: role,
                color: scheme.inkColor(colorRole, onField: isOnField && colorRole == nil)
            )
        }
    }

    private func startRoll(from old: String) {
        fromText = old
        animationStart = Date()
        isRolling = true
        rollGeneration += 1
        let generation = rollGeneration
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(650))
            if rollGeneration == generation {
                isRolling = false
            }
        }
    }

    private func settledView(_ settled: String) -> some View {
        StyledNumberText(
            text: settled,
            role: role,
            color: scheme.inkColor(colorRole, onField: isOnField && colorRole == nil)
        )
    }
}

/// One column set of rolling digits at a 0...1 progress.
private struct RollingDigits: View {
    let from: String
    let to: String
    let progress: Double
    let role: TextRole
    let color: Color

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        let plan = RollingNumbers.plan(from: from, to: to)
        let lineHeight = role.style(at: dynamicTypeSize.typeSizeStep).lineHeight
        HStack(spacing: 0) {
            ForEach(plan.columns.indices, id: \.self) { index in
                columnView(plan.columns[index], lineHeight: lineHeight)
            }
        }
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private func columnView(_ column: RollingNumberPlan.Column, lineHeight: CGFloat) -> some View {
        if column.changes {
            ZStack {
                if let old = column.from {
                    StyledNumberText(text: String(old), role: role, color: color)
                        .offset(y: -CGFloat(progress) * lineHeight)
                }
                StyledNumberText(text: String(column.to), role: role, color: color)
                    .offset(y: (1 - CGFloat(progress)) * lineHeight)
            }
            .frame(height: lineHeight * 1.15)
            .clipped()
        } else {
            StyledNumberText(text: String(column.to), role: role, color: color)
                .opacity(column.to == " " ? 0 : 1)
        }
    }
}

/// A number in a design-system style with tabular figures.
struct StyledNumberText: View {
    let text: String
    let role: TextRole
    let color: Color

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        let style = role.style(at: dynamicTypeSize.typeSizeStep)
        SwiftUI.Text(verbatim: text)
            .font(DesignFont.font(for: role, step: dynamicTypeSize.typeSizeStep, monospacedDigits: true))
            .tracking(style.letterSpacing)
            .lineLimit(1)
            .minimumScaleFactor(0.05)
            .allowsTightening(true)
            .foregroundStyle(color)
    }
}

/// A number in `hero` or `heroSmall` with its unit and an eyebrow, rolling up on arrive.
struct HeroNumber: View {
    private let eyebrow: String?
    private let value: Double
    private let format: (Double) -> String
    private let unit: String?
    private let role: TextRole
    private let colorRole: ColorRole?
    private let alignment: HorizontalAlignment

    @Environment(\.scheme) private var scheme
    @Environment(\.isOnFieldContent) private var isOnField

    init(
        eyebrow: String? = nil,
        value: Double,
        format: @escaping (Double) -> String = { DesignFormat.number($0) },
        unit: String? = nil,
        role: TextRole = .hero,
        colorRole: ColorRole? = nil,
        alignment: HorizontalAlignment = .leading
    ) {
        self.alignment = alignment
        self.eyebrow = eyebrow
        self.value = value
        self.format = format
        self.unit = unit
        self.role = role
        self.colorRole = colorRole
    }

    var body: some View {
        VStack(alignment: alignment, spacing: 2) {
            if let eyebrow {
                Text(eyebrow, role: .eyebrow, colorRole: onFieldRole)
                    .foregroundStyle(scheme.inkColor(colorRole, onField: isOnField && colorRole == nil))
            }
            HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.xs) {
                RollingNumber(value: value, format: format, role: role, colorRole: colorRole)
                    .layoutPriority(1)
                if let unit {
                    Text(unit, role: .titleMedium, colorRole: onFieldRole)
                        .foregroundStyle(scheme.inkColor(colorRole, onField: isOnField && colorRole == nil))
                        .fixedSize(horizontal: true, vertical: true)
                }
            }
            // The number shrinks to fit its width only, never a short height.
            .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
    }

    private var onFieldRole: ColorRole? {
        isOnField && colorRole == nil ? nil : colorRole
    }

    private var accessibilityText: String {
        AccessibilityText.heroNumber(eyebrow: eyebrow, value: format(value), unit: unit)
    }
}

/// A 270-degree arc gauge that sweeps to a value, with a hero number in the middle.
struct ArcGauge: View {
    private let progress: Double
    private let value: Double
    private let label: String
    private let format: (Double) -> String
    private let unit: String?
    private let colorRole: ColorRole?
    private let onField: Bool
    private let size: CGFloat

    @Environment(\.scheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isDesignFrozen) private var isFrozen

    @State private var revealed = false

    init(
        progress: Double,
        value: Double,
        label: String,
        format: @escaping (Double) -> String = { DesignFormat.number($0) },
        unit: String? = nil,
        colorRole: ColorRole? = nil,
        onField: Bool = false,
        size: CGFloat = 240
    ) {
        self.progress = progress
        self.value = value
        self.label = label
        self.format = format
        self.unit = unit
        self.colorRole = colorRole
        self.onField = onField
        self.size = size
    }

    var body: some View {
        let clamped = min(max(progress, 0), 1)
        let shown = revealed || isFrozen || reduceMotion ? clamped : 0
        ZStack {
            Circle()
                .trim(from: 0, to: 0.75)
                .stroke(trackColor, style: StrokeStyle(lineWidth: 16, lineCap: .round))
                .rotationEffect(.degrees(135))
            Circle()
                .trim(from: 0, to: 0.75 * CGFloat(shown))
                .stroke(accentColor, style: StrokeStyle(lineWidth: 16, lineCap: .round))
                .rotationEffect(.degrees(135))
            VStack(spacing: GeneratedTokens.Spacing.xs) {
                RollingNumber(value: value, format: format, role: .hero, colorRole: colorRole)
                Text(label, role: .eyebrow, colorRole: colorRole, lineLimit: 1, minimumScaleFactor: 0.5)
                    .multilineTextAlignment(.center)
            }
            .multilineTextAlignment(.center)
            .environment(\.isOnFieldContent, onField)
            .foregroundStyle(scheme.inkColor(colorRole, onField: onField))
            .padding(.horizontal, 28)
        }
        .frame(width: size, height: size)
        .animation(gaugeAnimation, value: shown)
        .onAppear { revealed = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(AccessibilityText.gaugeLabel(label))
        .accessibilityValue(
            AccessibilityText.gaugeValue(value: format(value), unit: unit, progress: clamped)
        )
    }

    private var gaugeAnimation: Animation? {
        if isFrozen {
            return nil
        }
        return reduceMotion ? DesignMotion.crossfade : DesignMotion.spring(.spatialDefault)
    }

    private var accentColor: Color {
        if let colorRole {
            return scheme.color(colorRole)
        }
        if onField {
            return Color(argb: GeneratedTokens.Fields.stride.onField)
        }
        return scheme.accentColor(.stride)
    }

    private var trackColor: Color {
        if onField {
            return Color(argb: GeneratedTokens.Fields.stride.onField).opacity(0.28)
        }
        return scheme.color(.onSurface).opacity(0.25)
    }
}
