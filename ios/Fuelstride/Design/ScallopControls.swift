import FuelstrideDesign
import SwiftUI

/// A progress line of scallops: one per step, filled up to the current one, which is larger. It
/// sits on glass, so it uses the energy's container colour and an outline for steps to come.
struct ScallopProgress: View {
    private let current: Int
    private let total: Int
    private let label: String

    @Environment(\.scheme) private var scheme
    @Environment(\.energy) private var energy

    init(current: Int, total: Int, label: String) {
        self.current = current
        self.total = total
        self.label = label
    }

    var body: some View {
        HStack(spacing: GeneratedTokens.Spacing.xs) {
            ForEach(1...max(total, 1), id: \.self) { step in
                ScallopShape()
                    .fill(step <= current ? scheme.containerColor(energy) : Color.clear)
                    .overlay {
                        if step > current {
                            ScallopShape().stroke(scheme.color(.outline), lineWidth: 1.5)
                        }
                    }
                    .frame(width: step == current ? 22 : 14, height: step == current ? 22 : 14)
            }
        }
        .frame(minHeight: 44)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityValue(HeroSummary.step(current, of: total))
    }
}

/// A row of numbered scallops to pick a small whole number, such as days per week.
struct ScallopPicker: View {
    private let label: String
    @Binding private var value: Int
    private let range: ClosedRange<Int>

    @Environment(\.scheme) private var scheme
    @Environment(\.energy) private var energy

    init(_ label: String, value: Binding<Int>, in range: ClosedRange<Int>) {
        self.label = label
        self._value = value
        self.range = range
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("\(label): \(value)", role: .titleMedium)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 44), spacing: GeneratedTokens.Spacing.xs)]) {
                ForEach(Array(range), id: \.self) { option in
                    SwiftUI.Button {
                        value = option
                    } label: {
                        Text("\(option)", role: .titleMedium, lineLimit: 1, minimumScaleFactor: 0.4)
                            .foregroundStyle(
                                option == value ? scheme.onContainerColor(energy) : scheme.color(.onSurface)
                            )
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .aspectRatio(1, contentMode: .fit)
                            .background(
                                option == value
                                    ? scheme.containerColor(energy)
                                    : scheme.color(.surfaceContainerHighest),
                                in: ScallopShape()
                            )
                    }
                    .buttonStyle(PressedButtonStyle())
                    .accessibilityLabel("\(label): \(option)")
                    .accessibilityAddTraits(option == value ? .isSelected : [])
                }
            }
        }
        .fuelstrideSensoryFeedback(.selection, trigger: value)
        .accessibilityElement(children: .contain)
    }
}

/// A live swatch of one seed colour as a scallop, with its name underneath. The selected one is
/// ringed and ticked, so it does not rely on colour.
struct SeedSwatch: View {
    private let title: String
    private let seed: GeneratedTokens.Seed
    private let isSelected: Bool
    private let action: () -> Void

    @Environment(\.scheme) private var scheme

    init(_ title: String, seed: GeneratedTokens.Seed, isSelected: Bool, action: @escaping () -> Void) {
        self.title = title
        self.seed = seed
        self.isSelected = isSelected
        self.action = action
    }

    var body: some View {
        let swatch = Scheme(seed: seed, isDark: scheme.isDark)
        SwiftUI.Button(action: action) {
            VStack(spacing: GeneratedTokens.Spacing.xs) {
                ZStack {
                    ScallopShape().fill(swatch.color(.primaryContainer))
                    if isSelected {
                        ScallopShape().stroke(scheme.color(.onSurface), lineWidth: 3)
                        Icon(.check, size: 22)
                            .foregroundStyle(swatch.color(.onPrimaryContainer))
                    }
                }
                .frame(width: 56, height: 56)
                Text(title, role: .labelLarge, lineLimit: 1, minimumScaleFactor: 0.5)
            }
            .frame(maxWidth: .infinity, minHeight: 44)
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel(title)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

/// The eyebrow above a group of rows or cards, announced as a heading.
struct SectionEyebrow: View {
    private let title: String

    init(_ title: String) {
        self.title = title
    }

    var body: some View {
        Text(title, role: .eyebrow, colorRole: .onSurfaceVariant)
            .accessibilityLabel(title)
            .accessibilityAddTraits(.isHeader)
    }
}
