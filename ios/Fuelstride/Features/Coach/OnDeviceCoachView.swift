import FuelstrideDesign
import FuelstrideKit
import Observation
import SwiftUI

/// The shared AI-off screen for the on-device coach.
struct CoachNoConsentScreen: View {
    var onCheckAgain: () -> Void

    var body: some View {
        Screen {
            EmptyState(
                title: "AI is off",
                message: "Turn on AI processing in Settings › Privacy and data to chat with the coach. "
                    + "Nothing is sent to AI until you allow it.",
                actionTitle: OnDeviceCoachCopy.checkingAgainTitle,
                shape: .scallop
            ) {
                onCheckAgain()
            }
            CoachDisclaimer()
        }
        .energy(.dusk)
    }
}

/// The state when the on-device model is not available: explain why in plain words and keep the
/// Connect an AI action one tap away.
struct OnDeviceCoachUnavailableScreen: View {
    let availability: OnDeviceCoachAvailability
    var onConnectAI: () -> Void
    var onRetry: () -> Void

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                Text(OnDeviceCoachCopy.eyebrow, role: .eyebrow)
                    .accessibilityLabel(OnDeviceCoachCopy.eyebrow)
                EmptyState(
                    title: OnDeviceCoachCopy.unavailableTitle(availability),
                    message: OnDeviceCoachCopy.unavailableMessage(availability),
                    actionTitle: OnDeviceCoachCopy.connectAITitle,
                    shape: .scallop
                ) {
                    onConnectAI()
                }
                Button(OnDeviceCoachCopy.retryTitle, variant: .text, fillsWidth: true) {
                    onRetry()
                }
                CoachDisclaimer()
            }
        }
        .energy(.dusk)
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// The iPhone on-device conversation: the same Coach layout as the server coach, answering from
/// the phone's own synced data with streamed bubbles and no proposals.
struct OnDeviceCoachScreen: View {
    @Bindable var model: OnDeviceCoachConversationModel
    var onConnectAI: () -> Void = {}
    var onCheckAgain: () -> Void = {}

    @Environment(\.scheme) private var scheme

    var body: some View {
        Group {
            if model.requiresConsent {
                CoachNoConsentScreen(onCheckAgain: onCheckAgain)
            } else {
                conversation
            }
        }
        .energy(.dusk)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(model.requiresConsent ? .automatic : .hidden, for: .navigationBar)
    }

    private var conversation: some View {
        GeometryReader { geometry in
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                        if model.messages.isEmpty {
                            CoachHeader(
                                eyebrow: OnDeviceCoachCopy.eyebrow,
                                detail: OnDeviceCoachCopy.detail,
                                topInset: geometry.safeAreaInsets.top,
                                minHeight: geometry.size.height * 0.42
                            )
                            CoachSuggestions(suggestions: OnDeviceCoachCopy.suggestions) { suggestion in
                                model.input = suggestion
                            }
                            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                        } else {
                            thread
                                .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                        }
                        Color.clear
                            .frame(height: 1)
                            .id("on-device-coach-bottom")
                    }
                    .padding(.top, model.messages.isEmpty ? 0 : GeneratedTokens.Spacing.md)
                    .padding(.bottom, GeneratedTokens.Spacing.sm)
                }
                // The keyboard covers the tab bar, so scrolling has to put it away.
                .scrollDismissesKeyboard(.immediately)
                .onChange(of: model.messages) { _, _ in
                    proxy.scrollTo("on-device-coach-bottom", anchor: .bottom)
                }
                .task {
                    try? await Task.sleep(for: .milliseconds(100))
                    if !model.messages.isEmpty {
                        proxy.scrollTo("on-device-coach-bottom", anchor: .bottom)
                    }
                }
                .safeAreaInset(edge: .top, spacing: 0) {
                    if !model.messages.isEmpty {
                        CoachCompactHeader(eyebrow: OnDeviceCoachCopy.eyebrow)
                    }
                }
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    OnDeviceCoachComposer(model: model)
                        .padding(.horizontal, GeneratedTokens.Spacing.md)
                        .padding(.bottom, GeneratedTokens.Spacing.sm)
                }
            }
        }
        .background(scheme.color(.surface).ignoresSafeArea())
        .foregroundStyle(scheme.color(.onSurface))
    }

    private var thread: some View {
        ForEach(model.messages) { message in
            OnDeviceCoachMessageRow(
                message: message,
                onRetry: {
                    Task { await model.retry(messageID: message.id) }
                },
                onConnectAI: onConnectAI
            )
            .id(message.id)
        }
    }
}

/// One on-device turn: a quiet restart notice, a bubble, the Connect an AI action for a
/// read-only answer, or a failed reply with retry.
struct OnDeviceCoachMessageRow: View {
    let message: OnDeviceCoachMessage
    let onRetry: () -> Void
    let onConnectAI: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            if message.isNotice {
                CoachNoticeLine(text: message.text)
            } else if !message.text.isEmpty {
                Bubble(
                    message.text,
                    isPerson: message.role == .user,
                    isStreaming: message.isStreaming
                )
            } else if message.isStreaming {
                Bubble("Replying…", isStreaming: true)
            }
            if message.offersConnectAI {
                Button(OnDeviceCoachCopy.connectAITitle, variant: .tonal) {
                    onConnectAI()
                }
            }
            if let error = message.errorMessage {
                Text(error, role: .labelLarge, colorRole: .error)
                    .fixedSize(horizontal: false, vertical: true)
                if message.canRetry {
                    Button(OnDeviceCoachCopy.retryTitle, variant: .tonal) {
                        onRetry()
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .contain)
    }
}

/// A gentle sentence-case line in the thread saying the session restarted with a short summary.
struct CoachNoticeLine: View {
    let text: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.xs) {
            Icon(.refresh, size: 12, colorRole: .secondary)
            Text(text, role: .bodySmall, colorRole: .onSurfaceVariant)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Conversation restarted. \(text)")
    }
}

/// The on-device input bar on glass, matching the server Coach composer.
struct OnDeviceCoachComposer: View {
    @Bindable var model: OnDeviceCoachConversationModel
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
