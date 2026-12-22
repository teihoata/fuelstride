import FuelstrideDesign
import SwiftUI

/// The two fills an energy tile can use: its energy's container colour, or paper for the shop.
enum EnergyTileStyle: String, CaseIterable, Sendable {
    case energy
    case paper
}

/// A square-ish tile filled with an energy's container colour: eyebrow, big value, one line and
/// one action, used in threes on Today. The shop tile uses the paper style.
struct EnergyTile: View {
    private let eyebrow: String
    private let value: String
    private let unit: String?
    private let line: String
    private let actionTitle: String
    private let energy: Energy?
    private let style: EnergyTileStyle
    private let footnote: String?
    private let secondaryTitle: String?
    private let onSecondary: (() -> Void)?
    private let isDone: Bool?
    private let isBusy: Bool
    private let action: () -> Void

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.energy) private var environmentEnergy

    init(
        _ eyebrow: String,
        value: String,
        unit: String? = nil,
        line: String,
        actionTitle: String,
        energy: Energy? = nil,
        style: EnergyTileStyle = .energy,
        footnote: String? = nil,
        secondaryTitle: String? = nil,
        onSecondary: (() -> Void)? = nil,
        isDone: Bool? = nil,
        isBusy: Bool = false,
        action: @escaping () -> Void
    ) {
        self.eyebrow = eyebrow
        self.value = value
        self.unit = unit
        self.line = line
        self.actionTitle = actionTitle
        self.energy = energy
        self.style = style
        self.footnote = footnote
        self.secondaryTitle = secondaryTitle
        self.onSecondary = onSecondary
        self.isDone = isDone
        self.isBusy = isBusy
        self.action = action
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            staticContent
            Spacer(minLength: GeneratedTokens.Spacing.md)
            actions
        }
        .padding(GeneratedTokens.Spacing.lg)
        .frame(minWidth: 152, maxWidth: .infinity, minHeight: 172, maxHeight: .infinity, alignment: .topLeading)
        .background(containerColor, in: ShapeScale.lg.roundedRectangle)
        .foregroundStyle(onContainerColor)
        .accessibilityElement(children: .contain)
    }

    private var actions: some View {
        HStack(spacing: GeneratedTokens.Spacing.xs) {
            SwiftUI.Button(action: action) {
                Text(actionTitle, role: .labelLarge, colorRole: nil)
                    .foregroundStyle(actionForeground)
                    .padding(.horizontal, GeneratedTokens.Spacing.md)
                    .frame(minHeight: 44)
                    .background(actionBackground, in: ShapeScale.full.roundedRectangle)
            }
            .buttonStyle(PressedButtonStyle())
            .accessibilityLabel(AccessibilityText.tileAction(eyebrow: eyebrow, action: actionTitle))
            if let secondaryTitle, let onSecondary {
                SwiftUI.Button(action: onSecondary) {
                    Text(secondaryTitle, role: .labelLarge, colorRole: nil)
                        .foregroundStyle(onContainerColor)
                        .padding(.horizontal, GeneratedTokens.Spacing.sm)
                        .frame(minWidth: 44, minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(PressedButtonStyle())
                .accessibilityLabel(AccessibilityText.tileAction(eyebrow: eyebrow, action: secondaryTitle))
            }
        }
        .disabled(isBusy)
    }

    private var staticContent: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            HStack(spacing: GeneratedTokens.Spacing.xs) {
                Text(eyebrow, role: .eyebrow, colorRole: nil)
                    .foregroundStyle(onContainerColor)
                Spacer(minLength: 0)
                if isBusy {
                    ProgressView()
                        .tint(onContainerColor)
                        .accessibilityLabel("Saving")
                }
            }
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(value, colorRole: nil, lineLimit: 1, minimumScaleFactor: 0.25)
                    .font(valueFont)
                    .foregroundStyle(onContainerColor)
                    .layoutPriority(1)
                if let unit {
                    Text(unit, role: .titleSmall, colorRole: nil)
                        .foregroundStyle(onContainerColor)
                        .fixedSize(horizontal: true, vertical: true)
                }
            }
            Text(line, role: .bodySmall, colorRole: nil)
                .foregroundStyle(onContainerColor)
                .fixedSize(horizontal: false, vertical: true)
            if let footnote {
                Text(footnote, role: .labelSmall, colorRole: nil)
                    .foregroundStyle(onContainerColor)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(AccessibilityText.tileSummary(
            eyebrow: eyebrow,
            value: value,
            unit: unit,
            line: [line, footnote].compactMap { $0 }.joined(separator: ", ")
        ))
        .overlay(alignment: .topTrailing) {
            if let isDone, !isBusy {
                ScallopBadge(
                    symbol: isDone ? .check : nil,
                    isFilled: isDone,
                    size: 32,
                    tileColors: (content: containerColor, fill: onContainerColor),
                    accessibilityLabel: "Today's workout"
                )
                .offset(x: 4, y: -6)
            }
        }
    }

    /// The big value: heavy and expanded, scaled with Dynamic Type.
    private var valueFont: Font {
        DesignFont.font(for: .headlineLarge, step: dynamicTypeSize.typeSizeStep, monospacedDigits: true)
            .weight(.heavy)
            .width(.expanded)
    }

    private var resolvedEnergy: Energy { energy ?? environmentEnergy }

    private var containerColor: Color {
        if style == .paper {
            return scheme.isDark ? scheme.paperSurface : scheme.color(.inverseSurface)
        }
        return scheme.containerColor(resolvedEnergy)
    }

    private var onContainerColor: Color {
        if style == .paper {
            return scheme.isDark ? scheme.paperOnSurface : scheme.color(.inverseOnSurface)
        }
        return scheme.onContainerColor(resolvedEnergy)
    }

    private var actionBackground: Color {
        guard style == .paper else { return onContainerColor }
        return scheme.isDark ? scheme.paperOnSurface : scheme.paperSurface
    }

    private var actionForeground: Color {
        guard style == .paper else { return containerColor }
        return scheme.isDark ? scheme.paperSurface : scheme.paperOnSurface
    }
}

