import FuelstrideDesign
import SwiftUI

/// The marker under a day in the week strip. Every marker is also named in the day's label.
enum WeekDayMarker: String, CaseIterable, Sendable {
    case none
    case planned
    case done
    case skipped
    case rest

    var label: String {
        switch self {
        case .none: "No session"
        case .planned: "Planned"
        case .done: "Done"
        case .skipped: "Skipped"
        case .rest: "Rest day"
        }
    }
}

/// One day in the week strip.
struct WeekDay: Identifiable, Equatable, Sendable {
    let id: String
    let weekday: String
    let dayNumber: Int
    let isToday: Bool
    let marker: WeekDayMarker
    /// The energy of the thing planned on this day, for its marker dot.
    let plannedEnergy: Energy?

    init(
        id: String,
        weekday: String,
        dayNumber: Int,
        isToday: Bool = false,
        marker: WeekDayMarker = .none,
        plannedEnergy: Energy? = nil
    ) {
        self.id = id
        self.weekday = weekday
        self.dayNumber = dayNumber
        self.isToday = isToday
        self.marker = marker
        self.plannedEnergy = plannedEnergy
    }
}

/// A scrollable seven-day strip. The selected day sits on a scallop in the screen's energy colour;
/// days with something planned carry a dot in that thing's energy.
struct WeekStrip: View {
    private let days: [WeekDay]
    private let selectedID: String
    private let onSelect: (String) -> Void

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.energy) private var energy
    @Environment(\.isDesignFrozen) private var isFrozen
    @Environment(\.isOnFieldContent) private var isOnField

    init(days: [WeekDay], selectedID: String, onSelect: @escaping (String) -> Void) {
        self.days = days
        self.selectedID = selectedID
        self.onSelect = onSelect
    }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            spreadStrip
            if isFrozen {
                strip
                    .fixedSize(horizontal: true, vertical: false)
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    strip
                }
            }
        }
        .frame(height: stripHeight)
        .accessibilityElement(children: .contain)
    }

    private var spreadStrip: some View {
        HStack(alignment: .top, spacing: 0) {
            ForEach(days) { day in
                dayCell(day)
                    .frame(maxWidth: .infinity)
            }
        }
        .padding(.vertical, 2)
    }

    private var strip: some View {
        HStack(alignment: .top, spacing: 6) {
            ForEach(days) { day in
                dayCell(day)
            }
        }
        .padding(.vertical, 2)
    }

    private var onFieldColor: Color {
        Color(argb: GeneratedTokens.Fields.fuel.onField)
    }

    private var stripHeight: CGFloat {
        let textScale = CGFloat(dynamicTypeSize.typeSizeStep.scale)
        return 44 + 20 * textScale + 40
    }

    private func dayCell(_ day: WeekDay) -> some View {
        let isSelected = day.id == selectedID
        let numberSize: CGFloat = 44
        let select = { onSelect(day.id) }
        return SwiftUI.Button(action: select) {
            VStack(spacing: GeneratedTokens.Spacing.xs) {
                Text(day.weekday, role: .labelSmall, colorRole: isOnField ? nil : .onSurfaceVariant)
                Text(
                    "\(day.dayNumber)",
                    role: .titleMedium,
                    colorRole: numberRole(isSelected: isSelected),
                    monospacedDigits: true,
                    lineLimit: 1,
                    minimumScaleFactor: 0.5
                )
                .padding(.horizontal, 7)
                .environment(\.isOnFieldContent, isOnField && !isSelected)
                .foregroundStyle(numberColor(isSelected: isSelected))
                .frame(width: numberSize, height: numberSize)
                .background {
                    if isSelected {
                        ScallopShape().fill(isOnField ? onFieldColor : scheme.containerColor(energy))
                    }
                }
                .overlay {
                    if day.isToday && !isSelected {
                        ScallopShape().stroke(isOnField ? onFieldColor : scheme.accentColor(energy), lineWidth: 1.5)
                    }
                }
                marker(day.marker, day: day)
                    .frame(height: 16)
            }
            .padding(.vertical, GeneratedTokens.Spacing.xs)
            .frame(minWidth: 44, minHeight: 44)
            .contentShape(ShapeScale.sm.roundedRectangle)
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel(accessibilityLabel(for: day))
        .accessibilityAddTraits(isSelected ? .isSelected : [])
        .fuelstrideSensoryFeedback(.selection, trigger: isSelected)
    }

    private func numberRole(isSelected: Bool) -> ColorRole? {
        if isOnField {
            return nil
        }
        return isSelected ? energy.role.onContainer : .onSurface
    }

    private func numberColor(isSelected: Bool) -> Color {
        guard isOnField else { return scheme.color(isSelected ? energy.role.onContainer : .onSurface) }
        return isSelected ? scheme.fieldColors(energy)[0] : onFieldColor
    }

    @ViewBuilder
    private func marker(_ marker: WeekDayMarker, day: WeekDay) -> some View {
        let markerEnergy = day.plannedEnergy ?? energy
        switch marker {
        case .none:
            Color.clear.frame(width: 8, height: 8)
        case .planned:
            Circle().fill(isOnField ? onFieldColor : scheme.containerColor(markerEnergy)).frame(width: 8, height: 8)
        case .done:
            Image(systemName: FuelstrideSymbol.check.systemName)
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(scheme.accentColor(markerEnergy))
        case .skipped:
            Image(systemName: FuelstrideSymbol.close.systemName)
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(scheme.color(.error))
        case .rest:
            Image(systemName: FuelstrideSymbol.sleep.systemName)
                .font(.system(size: 11, weight: .medium))
                .foregroundStyle(scheme.accentColor(.dusk))
        }
    }

    private func accessibilityLabel(for day: WeekDay) -> String {
        let energyLabel: String? = if day.marker == .planned {
            (day.plannedEnergy ?? energy).label
        } else {
            day.plannedEnergy?.label
        }
        return AccessibilityText.weekDay(
            weekday: day.weekday,
            dayNumber: day.dayNumber,
            isToday: day.isToday,
            markerLabel: day.marker.label,
            energyLabel: energyLabel
        )
    }
}
