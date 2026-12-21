import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The Train content column: week strip, selected day, plan calendar, trends, history and
/// the generate or regenerate plan entry point.
struct TrainContentColumn: View {
    let model: TrainViewModel
    let content: TrainContent
    let isStale: Bool
    let onGenerate: (Proposal?) -> Void

    var body: some View {
        Screen {
            if isStale {
                Banner(
                    "Offline — showing saved data",
                    message: "Your latest data will load when you reconnect.",
                    kind: .warning
                )
            }
            if content.pendingProposalCount > 0, let proposal = content.pendingProposal {
                let extra = content.pendingProposalCount > 1
                    ? " And \(content.pendingProposalCount - 1) more waiting."
                    : ""
                Banner(
                    "Plan ready to review",
                    message: proposal.summary + extra,
                    kind: .info,
                    actionTitle: "Review"
                ) {
                    onGenerate(proposal)
                }
            }
            Button(
                content.generateButtonTitle,
                variant: content.hasPlan ? .tonal : .filled,
                fillsWidth: true
            ) {
                onGenerate(nil)
            }
            weekSection
            planCalendarSection
            trendsSection
            historySection
        }
    }

    private var weekSection: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("This week", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            WeekStrip(days: content.weekDays, selectedID: content.selectedDate) { id in
                model.selectDay(id)
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text(
                        content.selectedDateText,
                        role: .titleSmall,
                        colorRole: .onSurfaceVariant,
                        monospacedDigits: true
                    )
                    if content.selectedPlanned.isEmpty {
                        Text(
                            content.selectedDayMessage ?? "Rest day — no session planned.",
                            role: .bodyMedium,
                            colorRole: .onSurfaceVariant
                        )
                    } else {
                        ForEach(Array(content.selectedPlanned.enumerated()), id: \.element.id) { index, row in
                            plannedLink(row)
                            if index < content.selectedPlanned.count - 1 {
                                Divider()
                            }
                        }
                    }
                }
            }
        }
    }

    private var planCalendarSection: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("Plan calendar", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            if content.planWeeks.isEmpty {
                Card {
                    Text(
                        "No plan yet. Generate one to see your week by week.",
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                }
            } else {
                ForEach(content.planWeeks) { week in
                    Card {
                        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                            Text(week.title, role: .titleSmall)
                            Text(week.loadText, role: .labelMedium, colorRole: .onSurfaceVariant)
                            if week.days.isEmpty {
                                Text("No sessions this week.", role: .bodySmall, colorRole: .onSurfaceVariant)
                            } else {
                                ForEach(Array(week.days.enumerated()), id: \.element.id) { index, row in
                                    plannedLink(row)
                                    if index < week.days.count - 1 {
                                        Divider()
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    private func plannedLink(_ row: TrainPlannedRow) -> some View {
        NavigationLink {
            PlannedWorkoutDetailView(workoutId: row.id, service: model.service)
        } label: {
            HStack(alignment: .top, spacing: GeneratedTokens.Spacing.sm) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.dateText, role: .labelSmall, colorRole: .onSurfaceVariant, monospacedDigits: true)
                    Text(row.title, role: .titleSmall)
                    Text(row.detail, role: .bodySmall, colorRole: .onSurfaceVariant)
                }
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                Text(row.statusLabel, role: .labelMedium, colorRole: .primary)
                Icon(.chevronRight, size: 12, colorRole: .onSurfaceVariant)
            }
            .padding(.vertical, GeneratedTokens.Spacing.xs)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityElement(children: .combine)
    }

    private var trendsSection: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("Trends", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            TrendChart("Training load", points: content.trends.loadPoints)
            if let average = content.trends.averageWeeklyLoadText {
                Text(average, role: .bodySmall, colorRole: .onSurfaceVariant, monospacedDigits: true)
            }
            TrendChart("Fitness", points: content.trends.fitnessPoints, unit: "load")
            TrendChart("Fatigue", points: content.trends.fatiguePoints, unit: "load")
            Text(
                "Fitness is your 42-day load; fatigue is your 7-day load.",
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
            TrendChart("Weekly volume", points: content.trends.volumePoints, unit: content.trends.volumeUnit)
        }
    }

    private var historySection: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("History", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            if content.history.isEmpty {
                Card {
                    Text(
                        content.historyMessage ?? "No completed workouts yet.",
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                }
            } else {
                ListGroup {
                    ForEach(Array(content.history.enumerated()), id: \.element.id) { index, row in
                        NavigationLink {
                            WorkoutDetailView(workoutId: row.id, service: model.service)
                        } label: {
                            ListRow(
                                row.title,
                                subtitle: "\(row.detail) · \(row.sourceAttribution)",
                                systemImage: .workout,
                                showsChevron: true,
                                showsDivider: index < content.history.count - 1
                            )
                        }
                        .buttonStyle(PressedButtonStyle())
                    }
                }
            }
        }
    }
}
