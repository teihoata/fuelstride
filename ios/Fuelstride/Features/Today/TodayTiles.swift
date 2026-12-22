import FuelstrideDesign
import SwiftUI

/// Train, Fuel and Shop, overlapping the hero's bottom edge. They scroll sideways, and stack at
/// accessibility text sizes.
struct TodayTiles: View {
    let model: TodayViewModel
    let content: TodayContent
    let onOpenTab: (AppTab) -> Void

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.isDesignFrozen) private var isFrozen

    var body: some View {
        if dynamicTypeSize.isAccessibilitySize {
            VStack(spacing: GeneratedTokens.Spacing.md) {
                tiles(width: nil)
            }
            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        } else if isFrozen {
            // A rendered image cannot draw a scroll view; it shows the row from its start.
            // The minimum width keeps the long row from widening the whole column.
            row
                .fixedSize(horizontal: true, vertical: true)
                .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
        } else {
            ScrollView(.horizontal, showsIndicators: false) {
                row.fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var row: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
            tiles(width: 160)
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
    }

    @ViewBuilder
    private func tiles(width: CGFloat?) -> some View {
        trainTile.frame(width: width)
        fuelTile.frame(width: width)
        shopTile.frame(width: width)
    }

    @ViewBuilder
    private var trainTile: some View {
        if let workout = content.workout {
            let canAct = workout.canMarkDone || workout.canSkip
            EnergyTile(
                "Train",
                value: workout.durationMinutes.map(String.init) ?? "–",
                unit: workout.durationMinutes == nil ? nil : "min",
                line: workout.title,
                actionTitle: workout.canMarkDone ? "Done" : "Open",
                energy: .stride,
                footnote: footnote(workout),
                secondaryTitle: workout.canSkip ? "Skip" : nil,
                onSecondary: skip,
                isDone: canAct || workout.isDone ? workout.isDone : nil,
                isBusy: workout.isUpdating
            ) {
                if workout.canMarkDone {
                    Task { await model.markDone() }
                } else {
                    onOpenTab(.train)
                }
            }
        } else {
            EnergyTile(
                "Train",
                value: "–",
                line: "No workout planned today",
                actionTitle: "Open",
                energy: .stride
            ) {
                onOpenTab(.train)
            }
        }
    }

    private func skip() {
        Task { await model.skip() }
    }

    private func footnote(_ workout: TodayWorkout) -> String? {
        // A skipped or moved session says so; a finished one needs only its short line.
        let isOpenOrDone = workout.canMarkDone || workout.isDone || workout.plannedWorkoutId == nil
        guard !isOpenOrDone, let kind = workout.kindText else { return workout.kindText }
        return "\(kind) · \(workout.statusLabel)"
    }

    private var fuelTile: some View {
        let targets = content.fuel?.targets
        return EnergyTile(
            "Fuel",
            value: targets?.energyValue ?? "–",
            unit: targets?.energyUnit,
            line: content.fuel?.nextMealText ?? content.fuel?.mealsMessage ?? "No fuel targets yet",
            actionTitle: "Open",
            energy: .fuel,
            footnote: targets?.dayTypeLabel
        ) {
            onOpenTab(.fuel)
        }
    }

    private var shopTile: some View {
        let shop = content.shop
        let line: String = if let shop {
            shop.totalCents.map { "About \(RollingNumbers.dollars(cents: $0))" } ?? "No estimate yet"
        } else {
            "No grocery list yet"
        }
        return EnergyTile(
            "Shop",
            value: shop.map { String($0.itemsLeft) } ?? "–",
            unit: shop == nil ? nil : "left",
            line: line,
            actionTitle: "Open",
            energy: .fuel,
            style: .paper
        ) {
            onOpenTab(.shop)
        }
    }
}
