import FuelstrideDesign
import FuelstrideKit
import Observation
import SwiftUI

/// One message bubble in the conversation, with tool chips and inline proposals.
struct CoachMessageBubble: View {
    let message: CoachMessageItem
    let isReconnecting: Bool
    let onRetry: (String) -> Void
    let onAccept: (String) -> Void
    let onReject: (String) -> Void

    @Environment(\.scheme) private var scheme

    var body: some View {
        HStack(spacing: 0) {
            if message.role == .user {
                Spacer(minLength: GeneratedTokens.Spacing.xxl)
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                content
            }
            .padding(GeneratedTokens.Spacing.md)
            .frame(
                maxWidth: message.role == .assistant ? .infinity : nil,
                alignment: .leading
            )
            .background(background, in: ShapeScale.md.roundedRectangle)
            .foregroundStyle(foreground)
            .accessibilityElement(children: .contain)
            if message.role == .assistant {
                Spacer(minLength: 0)
            }
        }
        .frame(maxWidth: .infinity, alignment: message.role == .user ? .trailing : .leading)
    }

    @ViewBuilder
    private var content: some View {
        if !message.text.isEmpty {
            Text(message.text, role: .bodyLarge)
                .fixedSize(horizontal: false, vertical: true)
        }
        if isReconnecting {
            Chip("Reconnecting…", systemImage: .refresh)
                .accessibilityLabel("Reconnecting to the coach")
        }
        if !message.toolActivities.isEmpty {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                ForEach(message.toolActivities) { activity in
                    Chip(
                        activity.label,
                        systemImage: activity.status == .started ? .time : .check
                    )
                    .accessibilityLabel(activityAccessibilityLabel(activity))
                }
            }
        }
        if message.isStreaming && message.text.isEmpty && !isReconnecting {
            Skeleton(width: 160, height: 14, label: "Coach is replying")
        }
        if !message.proposals.isEmpty {
            ForEach(message.proposals) { item in
                CoachProposalCard(
                    item: item,
                    onAccept: { onAccept(item.id) },
                    onReject: { onReject(item.id) }
                )
            }
        }
        if let error = message.errorMessage {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text(error, role: .labelMedium, colorRole: .error)
                if message.canRetry {
                    Button("Try again", variant: .tonal) {
                        onRetry(message.id)
                    }
                }
            }
        }
    }

    private var background: Color {
        message.role == .user
            ? scheme.color(.primaryContainer)
            : scheme.color(.surfaceContainerLow)
    }

    private var foreground: Color {
        message.role == .user
            ? scheme.color(.onPrimaryContainer)
            : scheme.color(.onSurface)
    }

    private func activityAccessibilityLabel(_ activity: CoachToolActivity) -> String {
        let state = activity.status == .started ? "in progress" : "done"
        return "\(activity.label), \(state)"
    }
}

/// An inline proposal card with accept and reject actions.
struct CoachProposalCard: View {
    let item: CoachProposalItem
    let onAccept: () -> Void
    let onReject: () -> Void

    @Environment(\.scheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.xs) {
                Icon(.proposal, size: 18, colorRole: .primary)
                Text(kindTitle, role: .titleSmall)
                Spacer(minLength: GeneratedTokens.Spacing.xs)
                if item.proposal.status != .pending {
                    Text(statusTitle, role: .labelMedium, colorRole: statusColor)
                }
            }
            Text(item.proposal.summary, role: .bodyMedium)
                .fixedSize(horizontal: false, vertical: true)
            if let error = item.errorMessage {
                Text(error, role: .labelSmall, colorRole: .error)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if item.proposal.status == .pending {
                actions
                if item.isBusy {
                    Text("Saving…", role: .labelSmall, colorRole: .onSurfaceVariant)
                }
            }
        }
        .padding(GeneratedTokens.Spacing.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(scheme.color(.surfaceContainerHigh), in: ShapeScale.md.roundedRectangle)
        .accessibilityElement(children: .contain)
    }

    @ViewBuilder
    private var actions: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                acceptButton
                rejectButton
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                acceptButton
                rejectButton
            }
        }
    }

    private var acceptButton: some View {
        Button("Accept", variant: .filled, action: onAccept)
            .disabled(item.isBusy)
    }

    private var rejectButton: some View {
        Button("Reject", variant: .outlined, action: onReject)
            .disabled(item.isBusy)
    }

    private var kindTitle: String {
        switch item.proposal.kind {
        case .trainingPlan: "Training plan"
        case .mealPlan: "Meal plan"
        case .groceryList: "Grocery list"
        case .planAdjustment: "Plan change"
        }
    }

    private var statusTitle: String {
        switch item.proposal.status {
        case .pending: ""
        case .accepted: "Accepted"
        case .rejected: "Rejected"
        }
    }

    private var statusColor: ColorRole {
        item.proposal.status == .accepted ? .primary : .onSurfaceVariant
    }
}

/// The standing note that the coach is not medical advice.
struct CoachDisclaimer: View {
    var body: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.xs) {
            Icon(.info, size: 14, colorRole: .onSurfaceVariant)
            Text(
                "General guidance only, not medical advice. Talk to a health professional about injury or illness.",
                role: .labelSmall,
                colorRole: .onSurfaceVariant
            )
            .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

/// The message input on glass, staying above the keyboard.
struct CoachComposer: View {
    @Bindable var model: CoachViewModel
    @FocusState private var isFocused: Bool

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        GlassContainer {
            GlassSurface(shape: .lg) {
                HStack(alignment: .bottom, spacing: GeneratedTokens.Spacing.sm) {
                    field
                    Button("Send", variant: .filled, action: send)
                        .disabled(!model.canSend)
                        .accessibilityLabel("Send message")
                }
                .padding(GeneratedTokens.Spacing.sm)
            }
        }
    }

    private var field: some View {
        SwiftUI.TextField("Message the coach", text: $model.input, axis: .vertical)
            .lineLimit(1...4)
            .textFieldStyle(.plain)
            .font(fieldFont)
            .foregroundStyle(scheme.color(.onSurface))
            .tint(scheme.color(.primary))
            .padding(.horizontal, GeneratedTokens.Spacing.md)
            .padding(.vertical, GeneratedTokens.Spacing.sm)
            .frame(minHeight: 44)
            .background(
                scheme.color(.surfaceContainerHighest),
                in: ShapeScale.xs.roundedRectangle
            )
            .accessibilityLabel("Message the coach")
            .focused($isFocused)
    }

    private var fieldFont: Font {
        let style = TextRole.bodyLarge.style(at: dynamicTypeSize.typeSizeStep)
        return Font.system(size: style.size, weight: DesignFont.weight(style.weight))
    }

    private func send() {
        guard model.canSend else { return }
        Task { await model.send() }
    }
}

/// The loading skeleton for the conversation history.
struct CoachLoadingView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Skeleton(height: 20, shape: .xs, label: "Loading conversation")
            Skeleton(height: 64, shape: .md, label: "Loading message")
            Skeleton(height: 88, shape: .md, label: "Loading message")
            Skeleton(height: 52, shape: .md, label: "Loading message")
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
