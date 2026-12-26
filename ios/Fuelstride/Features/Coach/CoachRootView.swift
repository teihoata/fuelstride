import FuelstrideDesign
import FuelstrideKit
import Observation
import SwiftUI

/// The Coach tab: picks the server coach, the iPhone on-device coach, or Connect an AI.
struct CoachRootView: View {
    @Environment(AppEnvironment.self) private var environment
    @State private var root: CoachRootModel?
    @State private var isShowingAI = false

    var body: some View {
        Group {
            if let root {
                content(root)
            } else {
                stateScreen {
                    CoachLoadingView()
                }
            }
        }
        .energy(.dusk)
        .navigationTitle("Coach")
        .sheet(
            isPresented: $isShowingAI,
            onDismiss: { Task { await root?.reload() } },
            content: { SettingsAiKeySheet() }
        )
        .onReceive(NotificationCenter.default.publisher(for: AppServices.planChanged)) { _ in
            Task { await root?.reload() }
        }
        .task {
            await prepareAndStart()
        }
    }

    @ViewBuilder
    private func content(_ root: CoachRootModel) -> some View {
        switch root.phase {
        case .loading:
            stateScreen {
                CoachLoadingView()
            }
        case .noConsent:
            CoachNoConsentScreen {
                Task { await root.reload() }
            }
        case .error(let error):
            Screen {
                ErrorState(
                    title: error == .offline ? "You're offline" : "Couldn't load the coach",
                    message: errorMessage(error)
                ) {
                    Task { await root.reload() }
                }
                CoachDisclaimer()
            }
        case .server(let model):
            CoachContentView(model: model) {
                isShowingAI = true
            }
            .task(id: CoachDraft.shared.text) {
                if let draft = CoachDraft.shared.take() { model.input = draft }
            }
        case .onDevice(let model):
            OnDeviceCoachScreen(
                model: model,
                onConnectAI: { isShowingAI = true },
                onCheckAgain: { Task { await root.reload() } }
            )
            .task(id: CoachDraft.shared.text) {
                if let draft = CoachDraft.shared.take() { model.input = draft }
            }
        case .unavailable(let availability):
            OnDeviceCoachUnavailableScreen(
                availability: availability,
                onConnectAI: { isShowingAI = true },
                onRetry: { Task { await root.reload() } }
            )
        }
    }

    @MainActor
    private func prepareAndStart() async {
        let model: CoachRootModel
        if let root {
            model = root
        } else {
            let stores = AppDataStores.live()
            let cache: any CacheStore = stores?.cache ?? InMemoryCacheStore()
            let service = CoachLiveService.make(baseURL: environment.apiBaseURL, cache: cache)
            let onDevice = CoachOnDeviceFactory(
                cache: cache,
                store: FileOnDeviceCoachConversationStore.live()
            )
            let created = CoachRootModel(service: service, onDevice: onDevice)
            root = created
            model = created
        }
        await model.start()
    }

    private func stateScreen<Content: View>(
        @ViewBuilder content: () -> Content
    ) -> some View {
        Screen {
            content()
            CoachDisclaimer()
        }
    }

    private func errorMessage(_ error: CoachErrorState) -> String {
        switch error {
        case .offline:
            return "Connect to the internet to see your conversation."
        case .message(let message):
            return message
        }
    }
}

/// The Coach screen states: loading, AI off, load error, empty and conversation.
struct CoachContentView: View {
    @Bindable var model: CoachViewModel
    var onConnectAI: () -> Void = {}

    @Environment(\.scheme) private var scheme

    var body: some View {
        Group {
            switch model.screen {
            case .loading:
                Screen {
                    CoachLoadingView()
                }
            case .noConsent:
                aiOffScreen(
                    title: "AI is off",
                    message: "Turn on AI processing in Settings › Privacy and data to chat with the coach. "
                        + "Nothing is sent to AI until you allow it.",
                    actionTitle: "Check again"
                ) {
                    Task { await model.refresh() }
                }
            case .serverUnavailable:
                aiOffScreen(
                    title: "Coach is switched off",
                    message: "The coach isn't set up on this server yet. Add your own Gemini or Claude "
                        + "key, or ask the person running this server to set one up.",
                    actionTitle: "Connect an AI",
                    action: onConnectAI,
                    retryTitle: "Try again"
                ) {
                    Task { await model.refresh() }
                }
            case .error(let error):
                Screen {
                    ErrorState(
                        title: error == .offline ? "You're offline" : "Couldn't load the coach",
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
        .energy(.dusk)
        .navigationBarTitleDisplayMode(.inline)
        // The header carries the title, so the conversation has no system bar above it.
        .toolbar(hasHeader ? .hidden : .automatic, for: .navigationBar)
    }

    private var hasHeader: Bool {
        model.screen == .empty || model.screen == .content
    }

    private func aiOffScreen(
        title: String,
        message: String,
        actionTitle: String,
        action: @escaping () -> Void,
        retryTitle: String? = nil,
        onRetry: (() -> Void)? = nil
    ) -> some View {
        Screen {
            EmptyState(
                title: title,
                message: message,
                actionTitle: actionTitle,
                shape: .scallop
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
            return "Connect to the internet to see your conversation."
        case .message(let message):
            return message
        }
    }

    private var conversation: some View {
        GeometryReader { geometry in
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                        if model.messages.isEmpty {
                            CoachHeader(
                                eyebrow: model.engineEyebrow,
                                topInset: geometry.safeAreaInsets.top,
                                minHeight: geometry.size.height * 0.42
                            )
                        }
                        Group {
                            if model.messages.isEmpty {
                                CoachSuggestions { suggestion in
                                    model.input = suggestion
                                }
                            } else {
                                thread
                            }
                        }
                        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                        Color.clear
                            .frame(height: 1)
                            .id("coach-bottom")
                    }
                    // Clear of the compact bar; the empty header runs to the top edge.
                    .padding(.top, model.messages.isEmpty ? 0 : GeneratedTokens.Spacing.md)
                    .padding(.bottom, GeneratedTokens.Spacing.sm)
                }
                // The keyboard covers the tab bar, so scrolling has to put it away.
                .scrollDismissesKeyboard(.immediately)
                .onChange(of: model.messages) { _, _ in
                    proxy.scrollTo("coach-bottom", anchor: .bottom)
                }
                .onChange(of: model.isReconnecting) { _, _ in
                    proxy.scrollTo("coach-bottom", anchor: .bottom)
                }
                // A conversation opens at its newest turn. The input bar's inset is only known
                // after the first layout, so scroll once that has happened.
                .task {
                    try? await Task.sleep(for: .milliseconds(100))
                    if !model.messages.isEmpty {
                        proxy.scrollTo("coach-bottom", anchor: .bottom)
                    }
                }
                .safeAreaInset(edge: .top, spacing: 0) {
                    if !model.messages.isEmpty {
                        CoachCompactHeader(eyebrow: model.engineEyebrow)
                    }
                }
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    bottomBar
                }
            }
        }
        .background(scheme.color(.surface).ignoresSafeArea())
        .foregroundStyle(scheme.color(.onSurface))
    }

    private var thread: some View {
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

    private var bottomBar: some View {
        VStack(spacing: GeneratedTokens.Spacing.sm) {
            if let failure = model.refreshFailure {
                RefreshNotice(failure: failure) {
                    Task { await model.refresh() }
                }
            }
            CoachComposer(model: model)
        }
        .padding(.horizontal, GeneratedTokens.Spacing.md)
        .padding(.bottom, GeneratedTokens.Spacing.sm)
    }
}
