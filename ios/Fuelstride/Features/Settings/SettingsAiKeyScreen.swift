import FuelstrideDesign
import FuelstrideKit
import SafariServices
import SwiftUI
import UIKit

/// The AI screen in Settings: whose key is in use, connect Gemini or Claude in three steps,
/// remove a personal key, and the privacy note.
struct SettingsAiKeyScreen: View {
    @Bindable var model: AiKeySettingsViewModel

    var body: some View {
        Group {
            switch model.loadState {
            case .loading:
                SettingsLoadingSection(title: AiKeyCopy.screenTitle)
            case .error(let failure):
                SettingsAiKeyErrorState(failure: failure) {
                    Task { await model.load() }
                }
            case .loaded:
                Screen {
                    AiKeyContentView(model: model)
                }
                .aiKeyToast(model)
            }
        }
        .navigationTitle(AiKeyCopy.screenTitle)
        .energy(.dusk)
        .task { await model.loadIfNeeded() }
    }
}

/// Presents the AI screen in a sheet from the Coach, Train, Fuel and Shop unavailable states.
struct SettingsAiKeySheet: View {
    @Environment(AppEnvironment.self) private var environment
    @Environment(\.dismiss) private var dismiss
    @State private var model: AiKeySettingsViewModel?

    var body: some View {
        NavigationStack {
            Group {
                if let model {
                    SettingsAiKeyScreen(model: model)
                } else {
                    SettingsLoadingSection(title: AiKeyCopy.screenTitle)
                        .navigationTitle(AiKeyCopy.screenTitle)
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    SwiftUI.Button("Done") { dismiss() }
                }
            }
        }
        .task {
            if model == nil {
                model = AiKeySettingsViewModel(
                    service: AppServices.apiClient(baseURL: environment.apiBaseURL)
                )
            }
            await model?.loadIfNeeded()
        }
    }
}

/// The loaded AI screen content, shared with the onboarding step.
struct AiKeyContentView: View {
    @Bindable var model: AiKeySettingsViewModel
    @Environment(\.scheme) private var scheme
    @State private var browserURL: AiKeyBrowserURL?

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            if let status = model.status {
                AiKeyHeroCard(status: status)
            }
            if let notice = model.notice {
                AiKeyNoticeBanner(notice: notice) {
                    model.dismissNotice()
                }
            }
            connectCard
            privacyNote
            if model.isPersonalKeySet {
                removeCard
            }
        }
        .energy(.dusk)
        .sheet(item: $browserURL) { item in
            SafariView(url: item.url)
                .ignoresSafeArea()
        }
        .alert(
            AiKeyCopy.removeConfirmTitle,
            isPresented: removeConfirmation
        ) {
            SwiftUI.Button(AiKeyCopy.cancelTitle, role: .cancel) {
                model.cancelRemoveKey()
            }
            SwiftUI.Button(AiKeyCopy.removeConfirmAction, role: .destructive) {
                Task { await model.confirmRemoveKey() }
            }
        } message: {
            Text(AiKeyCopy.removeConfirmMessage)
        }
    }

    private var connectCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text(AiKeyCopy.connectTitle(model.selectedProvider), role: .titleLarge)
                        .accessibilityAddTraits(.isHeader)
                    Text(
                        "Choose your provider, then follow the three steps.",
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                    SegmentedControl(
                        options: [AiProvider.gemini, AiProvider.anthropic],
                        selection: providerSelection,
                        accessibilityLabel: "AI provider"
                    ) { provider in
                        AiKeyCopy.providerName(provider)
                    }
                    .disabled(model.isSaving || model.isRemoving)
                }
                AiKeyStepRow(number: 1) {
                    Text(AiKeyCopy.getKeyStepTitle(model.selectedProvider), role: .titleMedium)
                    Text(
                        AiKeyCopy.getKeyStepDetail(model.selectedProvider),
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                    .fixedSize(horizontal: false, vertical: true)
                    Button(AiKeyCopy.getKeyActionTitle(model.selectedProvider), fillsWidth: true) {
                        openKeyPage()
                    }
                    .disabled(model.isSaving || model.isRemoving)
                }
                Divider()
                AiKeyStepRow(number: 2) {
                    Text(AiKeyCopy.pasteStepTitle, role: .titleMedium)
                    Text(
                        AiKeyCopy.pasteStepDetail,
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                    .fixedSize(horizontal: false, vertical: true)
                    AiKeyPasteButton { strings in
                        model.applyPastedKey(strings)
                    }
                    .disabled(model.isSaving || model.isRemoving)
                }
                Divider()
                AiKeyStepRow(number: 3) {
                    Text(AiKeyCopy.saveStepTitle, role: .titleMedium)
                    Text(
                        AiKeyCopy.saveStepDetail(model.selectedProvider),
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                    .fixedSize(horizontal: false, vertical: true)
                    AiKeySecureField(
                        text: $model.keyDraft,
                        isDisabled: model.isSaving || model.isRemoving
                    )
                    Button(AiKeyCopy.saveButtonTitle, fillsWidth: true) {
                        Task { await model.checkAndSave() }
                    }
                    .disabled(!model.canSave)
                    if model.isSaving {
                        SettingsProgressRow(message: model.saveProgressText)
                    }
                }
            }
        }
    }

    private var privacyNote: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(
                AiKeyCopy.privacyText(model.selectedProvider),
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
            .fixedSize(horizontal: false, vertical: true)
            if let url = AIPortal.privacyTextURL {
                Link(destination: url) {
                    Text(AiKeyCopy.privacyLinkTitle, role: .labelLarge, colorRole: .primary)
                        .frame(minHeight: 44)
                }
                .accessibilityLabel(AiKeyCopy.privacyLinkTitle)
            }
        }
    }

    private var removeCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Your key", role: .titleMedium)
                Text(
                    "Remove your personal key to stop using it. You can add it again whenever you like.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                Button(variant: .outlined, fillsWidth: true) {
                    model.requestRemoveKey()
                } label: {
                    SettingsDestructiveLabel(title: AiKeyCopy.removeButtonTitle)
                }
                .disabled(!model.canRemove)
                if model.isRemoving {
                    SettingsProgressRow(message: "Removing your key")
                }
            }
        }
    }

    private var providerSelection: Binding<AiProvider> {
        Binding(
            get: { model.selectedProvider },
            set: { model.selectProvider($0) }
        )
    }

    private var removeConfirmation: Binding<Bool> {
        Binding(
            get: { model.isShowingRemoveConfirmation },
            set: { isPresented in
                if !isPresented {
                    model.cancelRemoveKey()
                }
            }
        )
    }

    private func openKeyPage() {
        guard let url = AIPortal.keyPageURL(for: model.selectedProvider) else { return }
        browserURL = AiKeyBrowserURL(url: url)
    }
}
