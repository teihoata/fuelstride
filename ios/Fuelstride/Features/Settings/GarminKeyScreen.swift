import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The Garmin key screen in a sheet, opened from Connections and from onboarding.
struct GarminKeySheet: View {
    @Bindable var model: GarminKeyViewModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            GarminKeyScreen(model: model)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        SwiftUI.Button("Done") { dismiss() }
                            .disabled(model.isBusy)
                    }
                }
        }
        // A swipe must not close the screen while a key is being checked.
        .interactiveDismissDisabled(model.isBusy)
        .onDisappear { model.clearDraft() }
    }
}

/// Make a key on Garmin Connect, paste it, and see how the connection is doing.
struct GarminKeyScreen: View {
    @Bindable var model: GarminKeyViewModel
    @Environment(\.scenePhase) private var scenePhase
    @State private var browserURL: AiKeyBrowserURL?

    var body: some View {
        Screen {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                KeyHeroCard(eyebrow: "GARMIN", title: heroTitle, detail: heroDetail, energy: .stride)
                if let failure = model.failure {
                    Banner(
                        failure.title,
                        message: failure.message,
                        kind: failure.problem == .offline ? .warning : .error,
                        actionTitle: "Dismiss"
                    ) {
                        model.dismissFailure()
                    }
                }
                if model.showsKeyForm {
                    formCard
                } else {
                    connectedCard
                }
                if model.status != .disconnected {
                    disconnectCard
                }
                Text(GarminKeyCopy.privacyNote, role: .bodySmall, colorRole: .onSurfaceVariant)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .navigationTitle(GarminKeyCopy.screenTitle)
        .energy(.stride)
        .toast(model.message, kind: .success) {
            model.dismissMessage()
        }
        .task { await model.refresh() }
        .task(id: model.isWaitingForFirstSync) { await model.followFirstSync() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                Task { await model.refresh() }
            }
        }
        .sheet(item: $browserURL) { item in
            SafariView(url: item.url)
                .ignoresSafeArea()
        }
        .alert(GarminKeyCopy.disconnectConfirmTitle, isPresented: disconnectConfirmation) {
            SwiftUI.Button(GarminKeyCopy.cancelTitle, role: .cancel) {
                model.cancelDisconnect()
            }
            SwiftUI.Button(GarminKeyCopy.disconnectConfirmAction, role: .destructive) {
                Task { await model.confirmDisconnect() }
            }
        } message: {
            Text(GarminKeyCopy.disconnectConfirmMessage)
        }
    }

    private var heroTitle: String {
        switch model.status {
        case .needsReauth: GarminKeyCopy.expiredTitle
        case .connected, .error:
            model.isReplacing ? GarminKeyCopy.replaceTitle : GarminKeyCopy.connectedTitle
        case .disconnected: GarminKeyCopy.connectTitle
        }
    }

    private var heroDetail: String {
        switch model.status {
        case .needsReauth: GarminKeyCopy.expiredMessage
        case .error where !model.isReplacing: GarminKeyCopy.attentionMessage
        case .connected, .error:
            model.isReplacing ? GarminKeyCopy.replaceIntro : syncText
        case .disconnected: GarminKeyCopy.intro
        }
    }

    private var syncText: String {
        if let synced = model.lastSyncedAt, let text = SettingsFormat.dateTime(synced) {
            return "Last synced \(text)"
        }
        return GarminKeyCopy.firstSyncMessage
    }

    private var formCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
                AiKeyStepRow(number: 1) {
                    stepText(GarminKeyCopy.openStepTitle, GarminKeyCopy.openStepDetail)
                    Button(GarminKeyCopy.openButtonTitle, variant: .tonal, fillsWidth: true) {
                        openKeyPage()
                    }
                    .disabled(model.isBusy)
                }
                Divider()
                AiKeyStepRow(number: 2) {
                    stepText(GarminKeyCopy.lifetimeStepTitle, GarminKeyCopy.lifetimeStepDetail)
                }
                Divider()
                AiKeyStepRow(number: 3) {
                    stepText(GarminKeyCopy.copyStepTitle, GarminKeyCopy.copyStepDetail)
                }
                AiKeyPasteButton { strings in
                    model.applyPastedKey(strings)
                }
                .disabled(model.isBusy)
                AiKeySecureField(
                    text: $model.keyDraft,
                    isDisabled: model.isBusy,
                    label: GarminKeyCopy.fieldLabel,
                    prompt: GarminKeyCopy.fieldPrompt
                )
                Button(
                    model.isReplacing ? GarminKeyCopy.replaceButtonTitle : GarminKeyCopy.connectButtonTitle,
                    fillsWidth: true
                ) {
                    Task { await model.connect() }
                }
                .disabled(!model.canConnect)
                .accessibilityIdentifier("garmin-connect")
                if model.isChecking {
                    SettingsProgressRow(message: GarminKeyCopy.checkingMessage)
                }
                if model.isReplacing {
                    Button(GarminKeyCopy.keepButtonTitle, variant: .text, fillsWidth: true) {
                        model.cancelReplacing()
                    }
                    .disabled(model.isBusy)
                }
            }
        }
    }

    private func stepText(_ title: String, _ detail: String) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(title, role: .titleMedium)
                .fixedSize(horizontal: false, vertical: true)
            Text(detail, role: .bodyMedium, colorRole: .onSurfaceVariant)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var connectedCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                if model.isWaitingForFirstSync {
                    SettingsProgressRow(message: "Syncing from Garmin")
                }
                Text("Your key", role: .titleMedium)
                Text(
                    "Made a new key on Garmin Connect? Swap it in here.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                .fixedSize(horizontal: false, vertical: true)
                Button(GarminKeyCopy.replaceButtonTitle, variant: .tonal, fillsWidth: true) {
                    model.startReplacing()
                }
                .disabled(model.isBusy)
            }
        }
    }

    private var disconnectCard: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Button(variant: .outlined, fillsWidth: true) {
                model.requestDisconnect()
            } label: {
                SettingsDestructiveLabel(title: GarminKeyCopy.disconnectButtonTitle)
            }
            .disabled(model.isBusy)
            if model.isDisconnecting {
                SettingsProgressRow(message: GarminKeyCopy.disconnectingMessage)
            }
        }
    }

    private var disconnectConfirmation: Binding<Bool> {
        Binding(
            get: { model.isShowingDisconnectConfirmation },
            set: { isPresented in
                if !isPresented {
                    model.cancelDisconnect()
                }
            }
        )
    }

    private func openKeyPage() {
        guard let url = URL(string: GarminKeyCopy.keyPageURLString) else { return }
        browserURL = AiKeyBrowserURL(url: url)
    }
}