/// One day of the weekly training load skyline.
struct LoadDay: Identifiable, Equatable, Sendable {
    let id: String
    let label: String
    let load: Double
    let isToday: Bool
    let isRest: Bool
    let isFuture: Bool
    /// What VoiceOver calls the day, when the visible letter is not enough.
    let spokenLabel: String

    init(
        id: String,
        label: String,
        load: Double,
        isToday: Bool = false,
        isRest: Bool = false,
        isFuture: Bool = false,
        spokenLabel: String? = nil
    ) {
        self.id = id
        self.label = label
        self.load = load
        self.isToday = isToday
        self.isRest = isRest
        self.isFuture = isFuture
        self.spokenLabel = spokenLabel ?? label
    }
}

/// The week as seven rounded bars of training load; today's bar in full Stride, past bars solid,
/// future bars outlined, a rest day as a Dusk dot. Tapping a bar selects the day.
struct LoadSkyline: View {
    private let days: [LoadDay]
    private let selectedID: String
    private let onSelect: (String) -> Void
    private let maxHeight: CGFloat

    @Environment(\.scheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isDesignFrozen) private var isFrozen
    @Environment(\.isOnFieldContent) private var isOnField

    @State private var appeared = false

    init(
        days: [LoadDay],
        selectedID: String,
        maxHeight: CGFloat = 130,
        onSelect: @escaping (String) -> Void
    ) {
        self.days = days
        self.selectedID = selectedID
        self.onSelect = onSelect
        self.maxHeight = maxHeight
    }

