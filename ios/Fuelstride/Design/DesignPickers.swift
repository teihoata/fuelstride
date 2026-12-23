import Foundation
import FuelstrideDesign
import SwiftUI

/// A menu picker using the system menu style, with a static gallery rendering.
struct Picker<Option: Hashable>: View {
    private let label: String
    @Binding private var selection: Option
    private let options: [Option]
    private let optionTitle: (Option) -> String

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen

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
            if isFrozen {
                HStack {
                    Text(optionTitle(selection), role: .bodyLarge)
                    Spacer(minLength: GeneratedTokens.Spacing.sm)
                    Icon(.chevronDown, size: 16, colorRole: .onSurfaceVariant)
                }
                .padding(.horizontal, GeneratedTokens.Spacing.md)
                .frame(minHeight: 44)
                .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.xs.roundedRectangle)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(label)
                .accessibilityValue(optionTitle(selection))
            } else {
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
}

/// A themed system date picker, with a static gallery rendering.
struct DatePicker: View {
    private let label: String
    @Binding private var selection: Date
    private let displayedComponents: DatePickerComponents

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen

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
            if isFrozen {
                HStack {
                    Text(dateText, role: .bodyLarge, monospacedDigits: true)
                    Spacer(minLength: GeneratedTokens.Spacing.sm)
                    Icon(.calendar, size: 18, colorRole: .onSurfaceVariant)
                }
                .padding(.horizontal, GeneratedTokens.Spacing.md)
                .frame(minHeight: 44)
                .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.xs.roundedRectangle)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(label)
                .accessibilityValue(dateText)
            } else {
                SwiftUI.DatePicker(label, selection: $selection, displayedComponents: displayedComponents)
                    .labelsHidden()
                    .tint(scheme.color(.primary))
                    .frame(minHeight: 44)
                    .accessibilityLabel(label)
                    .fuelstrideSensoryFeedback(.selection, trigger: selection)
            }
        }
    }

    private var dateText: String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Pacific/Auckland") ?? .current
        let parts = calendar.dateComponents([.day, .month, .year], from: selection)
        let day = parts.day ?? 1
        let month = parts.month ?? 1
        let year = parts.year ?? 1970
        return String(format: "%02d/%02d/%04d", day, month, year)
    }
}

/// A themed system stepper, with a static gallery rendering.
struct Stepper: View {
    private let label: String
    @Binding private var value: Int
    private let range: ClosedRange<Int>
    private let step: Int
    private let valueText: String?
    private let spokenValue: String?

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    /// `valueText` shows the value with its unit beside the label, in the live control too, and
    /// `spokenValue` is what VoiceOver says for it.
    init(
        _ label: String,
        value: Binding<Int>,
        in range: ClosedRange<Int>,
        step: Int = 1,
        valueText: String? = nil,
        spokenValue: String? = nil
    ) {
        self.valueText = valueText
        self.spokenValue = spokenValue
        self.label = label
        self._value = value
        self.range = range
        self.step = step
    }

    var body: some View {
        if isFrozen {
            HStack {
                title
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                HStack(spacing: 0) {
                    Icon(.remove, size: 16, colorRole: .onSurface)
                        .frame(width: 44, height: 36)
                    if valueText == nil {
                        Text("\(value)", role: .bodyLarge, monospacedDigits: true)
                            .frame(minWidth: 36)
                    }
                    Icon(.add, size: 16, colorRole: .onSurface)
                        .frame(width: 44, height: 36)
                }
                .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.xs.roundedRectangle)
            }
            .frame(minHeight: 44)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(label)
            .accessibilityValue(spokenValue ?? valueText ?? "\(value)")
        } else {
            SwiftUI.Stepper(value: $value, in: range, step: step) {
                title
            }
            .tint(scheme.color(.primary))
            .frame(minHeight: 44)
            .accessibilityLabel(label)
            .accessibilityValue(spokenValue ?? valueText ?? "\(value)")
            .fuelstrideSensoryFeedback(.selection, trigger: value)
        }
    }

    /// The label, with the value beside it, or under it at the accessibility text sizes.
    @ViewBuilder
    private var title: some View {
        if let valueText {
            let layout = dynamicTypeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading))
                : AnyLayout(HStackLayout(spacing: GeneratedTokens.Spacing.sm))
            layout {
                Text(label, role: .bodyLarge)
                if !dynamicTypeSize.isAccessibilitySize {
                    Spacer(minLength: 0)
                }
                Text(valueText, role: .titleMedium, monospacedDigits: true)
            }
        } else {
            Text(label, role: .bodyLarge)
        }
    }
}
