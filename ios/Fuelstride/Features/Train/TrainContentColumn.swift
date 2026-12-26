import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The Train content: the week's hero and skyline, the selected day, proposals, the plan calendar,
/// trends and history.
struct TrainContentColumn: View {
    let model: TrainViewModel
    let content: TrainContent
    let onGenerate: (Proposal?) -> Void

    @Namespace private var namespace
    @State private var isConfirmingStop = false
    @Environment(\.scheme) private var scheme

    var body: some View {
        Screen(.stride, pulse: model.donePulse) {
            TrainHero(content: content) { id in
                model.selectDay(id)
            }
        } content: {
            selectedDaySection
            proposalSection
            planCalendarSection
            WeeklyReviewRow()
            TrainTrendsSection(trends: content.trends)
            TrainHistorySection(model: model, content: content, namespace: namespace)
        }
        .overlay(alignment: .bottom) {
            notices
        }
        .sheet(item: Binding(get: { model.movePicker }, set: { if $0 == nil { model.closeMove() } })) { _ in
            TrainMoveSheet(model: model)
                .presentationDetents([.medium, .large])
        }
        .fuelstrideSensoryFeedback(.selection, trigger: content.selectedDate)
        .alert("Stop this plan?", isPresented: $isConfirmingStop) {
            SwiftUI.Button("Stop plan", role: .destructive) {
                Task { await model.stopPlan() }
            }
            SwiftUI.Button("Keep plan", role: .cancel) {}
        } message: {
            SwiftUI.Text("Upcoming sessions go. Your recorded training stays, and you can build a new plan.")
        }
    }

    private var selectedDaySection: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("This week", role: .eyebrow, colorRole: .onSurfaceVariant)
                .accessibilityAddTraits(.isHeader)
            if !content.selectedPlanned.isEmpty {
                ForEach(content.selectedPlanned) { row in
                    TrainSessionCard(
                        model: model,
                        row: row,
                        today: content.today,
                        namespace: namespace,
                        isHero: row.id == content.selectedPlanned.first?.id
                    )
                }
            } else {
                TrainQuietDayCard(content: content, onGenerate: onGenerate)
            }
        }
    }

    @ViewBuilder
    private var proposalSection: some View {
        if content.pendingProposalCount > 0, let proposal = content.pendingProposal {
            // Passed by name: a trailing closure would bind to Accept, which this ticket has none of.
            let review = { onGenerate(proposal) }
            Ticket(
                eyebrow: proposal.createdBy == .coach ? "Proposal · from your coach" : "Proposal · new plan",
                title: proposal.summary,
                secondaryTitle: "Review",
                footnote: content.proposalFootnote,
                onSecondary: review
            )
        }
    }

    private var planCalendarSection: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            TrainSectionTitle("Plan calendar")
            GoalRow()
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
                    weekCard(week)
                }
            }
            if content.hasPlan {
                Button(content.generateButtonTitle, variant: .tonal, fillsWidth: true) {
                    onGenerate(nil)
                }
                Button("Stop plan", variant: .text, fillsWidth: true) {
                    isConfirmingStop = true
                }
                .disabled(model.isStoppingPlan)
            }
        }
    }

    private func weekCard(_ week: TrainPlanWeek) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text(week.title, role: .titleMedium)
                    .accessibilityAddTraits(.isHeader)
                Text(week.loadText, role: .eyebrow, colorRole: .onSurfaceVariant)
                if week.days.isEmpty {
                    Text("No sessions this week.", role: .bodySmall, colorRole: .onSurfaceVariant)
                } else {
                    ForEach(Array(week.days.enumerated()), id: \.element.id) { index, row in
                        TrainPlanRow(model: model, row: row, namespace: namespace)
                        if index < week.days.count - 1 {
                            Divider()
                        }
                    }
                }
            }
        }
    }

    private var notices: some View {
        VStack(spacing: GeneratedTokens.Spacing.sm) {
            if let failure = model.refreshFailure {
                RefreshNotice(failure: failure) {
                    Task { await model.reload() }
                }
            }
            if let notice = model.actionNotice {
                Toast(notice, kind: .info) { model.actionNotice = nil }
            }
            if let error = model.actionError {
                Toast(error, kind: .error) { model.actionError = nil }
            }
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.bottom, GeneratedTokens.Spacing.sm)
    }
}

/// A section heading below the hero.
struct TrainSectionTitle: View {
    private let title: String

    init(_ title: String) {
        self.title = title
    }

    var body: some View {
        Text(title, role: .headlineSmall)
            .padding(.top, GeneratedTokens.Spacing.md)
            .accessibilityAddTraits(.isHeader)
    }
}