    var body: some View {
        HStack(alignment: .bottom, spacing: GeneratedTokens.Spacing.sm) {
            ForEach(days.indices, id: \.self) { index in
                bar(for: days[index], index: index)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onAppear { appeared = true }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(AccessibilityText.skylineLabel)
        .accessibilityValue(AccessibilityText.skylineValue(summaries))
    }

    private func bar(for day: LoadDay, index: Int) -> some View {
        let height = barHeight(for: day)
        let isSelected = day.id == selectedID
        return SwiftUI.Button {
            onSelect(day.id)
        } label: {
            VStack(spacing: GeneratedTokens.Spacing.xs) {
                dayLabel(day, isSelected: isSelected)
                if day.isRest {
                    Circle()
                        .fill(restColor)
                        .frame(width: 14, height: 14)
                        .padding(.bottom, GeneratedTokens.Spacing.sm)
                        .frame(height: maxHeight, alignment: .bottom)
                } else {
                    barShape(height: height, day: day)
                        // Wide bars that fill their column, narrowing only when the columns do.
                        .frame(maxWidth: 44)
                        .frame(height: height)
                        .frame(height: maxHeight, alignment: .bottom)
                        .scaleEffect(y: appeared || isFrozen || reduceMotion ? 1 : 0.001, anchor: .bottom)
                        .animation(barAnimation(index: index), value: appeared)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .bottom)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel(accessibilityLabel(for: day))
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    /// The selected day's letter sits in a filled pill, so selection does not rest on colour alone.
    private func dayLabel(_ day: LoadDay, isSelected: Bool) -> some View {
        Text(day.label, role: .labelSmall, lineLimit: 1, minimumScaleFactor: 0.5)
            .onFieldContent(isOnField && !isSelected)
            .foregroundStyle(isSelected ? selectedLetterColor : labelColor)
            .frame(minWidth: 24, minHeight: 24)
            .background {
                if isSelected {
                    Capsule().fill(accentColor)
                }
            }
    }

    private var selectedLetterColor: Color {
        isOnField ? Color(argb: scheme.argb(for: .stride)[0]) : scheme.onContainerColor(.stride)
    }

    @ViewBuilder
    private func barShape(height: CGFloat, day: LoadDay) -> some View {
        let shape = UnevenRoundedRectangle(
            topLeadingRadius: 20,
            bottomLeadingRadius: 2,
            bottomTrailingRadius: 2,
            topTrailingRadius: 20,
            style: .continuous
        )
        if day.isFuture {
            shape.stroke(accentColor, lineWidth: 2.5)
        } else if isOnField && !day.isToday {
            shape.fill(accentColor.opacity(0.6))
        } else {
            shape.fill(accentColor)
        }
    }

    private var accentColor: Color {
        if isOnField {
            return Color(argb: GeneratedTokens.Fields.stride.onField)
        }
        return scheme.containerColor(.stride)
    }

    /// A pale Dusk on a field, where the filled Dusk would sink into the green.
    private var restColor: Color {
        isOnField ? Scheme(seed: .brand, isDark: true).color(.secondary) : scheme.containerColor(.dusk)
    }

    private var labelColor: Color {
        isOnField ? Color(argb: GeneratedTokens.Fields.stride.onField) : scheme.color(.onSurfaceVariant)
    }

    private func barHeight(for day: LoadDay) -> CGFloat {
        guard !day.isRest else { return 0 }
        let peak = max(days.map { $0.isRest ? 0 : $0.load }.max() ?? 0, 1)
        let fraction = min(max(day.load / peak, 0), 1)
        return max(CGFloat(fraction) * maxHeight, 4)
    }

    private func barAnimation(index: Int) -> Animation? {
        if reduceMotion || isFrozen {
            return nil
        }
        return DesignMotion.spring(.spatialDefault).delay(Double(index) * 0.04)
    }

    private var summaries: [SkylineDaySummary] {
        days.map { SkylineDaySummary(label: $0.spokenLabel, load: $0.load, isRest: $0.isRest) }
    }

    private func accessibilityLabel(for day: LoadDay) -> String {
        AccessibilityText.skylineDay(SkylineDaySummary(label: day.spokenLabel, load: day.load, isRest: day.isRest))
    }
}
