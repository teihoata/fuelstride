import FuelstrideDesign
import FuelstrideKit
import Observation
import SwiftUI

/// The Coach tab: one conversation with history, streamed replies and proposals.
struct CoachRootView: View {
    @Environment(AppEnvironment.self) private var environment
    @State private var model: CoachViewModel?
    @State private var isShowingAI = false

    var body: some View {
        Group {
            if let model {
                CoachContentView(model: model) {
                    isShowingAI = true
                }
            } else {
                stateScreen {
                    CoachLoadingView()
                }
            }
        }
        .navigationTitle("Coach")
        .sheet(isPresented: $isShowingAI) {
            SettingsAiKeySheet()
        }
        .task {
            await prepareAndStart()
        }
    }

    @MainActor
    private func prepareAndStart() async {
        let viewModel: CoachViewModel
        if let model {
            viewModel = model
        } else {
            let service = CoachLiveService.make(baseURL: environment.apiBaseURL)
            let created = CoachViewModel(service: service)
            model = created
            viewModel = created
        }
        await viewModel.start()
    }

    private func stateScreen<Content: View>(
        @ViewBuilder content: () -> Content
    ) -> some View {
        Screen {
            content()
            CoachDisclaimer()
        }
    }
}

/// The Coach screen states: loading, AI off, load error, empty and conversation.
struct CoachContentView: View {
    @Bindable var model: CoachViewModel
    var onConnectAI: () -> Void = {}

    @Environment(\.scheme) private var scheme

    var body: some View {
        switch model.screen {
        case .loading:
            Screen {
                CoachLoadingView()
                CoachDisclaimer()
            }
        case .noConsent:
            aiOffScreen(
                title: "AI is off",
                message: "Turn on AI processing in Settings › Privacy and data to chat with the coach. "
                    + "Nothing is sent to AI until you allow it.",
                symbol: .privacy,
                actionTitle: "Check again"
            ) {
                Task { await model.refresh() }
            }
        case .serverUnavailable:
            Screen {
                EmptyState(
                    title: "Coach is switched off",
                    message: "The coach isn't set up on this server yet. Add your own Gemini or Claude "
                        + "key, or ask the person running this server to set one up.",
                    systemImage: .coach
                )
                EnergyFilledButton(title: "Connect an AI", energy: .dusk) {
                    onConnectAI()
                }
                EnergyTextButton(title: "Try again", energy: .dusk) {
                    Task { await model.refresh() }
                }
                CoachDisclaimer()
            }
            .energy(.dusk)
        case .error(let error):
            Screen {
                ErrorState(
                    title: "Couldn't load the coach",
                    message: errorMessage(error)
                ) {
                    Task { await model.refresh() }
                }
                CoachDisclaimer()
            }
        case .empty, .content:
            conversation
        }
    }

    private func aiOffScreen(
        title: String,
        message: String,
        symbol: FuelstrideSymbol,
        actionTitle: String,
        action: @escaping () -> Void,
        retryTitle: String? = nil,
        onRetry: (() -> Void)? = nil
    ) -> some View {
        Screen {
            EmptyState(
                title: title,
                message: message,
                systemImage: symbol,
                actionTitle: actionTitle
            ) {
                action()
            }
            if let retryTitle, let onRetry {
                Button(retryTitle, variant: .text, fillsWidth: true) {
                    onRetry()
                }
            }
            CoachDisclaimer()
        }
    }

    private func errorMessage(_ error: CoachErrorState) -> String {
        switch error {
        case .offline:
            return "You're offline. Connect to the internet to see your conversation."
        case .message(let message):
            return message
        }
    }

    private var conversation: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                    if model.isStale {
                        Banner(
                            "You're offline",
                            message: "Showing your saved conversation.",
                            kind: .warning
                        )
                    }
                    if model.messages.isEmpty {
                        EmptyState(
                            title: "Ask the coach",
                            message: "Questions about your training, recovery, meals or grocery list? "
                                + "The coach reads your data and suggests changes for you to accept.",
                            systemImage: .coach
                        )
                        .padding(.top, GeneratedTokens.Spacing.xl)
                    } else {
                        ForEach(model.messages) { message in
                            CoachMessageBubble(
                                message: message,
                                isReconnecting: model.isReconnecting && message.isStreaming,
                                onRetry: { id in
                                    Task { await model.retry(messageID: id) }
                                },
                                onAccept: { id in
                                    Task { await model.acceptProposal(id: id) }
                                },
                                onReject: { id in
                                    Task { await model.rejectProposal(id: id) }
                                }
                            )
                        }
                    }
                    Color.clear
                        .frame(height: 1)
                        .id("coach-bottom")
                }
                .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                .padding(.vertical, GeneratedTokens.Spacing.md)
            }
            .onChange(of: model.messages) { _, _ in
                proxy.scrollTo("coach-bottom", anchor: .bottom)
            }
            .onChange(of: model.isReconnecting) { _, _ in
                proxy.scrollTo("coach-bottom", anchor: .bottom)
            }
            .onAppear {
                proxy.scrollTo("coach-bottom", anchor: .bottom)
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                bottomBar
            }
        }
        .background(scheme.color(.surface).ignoresSafeArea())
        .foregroundStyle(scheme.color(.onSurface))
    }

    private var bottomBar: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            if let error = model.composerError {
                HStack(alignment: .top, spacing: GeneratedTokens.Spacing.xs) {
                    Icon(.warning, size: 16, colorRole: .error)
                    Text(error, role: .labelMedium, colorRole: .error)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .accessibilityElement(children: .combine)
            }
            CoachDisclaimer()
            CoachComposer(model: model)
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.top, GeneratedTokens.Spacing.sm)
        .padding(.bottom, GeneratedTokens.Spacing.sm)
        .background(scheme.color(.surface).ignoresSafeArea(edges: .bottom))
    }
}
