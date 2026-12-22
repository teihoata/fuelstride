import FuelstrideDesign
import FuelstrideKit
import Observation
import SwiftUI

/// The Dusk field over an empty thread: the spoken headline and what the coach does.
struct CoachHeader: View {
    var eyebrow: String = CoachCopy.eyebrow
    var detail: String = CoachCopy.detail
    let topInset: CGFloat
    let minHeight: CGFloat

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text(eyebrow, role: .eyebrow)
                .accessibilityLabel(eyebrow)
                .accessibilitySortPriority(ReadingPart.eyebrow.priority)
            Statement(CoachCopy.statement)
                .accessibilitySortPriority(ReadingPart.headline.priority)
            Text(detail, role: .bodyMedium)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilitySortPriority(ReadingPart.detail.priority)
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.top, GeneratedTokens.Spacing.md)
        .padding(.bottom, GeneratedTokens.Spacing.xl)
        .frame(maxWidth: .infinity, minHeight: minHeight, alignment: .bottomLeading)
        .onFieldContent()
        .background {
            EnergyField(.dusk, showsScrim: true)
                .clipShape(shape)
                .padding(.top, -topInset)
        }
        .accessibilityElement(children: .contain)
    }

    private var shape: UnevenRoundedRectangle {
        UnevenRoundedRectangle(
            bottomLeadingRadius: GeneratedTokens.Shape.xl,
            bottomTrailingRadius: GeneratedTokens.Shape.xl,
            style: .continuous
        )
    }
}

/// The slim Dusk bar pinned over a conversation, so the thread and its tickets have the room.
struct CoachCompactHeader: View {
    var eyebrow: String = CoachCopy.eyebrow

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(eyebrow, role: .eyebrow)
                .accessibilityLabel(eyebrow)
                .accessibilitySortPriority(ReadingPart.eyebrow.priority)
            Text(CoachCopy.compactTitle, role: .titleLarge)
                .accessibilityAddTraits(.isHeader)
                .accessibilitySortPriority(ReadingPart.headline.priority)
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.vertical, GeneratedTokens.Spacing.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .onFieldContent()
        .background {
            EnergyField(.dusk, showsScrim: true, staticFrame: true)
                .ignoresSafeArea(edges: .top)
        }
        .accessibilityElement(children: .contain)
    }
}

/// The three questions offered to an empty thread. Tapping one puts it in the input.
struct CoachSuggestions: View {
    var suggestions: [String] = CoachCopy.suggestions
    let onPick: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            ForEach(suggestions, id: \.self) { suggestion in
                Chip(suggestion) {
                    onPick(suggestion)
                }
            }
        }
        .padding(.top, GeneratedTokens.Spacing.sm)
        .accessibilityElement(children: .contain)
    }
}

/// One turn in the conversation: quiet tool lines, the bubble, then any proposal tickets.
struct CoachMessageBubble: View {
    let message: CoachMessageItem
    let isReconnecting: Bool
    let onRetry: (String) -> Void
    let onAccept: (String) -> Void
    let onReject: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            ForEach(message.toolActivities) { activity in
                CoachQuietLine(
                    symbol: activity.status == .started ? .time : .check,
                    text: CoachCopy.toolLine(label: activity.label, finished: activity.status != .started),
                    spoken: CoachCopy.toolSpoken(label: activity.label, finished: activity.status != .started)
                )
            }
            if !message.text.isEmpty {
                Bubble(
                    message.text,
                    isPerson: message.role == .user,
                    isStreaming: message.isStreaming
                )
            } else if message.isStreaming && !isReconnecting {
                Bubble("Replying…", isStreaming: true)
            }
            if isReconnecting {
                CoachQuietLine(
                    symbol: .refresh,
                    text: "Reconnecting…",
                    spoken: "Reconnecting to the coach"
                )
            }
            ForEach(message.proposals) { item in
                CoachProposalCard(
                    item: item,
                    onAccept: { onAccept(item.id) },
                    onReject: { onReject(item.id) }
                )
            }
            if let error = message.errorMessage {
                Text(error, role: .labelLarge, colorRole: .error)
                    .fixedSize(horizontal: false, vertical: true)
                if message.canRetry {
                    Button("Try again", variant: .tonal) {
                        onRetry(message.id)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .contain)
    }
}

/// A quiet eyebrow line in the thread, for what the coach is doing.
struct CoachQuietLine: View {
    let symbol: FuelstrideSymbol
    let text: String
    let spoken: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.xs) {
            Icon(symbol, size: 12, colorRole: .secondary)
            Text(text, role: .eyebrow, colorRole: .onSurfaceVariant)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken)
    }
}

