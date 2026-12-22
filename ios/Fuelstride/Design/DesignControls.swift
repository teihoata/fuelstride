import FuelstrideDesign
import SwiftUI

/// A themed single-line text field using the system text field.
struct TextField: View {
    private let label: String
    @Binding private var text: String
    private let prompt: String?
    private let systemImage: FuelstrideSymbol?

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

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
                SwiftUI.TextField(
                    "",
                    text: $text,
                    prompt: prompt.map { SwiftUI.Text($0) }
                )
                .textFieldStyle(.plain)
                .font(fieldFont)
                .foregroundStyle(scheme.color(.onSurface))
                .tint(scheme.color(.primary))
                .accessibilityLabel(label)
            }
            .padding(.horizontal, GeneratedTokens.Spacing.md)
            .padding(.vertical, GeneratedTokens.Spacing.sm)
            .frame(minHeight: 44)
            .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.xs.roundedRectangle)
        }
    }

    private var fieldFont: Font {
        let style = TextRole.bodyLarge.style(at: dynamicTypeSize.typeSizeStep)
        return Font.system(size: style.size, weight: DesignFont.weight(style.weight))
    }
}

/// A themed system switch.
struct Switch: View {
    private let title: String
    @Binding private var isOn: Bool
    private let accessibilityText: String?

    @Environment(\.scheme) private var scheme

    init(_ title: String, isOn: Binding<Bool>, accessibilityLabel: String? = nil) {
        self.title = title
        self._isOn = isOn
        self.accessibilityText = accessibilityLabel
    }

    var body: some View {
        SwiftUI.Toggle(isOn: $isOn) {
            Text(title, role: .bodyLarge)
        }
        .toggleStyle(.switch)
        .tint(scheme.color(.primary))
        .frame(minHeight: 44)
        .modifier(OptionalAccessibilityLabel(label: accessibilityText))
        .fuelstrideSensoryFeedback(.selection, trigger: isOn)
    }
}

/// A themed system slider with a visible label and value.
struct Slider: View {
    private let label: String
    @Binding private var value: Double
    private let range: ClosedRange<Double>
    private let step: Double?

    @Environment(\.scheme) private var scheme

    init(_ label: String, value: Binding<Double>, in range: ClosedRange<Double>, step: Double? = nil) {
        self.label = label
        self._value = value
        self.range = range
        self.step = step
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            HStack {
                Text(label, role: .labelLarge, colorRole: .onSurfaceVariant)
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                Text(DesignFormat.number(value), role: .labelLarge, colorRole: .onSurface, monospacedDigits: true)
            }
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
}

/// A segmented picker using the system segmented control.
struct SegmentedControl<Option: Hashable>: View {
    private let options: [Option]
    @Binding private var selection: Option
    private let title: (Option) -> String
    private let accessibilityText: String?

    @Environment(\.scheme) private var scheme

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

/// A menu picker using the system menu style.
struct Picker<Option: Hashable>: View {
    private let label: String
    @Binding private var selection: Option
    private let options: [Option]
    private let optionTitle: (Option) -> String

    @Environment(\.scheme) private var scheme

    init(
        _ label: String,
        selection: Binding<Option>,
        options: [Option],
        title: @escaping (Option) -> String
    ) {
        self.label = label
        self._selection = selection
        self.options = options
        self.optionTitle = title
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(label, role: .labelLarge, colorRole: .onSurfaceVariant)
            SwiftUI.Picker(label, selection: $selection) {
                ForEach(options, id: \.self) { option in
                    SwiftUI.Text(optionTitle(option)).tag(option)
                }
            }
            .pickerStyle(.menu)
            .tint(scheme.color(.primary))
            .labelsHidden()
            .frame(minHeight: 44)
            .accessibilityLabel(label)
            .fuelstrideSensoryFeedback(.selection, trigger: selection)
        }
    }
}

/// A themed system date picker.
struct DatePicker: View {
    private let label: String
    @Binding private var selection: Date
    private let displayedComponents: DatePickerComponents

    @Environment(\.scheme) private var scheme

    init(
        _ label: String,
        selection: Binding<Date>,
        displayedComponents: DatePickerComponents = [.date]
    ) {
        self.label = label
        self._selection = selection
        self.displayedComponents = displayedComponents
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(label, role: .labelLarge, colorRole: .onSurfaceVariant)
            SwiftUI.DatePicker(label, selection: $selection, displayedComponents: displayedComponents)
                .labelsHidden()
                .tint(scheme.color(.primary))
                .frame(minHeight: 44)
                .accessibilityLabel(label)
                .fuelstrideSensoryFeedback(.selection, trigger: selection)
        }
    }
}

/// A themed system stepper.
struct Stepper: View {
    private let label: String
    @Binding private var value: Int
    private let range: ClosedRange<Int>
    private let step: Int

    @Environment(\.scheme) private var scheme

    init(_ label: String, value: Binding<Int>, in range: ClosedRange<Int>, step: Int = 1) {
        self.label = label
        self._value = value
        self.range = range
        self.step = step
    }

    var body: some View {
        SwiftUI.Stepper(value: $value, in: range, step: step) {
            Text(label, role: .bodyLarge)
        }
        .tint(scheme.color(.primary))
        .frame(minHeight: 44)
        .accessibilityLabel(label)
        .accessibilityValue("\(value)")
        .fuelstrideSensoryFeedback(.selection, trigger: value)
    }
}
