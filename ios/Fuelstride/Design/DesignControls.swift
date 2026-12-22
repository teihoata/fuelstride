import Foundation
import FuelstrideDesign
import SwiftUI

/// A themed single-line text field using the system text field. Rendered gallery images use a
/// static text fallback because `ImageRenderer` cannot draw UIKit-backed controls.
struct TextField: View {
    private let label: String
    @Binding private var text: String
    private let prompt: String?
    private let systemImage: FuelstrideSymbol?

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.isDesignFrozen) private var isFrozen

    init(_ label: String, text: Binding<String>, prompt: String? = nil, systemImage: FuelstrideSymbol? = nil) {
        self.label = label
        self._text = text
        self.prompt = prompt
        self.systemImage = systemImage
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(label, role: .labelLarge, colorRole: .onSurfaceVariant)
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                if let systemImage {
                    Icon(systemImage, size: 18, colorRole: .onSurfaceVariant)
                }
                if isFrozen {
                    frozenText
                } else {
                    SwiftUI.TextField("", text: $text, prompt: prompt.map { SwiftUI.Text($0) })
                        .textFieldStyle(.plain)
                        .font(fieldFont)
                        .foregroundStyle(scheme.color(.onSurface))
                        .tint(scheme.color(.primary))
                        .accessibilityLabel(label)
                }
            }
            .padding(.horizontal, GeneratedTokens.Spacing.md)
            .padding(.vertical, GeneratedTokens.Spacing.sm)
            .frame(minHeight: 44)
            .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.xs.roundedRectangle)
        }
    }

    private var frozenText: some View {
        let shown = text.isEmpty ? (prompt ?? "") : text
        return SwiftUI.Text(shown)
            .font(fieldFont)
            .foregroundStyle(scheme.color(text.isEmpty ? .onSurfaceVariant : .onSurface))
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityLabel(label)
            .accessibilityValue(shown)
    }

    private var fieldFont: Font {
        let style = TextRole.bodyLarge.style(at: dynamicTypeSize.typeSizeStep)
        return Font.system(size: style.size, weight: DesignFont.weight(style.weight))
    }
}

/// A themed system switch. Rendered gallery images draw the switch with SwiftUI shapes.
struct Switch: View {
    private let title: String
    @Binding private var isOn: Bool
    private let accessibilityText: String?

    @Environment(\.scheme) private var scheme
    @Environment(\.energy) private var energy
    @Environment(\.isDesignFrozen) private var isFrozen

    init(_ title: String, isOn: Binding<Bool>, accessibilityLabel: String? = nil) {
        self.title = title
        self._isOn = isOn
        self.accessibilityText = accessibilityLabel
    }

    var body: some View {
        Group {
            if isFrozen {
                HStack {
                    Text(title, role: .bodyLarge)
                    Spacer(minLength: GeneratedTokens.Spacing.sm)
                    frozenToggle
                }
                .frame(minHeight: 44)
                .modifier(OptionalAccessibilityLabel(label: accessibilityText))
            } else {
                SwiftUI.Toggle(isOn: $isOn) {
                    Text(title, role: .bodyLarge)
                }
                .toggleStyle(.switch)
                .tint(scheme.containerColor(energy))
                .frame(minHeight: 44)
                .modifier(OptionalAccessibilityLabel(label: accessibilityText))
                .fuelstrideSensoryFeedback(.selection, trigger: isOn)
            }
        }
    }

    private var frozenToggle: some View {
        ZStack(alignment: isOn ? .trailing : .leading) {
            Capsule()
                .fill(isOn ? scheme.containerColor(energy) : scheme.color(.surfaceContainerHighest))
            Capsule()
                .stroke(scheme.color(.outlineVariant), lineWidth: isOn ? 0 : 1)
            Circle()
                .fill(scheme.color(.onPrimary))
                .padding(2)
                .shadow(color: .black.opacity(0.18), radius: 1, y: 1)
        }
        .frame(width: 51, height: 31)
        .accessibilityHidden(true)
    }
}