/// A proposal in the thread, as a ticket with accept and reject under its tear line.
struct CoachProposalCard: View {
    let item: CoachProposalItem
    let onAccept: () -> Void
    let onReject: () -> Void

    var body: some View {
        Ticket(
            eyebrow: "Proposal · \(kindTitle)",
            title: item.proposal.summary,
            accent: .dusk,
            acceptTitle: "Accept",
            secondaryTitle: "Reject",
            onAccept: onAccept,
            onSecondary: onReject,
            status: statusTitle,
            note: item.isBusy ? "Saving…" : nil,
            errorMessage: item.errorMessage,
            isBusy: item.isBusy
        )
    }

    private var kindTitle: String {
        switch item.proposal.kind {
        case .trainingPlan: "Training plan"
        case .mealPlan: "Meal plan"
        case .groceryList: "Grocery list"
        case .planAdjustment: "Plan change"
        }
    }

    private var statusTitle: String? {
        switch item.proposal.status {
        case .pending: nil
        case .accepted: "Accepted"
        case .rejected: "Rejected"
        }
    }
}

/// The standing note that the coach is not medical advice.
struct CoachDisclaimer: View {
    var body: some View {
        Text(
            CoachCopy.guidanceNote,
            role: .bodySmall,
            colorRole: .onSurfaceVariant
        )
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity)
    }
}

/// The input bar on glass above the tab bar, with the guidance note above the field.
struct CoachComposer: View {
    @Bindable var model: CoachViewModel
    @FocusState private var isFocused: Bool

    @Environment(\.scheme) private var scheme
    @Environment(\.energy) private var energy
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        GlassContainer {
            GlassSurface(shape: .lg) {
                VStack(spacing: GeneratedTokens.Spacing.sm) {
                    if let error = model.composerError {
                        Text(error, role: .labelMedium, colorRole: .error)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Text(CoachCopy.guidanceNote, role: .bodySmall, colorRole: .onSurfaceVariant)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack(alignment: .bottom, spacing: GeneratedTokens.Spacing.sm) {
                        field
                        sendButton
                    }
                }
                .padding(GeneratedTokens.Spacing.sm)
                .frame(maxWidth: .infinity)
            }
        }
    }

    private var field: some View {
        SwiftUI.TextField(
            "Message the coach",
            text: $model.input,
            prompt: SwiftUI.Text("Message the coach").foregroundStyle(scheme.color(.onSurfaceVariant)),
            axis: .vertical
        )
            .lineLimit(1...4)
            .textFieldStyle(.plain)
            .font(fieldFont)
            .foregroundStyle(scheme.color(.onSurface))
            .tint(scheme.accentColor(energy))
            .padding(.horizontal, GeneratedTokens.Spacing.md)
            .padding(.vertical, GeneratedTokens.Spacing.sm)
            .frame(minHeight: 48)
            .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.lg.roundedRectangle)
            .accessibilityLabel("Message the coach")
            .focused($isFocused)
    }

    private var sendButton: some View {
        SwiftUI.Button(action: send) {
            SwiftUI.Image(systemName: "arrow.up")
                .font(.system(size: 20, weight: .bold))
                .foregroundStyle(scheme.onContainerColor(energy))
                .frame(width: 48, height: 48)
                .background(scheme.containerColor(energy), in: Circle())
        }
        .buttonStyle(PressedButtonStyle())
        .disabled(!model.canSend)
        .accessibilityLabel("Send message")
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

/// The loading skeleton in the shape of the screen: the header band, then bubbles.
struct CoachLoadingView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Skeleton(height: 180, shape: .xl, label: "Loading conversation")
            HStack {
                Spacer(minLength: GeneratedTokens.Spacing.xxl)
                Skeleton(height: 56, shape: .lg, label: "Loading message")
            }
            Skeleton(height: 96, shape: .lg, label: "Loading message")
                .padding(.trailing, GeneratedTokens.Spacing.xxl)
            Skeleton(height: 120, shape: .lg, label: "Loading message")
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
