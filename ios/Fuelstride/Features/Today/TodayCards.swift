import FuelstrideDesign
import SwiftUI

/// The Today content column: date and greeting, readiness, today's workout, fuel,
/// the proposals banner and sync status.
struct TodayContentColumn: View {
    let model: TodayViewModel
    let content: TodayContent
    let isStale: Bool

    var body: some View {
        Screen {
            if isStale {
                Banner(
                    "Offline — showing saved data",
                    message: "Your latest data will load when you reconnect.",
                    kind: .warning
                )
            }
            if let notice = model.actionNotice {
                Banner("Workout saved", message: notice, kind: .success)
            }
            if let error = model.actionError {
                Banner("Couldn't update the workout", message: error, kind: .error)
            }
            header
            readinessCard
            workoutCard
            if let fuel = content.fuel {
                fuelSection(fuel)
            }
            if content.pendingProposalCount > 0, let message = content.pendingProposalMessage {
                Banner("Proposal waiting", message: message, kind: .info)
            }
            syncCard
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(content.dateText, role: .labelLarge, colorRole: .onSurfaceVariant, monospacedDigits: true)
            Text(content.greeting, role: .headlineSmall)
                .accessibilityAddTraits(.isHeader)
        }
    }

    private var readinessCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                Text("Readiness", role: .titleMedium)
                switch content.readiness {
                case .scored(let score, let drivers):
                    scoredReadiness(score: score, drivers: drivers)
                case .insufficientData:
                    insufficientReadiness
                }
            }
        }
    }

    private func scoredReadiness(score: Int, drivers: [TodayReadinessDriver]) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: GeneratedTokens.Spacing.md) {
                    readinessRing(score: score)
                    readinessSummary(score: score)
                }
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    readinessRing(score: score)
                    readinessSummary(score: score)
                }
            }
            ForEach(drivers) { driver in
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    Text(driver.title, role: .bodyMedium)
                    Spacer(minLength: GeneratedTokens.Spacing.sm)
                    Text(
                        driver.detail,
                        role: .bodySmall,
                        colorRole: .onSurfaceVariant,
                        monospacedDigits: true
                    )
                    Text(
                        driver.contributionText,
                        role: .labelMedium,
                        colorRole: driver.contribution >= 0 ? .primary : .onSurfaceVariant,
                        monospacedDigits: true
                    )
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(
                    "\(driver.title), \(driver.detail), contribution \(driver.contributionText)"
                )
            }
        }
    }

    private func readinessRing(score: Int) -> some View {
        Ring(
            progress: Double(score) / 100,
            label: "Readiness score",
            centerText: "\(score)",
            size: 88,
            lineWidth: 10
        )
    }

    private func readinessSummary(score: Int) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text("\(score) of 100", role: .titleLarge, monospacedDigits: true)
            Text(
                "Built from sleep, HRV, resting heart rate and recent load.",
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
        }
    }

    private var insufficientReadiness: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.sm) {
            Icon(.info, size: 18, colorRole: .onSurfaceVariant)
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text("Not enough data yet", role: .titleSmall)
                Text(content.readiness.missingMessage, role: .bodyMedium, colorRole: .onSurfaceVariant)
            }
        }
    }

    private var workoutCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Today's workout", role: .titleMedium)
                if let workout = content.workout {
                    Text(workout.title, role: .titleLarge)
                    Text(workout.subtitle, role: .bodyMedium, colorRole: .onSurfaceVariant)
                    if let source = workout.sourceAttribution {
                        Text(source, role: .labelMedium, colorRole: .onSurfaceVariant)
                    }
                    HStack(spacing: GeneratedTokens.Spacing.sm) {
                        Text(workout.statusLabel, role: .labelLarge, colorRole: .primary)
                        if workout.isUpdating {
                            ProgressView()
                                .accessibilityLabel("Saving workout")
                        }
                    }
                    if workout.canMarkDone || workout.canSkip {
                        ViewThatFits(in: .horizontal) {
                            HStack(spacing: GeneratedTokens.Spacing.sm) {
                                doneButton(workout)
                                skipButton(workout)
                            }
                            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                                doneButton(workout)
                                skipButton(workout)
                            }
                        }
                    }
                } else {
                    Text("No workout planned today", role: .bodyLarge)
                    Text(
                        "Generate a plan in Train to get a session for today.",
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                }
            }
        }
    }

    private func doneButton(_ workout: TodayWorkout) -> some View {
        Button("Done", variant: .filled) {
            Task { await model.markDone() }
        }
        .disabled(workout.isUpdating)
    }

    private func skipButton(_ workout: TodayWorkout) -> some View {
        Button("Skip", variant: .outlined) {
            Task { await model.skip() }
        }
        .disabled(workout.isUpdating)
    }

    @ViewBuilder
    private func fuelSection(_ fuel: TodayFuel) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Fuel", role: .titleMedium)
                if let targets = fuel.targets {
                    Text(targets.dayTypeLabel, role: .labelLarge, colorRole: .onSurfaceVariant)
                    Text(targets.energyText, role: .headlineSmall, monospacedDigits: true)
                    Text(
                        "\(targets.fibreText) · \(targets.fluidText)",
                        role: .bodySmall,
                        colorRole: .onSurfaceVariant
                    )
                } else {
                    Text("No fuel targets yet", role: .bodyMedium, colorRole: .onSurfaceVariant)
                }
            }
        }
        if let targets = fuel.targets {
            MacroBar(proteinG: targets.proteinG, carbsG: targets.carbsG, fatG: targets.fatG)
        }
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Today's meals", role: .titleMedium)
                if fuel.meals.isEmpty {
                    if let message = fuel.mealsMessage {
                        Text(message, role: .bodyMedium, colorRole: .onSurfaceVariant)
                    }
                } else {
                    ForEach(fuel.meals) { meal in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(meal.slotLabel, role: .labelMedium, colorRole: .onSurfaceVariant)
                            Text(meal.title, role: .titleSmall)
                            Text(meal.detailText, role: .bodySmall, colorRole: .onSurfaceVariant)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
    }

    private var syncCard: some View {
        Card {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                Icon(.refresh, size: 16, colorRole: .onSurfaceVariant)
                Text("Sync", role: .labelLarge)
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                Text(
                    content.syncText,
                    role: .labelMedium,
                    colorRole: .onSurfaceVariant,
                    monospacedDigits: true
                )
            }
            .accessibilityElement(children: .combine)
        }
    }
}