/// A themed system slider. Rendered gallery images draw a static track and thumb.
struct Slider: View {
    private let label: String
    @Binding private var value: Double
    private let range: ClosedRange<Double>
    private let step: Double?

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen

    init(_ label: String, value: Binding<Double>, in range: ClosedRange<Double>, step: Double? = nil) {
        self.label = label
        self._value = value
        self.range = range
        self.step = step
    }

    var body: some View {
        if isFrozen {
            frozenSlider
        } else {
            liveSlider
        }
    }

    private var liveSlider: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            sliderHeader
            Group {
                if let step {
                    SwiftUI.Slider(value: $value, in: range, step: step)
                } else {
                    SwiftUI.Slider(value: $value, in: range)
                }
            }
            .tint(scheme.color(.primary))
            .frame(minHeight: 44)
            .accessibilityLabel(label)
            .accessibilityValue(DesignFormat.number(value))
        }
    }

    private var frozenSlider: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            sliderHeader
            GeometryReader { geometry in
                let width = geometry.size.width
                let fraction = fraction
                let thumbCenter = max(14, min(width - 14, width * fraction))
                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(scheme.color(.surfaceContainerHighest))
                        .frame(height: 4)
                    Capsule()
                        .fill(scheme.color(.primary))
                        .frame(width: max(0, thumbCenter), height: 4)
                    Circle()
                        .fill(scheme.color(.primary))
                        .frame(width: 28, height: 28)
                        .offset(x: thumbCenter - 14)
                }
                .frame(height: 28)
                .frame(maxHeight: .infinity)
            }
            .frame(height: 44)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityValue(DesignFormat.number(value))
    }

    private var sliderHeader: some View {
        HStack {
            Text(label, role: .labelLarge, colorRole: .onSurfaceVariant)
            Spacer(minLength: GeneratedTokens.Spacing.sm)
            Text(DesignFormat.number(value), role: .labelLarge, colorRole: .onSurface, monospacedDigits: true)
        }
    }

    private var fraction: Double {
        let span = range.upperBound - range.lowerBound
        guard span > 0 else { return 0 }
        return min(max((value - range.lowerBound) / span, 0), 1)
    }
}

/// A segmented picker using the system segmented control, with a static gallery rendering.
struct SegmentedControl<Option: Hashable>: View {
    private let options: [Option]
    @Binding private var selection: Option
    private let title: (Option) -> String
    private let accessibilityText: String?

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen

    init(
        options: [Option],
        selection: Binding<Option>,
        accessibilityLabel: String? = nil,
        title: @escaping (Option) -> String
    ) {
        self.options = options
        self._selection = selection
        self.accessibilityText = accessibilityLabel
        self.title = title
    }

    var body: some View {
        Group {
            if isFrozen {
                HStack(spacing: 0) {
                    ForEach(options, id: \.self) { option in
                        Text(title(option), role: .labelLarge)
                            .foregroundStyle(
                                selection == option
                                    ? scheme.color(.onSurface)
                                    : scheme.color(.onSurfaceVariant)
                            )
                            .frame(maxWidth: .infinity, minHeight: 36)
                            .background(
                                selection == option ? scheme.color(.surfaceContainerLowest) : Color.clear,
                                in: ShapeScale.xs.roundedRectangle
                            )
                            .padding(2)
                    }
                }
                .padding(2)
                .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.xs.roundedRectangle)
                .frame(minHeight: 44)
            } else {
                SwiftUI.Picker("", selection: $selection) {
                    ForEach(options, id: \.self) { option in
                        SwiftUI.Text(title(option)).tag(option)
                    }
                }
                .pickerStyle(.segmented)
                .tint(scheme.color(.primary))
                .frame(minHeight: 44)
                .modifier(OptionalAccessibilityLabel(label: accessibilityText))
                .fuelstrideSensoryFeedback(.selection, trigger: selection)
            }
        }
        .modifier(OptionalAccessibilityLabel(label: isFrozen ? accessibilityText : nil))
    }
}
