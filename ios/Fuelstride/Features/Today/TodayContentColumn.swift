import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The Today content column: the hero, the three tiles, the readiness breakdown, a waiting
/// proposal and when the data was last synced.
struct TodayContentColumn: View {
    let model: TodayViewModel
    let content: TodayContent
    let topInset: CGFloat
    let onOpenSettings: () -> Void
    let onOpenTab: (AppTab) -> Void
    var onOpenReview: () -> Void = {}

    @Environment(\.isDesignFrozen) private var isFrozen
    @Environment(\.accessibilityReduceMotion) private var systemReduceMotion
    @Environment(\.accessibilityOverrides) private var overrides
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    @State private var hasArrived = false
    @State private var pulse = 0

    private var reduceMotion: Bool {
        overrides.reduceMotion(system: systemReduceMotion)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            TodayHero(
                content: content,
                topInset: topInset,
                inlineAvatar: isFrozen,
                pulse: pulse,
                onOpenSettings: onOpenSettings
            )
            VStack(spacing: GeneratedTokens.Spacing.md) {
                if let refuel = content.refuel {
                    rising(0) {
                        TodayRefuelCard(card: refuel, onEaten: model.markRefuelEaten, onOpenTab: onOpenTab)
                            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                    }
                }
                rising(content.refuel == nil ? 0 : 1) {
                    TodayTiles(model: model, content: content, onOpenTab: onOpenTab)
                }
            }
            .padding(.top, -GeneratedTokens.Spacing.xl)
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                notices
                rising(1) { readiness }
                if let review = content.review {
                    rising(2) { TodayReviewCard(card: review, onOpen: onOpenReview) }
                }
                if content.pendingProposalCount > 0, let message = content.pendingProposalMessage {
                    rising(2) { proposal(message) }
                }
                Text(content.syncText, role: .eyebrow, colorRole: .onSurfaceVariant, monospacedDigits: true)
                    .frame(maxWidth: .infinity)
                    .multilineTextAlignment(.center)
                    .padding(.top, GeneratedTokens.Spacing.sm)
            }
            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
            .padding(.vertical, GeneratedTokens.Spacing.md)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onAppear { hasArrived = true }
        .task(id: content.refuel) { await model.stepDownRefuel(after: content.refuel) }
        .onChange(of: content.isDone) { _, isDone in
            // Done: one pulse through the hero field.
            if isDone {
                pulse += 1
            }
        }
        .fuelstrideSensoryFeedback(.success, trigger: pulse)
    }

    /// The arrive motion: each block rises 40 ms after the one before, once.
    private func rising<Block: View>(_ order: Int, @ViewBuilder _ block: () -> Block) -> some View {
        let isSettled = hasArrived || isFrozen || reduceMotion
        return block()
            .offset(y: isSettled ? 0 : GeneratedTokens.Spacing.xl)
            .opacity(isSettled ? 1 : 0)
            .animation(
                DesignMotion.spring(.spatialDefault).delay(Double(order) * 0.04),
                value: isSettled
            )
    }

    @ViewBuilder
    private var notices: some View {
        if let notice = model.actionNotice {
            Banner("Workout saved", message: notice, kind: .success)
        }
        if let error = model.actionError {
            Banner("Couldn't update the workout", message: error, kind: .error)
        }
    }

    @ViewBuilder
    private var readiness: some View {
        switch content.readiness {
        case .scored(_, let drivers):
            // Rows by hand, not a lazy grid, which a rendered image cannot draw.
            let columns = dynamicTypeSize.isAccessibilitySize ? 2 : 4
            VStack(spacing: 10) {
                ForEach(Array(stride(from: 0, to: drivers.count, by: columns)), id: \.self) { start in
                    HStack(alignment: .top, spacing: 10) {
                        ForEach(drivers[start..<min(start + columns, drivers.count)]) { driver in
                            tile(driver)
                        }
                    }
                }
            }
        case .insufficientData:
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                    Text("Not enough data yet", role: .titleMedium)
                    Text(content.readiness.missingMessage, role: .bodyMedium, colorRole: .onSurfaceVariant)
                }
            }
        }
    }

    private func tile(_ driver: TodayReadinessDriver) -> some View {
        SignedTile(
            driver.shortTitle,
            value: driver.contributionText,
            detail: driver.detail,
            energy: driver.energy,
            accessibilityLabel: "\(driver.title), \(driver.detail), contribution \(driver.contributionText)"
        )
    }

    private func proposal(_ message: String) -> some View {
        Ticket(
            eyebrow: "Proposal waiting",
            title: message,
            secondaryTitle: "Review",
            onSecondary: openProposal
        )
    }

    private func openProposal() {
        onOpenTab(content.proposalTab)
    }
}

extension TodayReadinessDriver {
    var shortTitle: String {
        switch key {
        case .hrv: "HRV"
        case .restingHr: "Rest HR"
        case .sleep: "Sleep"
        case .load: "Load"
        }
    }

    /// The energy each driver belongs to: effort, recovery or what it costs in fuel.
    var energy: Energy {
        switch key {
        case .hrv, .restingHr: .stride
        case .sleep: .dusk
        case .load: .fuel
        }
    }
}
