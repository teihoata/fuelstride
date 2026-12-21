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

    init(
        id: String,
        weekday: String,
        dayNumber: Int,
        isToday: Bool = false,
        marker: WeekDayMarker = .none
    ) {
        self.id = id
        self.weekday = weekday
        self.dayNumber = dayNumber
        self.isToday = isToday
        self.marker = marker
    }
}

/// A scrollable seven-day strip with a selected day and a non-colour status marker per day.
struct WeekStrip: View {
    private let days: [WeekDay]
    private let selectedID: String
    private let onSelect: (String) -> Void

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(days: [WeekDay], selectedID: String, onSelect: @escaping (String) -> Void) {
        self.days = days
        self.selectedID = selectedID
        self.onSelect = onSelect
    }

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                ForEach(days) { day in
                    dayCell(day)
                }
            }
            .padding(.vertical, 2)
        }
        .accessibilityElement(children: .contain)
    }

    private var scale: CGFloat {
        min(CGFloat(dynamicTypeSize.typeSizeStep.scale), 1.6)
    }

    private func dayCell(_ day: WeekDay) -> some View {
        let isSelected = day.id == selectedID
        let numberSize = 36 * scale
        let select = { onSelect(day.id) }
        return SwiftUI.Button(action: select) {
            VStack(spacing: GeneratedTokens.Spacing.xs) {
                Text(day.weekday, role: .labelSmall, colorRole: .onSurfaceVariant)
                Text(
                    "\(day.dayNumber)",
                    role: .titleMedium,
                    colorRole: isSelected ? .onPrimary : .onSurface,
                    monospacedDigits: true
                )
                .frame(width: numberSize, height: numberSize)
                .background(isSelected ? scheme.color(.primary) : Color.clear, in: Circle())
                .overlay {
                    if day.isToday && !isSelected {
                        Circle().stroke(scheme.color(.primary), lineWidth: 1.5)
                    }
                }
                marker(day.marker)
                    .frame(height: 16)
            }
            .padding(.vertical, GeneratedTokens.Spacing.xs)
            .padding(.horizontal, GeneratedTokens.Spacing.xs)
            .frame(minWidth: 44, minHeight: 44)
            .contentShape(ShapeScale.sm.roundedRectangle)
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel(accessibilityLabel(for: day))
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    @ViewBuilder
    private func marker(_ marker: WeekDayMarker) -> some View {
        switch marker {
        case .none:
            Color.clear.frame(width: 8, height: 8)
        case .planned:
            Circle().fill(scheme.color(.primary)).frame(width: 6, height: 6)
        case .done:
            Icon(.check, size: 10, colorRole: .primary)
        case .skipped:
            Icon(.close, size: 10, colorRole: .error)
        case .rest:
            Icon(.sleep, size: 10, colorRole: .onSurfaceVariant)
        }
    }

    private func accessibilityLabel(for day: WeekDay) -> String {
        var parts = ["\(day.weekday) \(day.dayNumber)"]
        if day.isToday {
            parts.append("today")
        }
        parts.append(day.marker.label)
        return parts.joined(separator: ", ")
    }
}
