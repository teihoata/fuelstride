import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The top of the Fuel tab: the week, the day's headline and the plate, on the Fuel field.
struct FuelHero: View {
    let day: FuelDayModel
    let onSelectDay: (String) -> Void
    var onSelectWeek: (String) -> Void = { _ in }
    let onRetry: () -> Void

    @Environment(\.heroTopInset) private var topInset

    @Environment(\.scheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            if day.weeks.count > 1 {
                weekSwitcher
                    .accessibilitySortPriority(FuelHeroElement.weekStrip.sortPriority)
            }
            weekStrip
                .accessibilitySortPriority(FuelHeroElement.weekStrip.sortPriority)
            Statement(day.statement)
                .accessibilitySortPriority(FuelHeroElement.statement.sortPriority)
            if let startsText = day.startsText {
                Text(startsText, role: .titleMedium)
                    .accessibilitySortPriority(FuelHeroElement.statement.sortPriority)
            }
            targets
                .accessibilitySortPriority(FuelHeroElement.plate.sortPriority)
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.top, topInset + GeneratedTokens.Spacing.sm)
        .padding(.bottom, GeneratedTokens.Spacing.lg)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { FuelFieldBackground() }
        .onFieldContent()
        .accessibilityElement(children: .contain)
    }

    private var weekSwitcher: some View {
        SegmentedControl(
            options: day.weeks.map(\.id),
            selection: Binding(get: { day.plan.mealPlanId }, set: { onSelectWeek($0) }),
            accessibilityLabel: "Week shown"
        ) { id in
            day.weeks.first { $0.id == id }?.title ?? ""
        }
        .onFieldContent(false)
        // The system control is see-through: on the field its unchosen week cannot be read.
        .background(scheme.color(.surfaceContainer), in: Capsule())
    }

    private var weekStrip: some View {
        let days = day.dayChoices.map { choice in
            WeekDay(
                id: choice.id,
                weekday: choice.weekday,
                dayNumber: choice.dayNumber,
                isToday: choice.isToday,
                marker: choice.hasMeals ? .planned : .none
            )
        }
        return WeekStrip(days: days, selectedID: day.selectedDate, onSelect: onSelectDay)
    }

    @ViewBuilder
    private var targets: some View {
        if let targets = day.targets {
            PlateRing(
                proteinG: targets.proteinG,
                carbsG: targets.carbsG,
                fatG: targets.fatG,
                kilojoules: FuelFormat.displayEnergy(targets.energyKJ, unit: day.energyUnit),
                eyebrow: "Target",
                unit: day.energyUnit == .kJ ? "kJ" : "kcal",
                size: 248,
                thickness: 24
            )
            .frame(maxWidth: .infinity)
        } else if day.targetsUnavailable {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Targets couldn't be loaded. Your meals are still here.", role: .titleMedium)
                Button("Try again", variant: .tonal, action: onRetry)
                    .onFieldContent(false)
            }
        } else {
            Text("No targets for this day.", role: .titleMedium)
        }
    }
}

/// The hero's shape while the Fuel tab loads.
struct FuelHomeSkeleton: View {
    @Environment(\.heroTopInset) private var topInset

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xl) {
            Skeleton(height: 76, shape: .md)
            Skeleton(width: 260, height: 84, shape: .md)
            Circle()
                .stroke(Color(argb: Energy.fuel.field.onField).opacity(0.28), lineWidth: 28)
                .frame(width: 260, height: 260)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.top, topInset + GeneratedTokens.Spacing.sm)
        .padding(.bottom, GeneratedTokens.Spacing.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { FuelFieldBackground() }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Loading your fuel")
    }
}
