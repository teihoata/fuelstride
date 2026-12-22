import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import UIKit

/// The Privacy and data screen: AI consent, export and data deletion.
@MainActor
struct SettingsPrivacyScreen: View {
    @State private var model: SettingsPrivacyViewModel

    init(model: SettingsPrivacyViewModel) {
        _model = State(initialValue: model)
    }

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                SettingsLoadingSection(title: "Privacy and data")
            case .empty:
                Screen {
                    EmptyState(
                        title: "No sources to choose",
                        message: "Connect a source in Connections, then come back to choose what AI can use.",
                        systemImage: .privacy,
                        actionTitle: "Try again"
                    ) {
                        Task { await model.load() }
                    }
                }
            case .error(let error):
                SettingsErrorState(title: "Couldn't load privacy settings", error: error) {
                    Task { await model.load() }
                }
            case .content:
                contentScreen
            }
        }
        .navigationTitle("Privacy and data")
        .task { await model.loadIfNeeded() }
        .sheet(item: exportFileBinding) { file in
            SettingsShareSheet(url: file.url)
        }
        .alert("Delete your account and data?", isPresented: deleteConfirmation) {
            SwiftUI.Button("Cancel", role: .cancel) {
                model.cancelDeleteData()
            }
            SwiftUI.Button("Delete everything", role: .destructive) {
                Task { await model.confirmDeleteData() }
            }
        } message: {
            Text(
                "This permanently deletes your account and all of your data, including workouts, plans, "
                    + "meals, grocery lists and prices. This can't be undone."
            )
        }
    }

    private var contentScreen: some View {
        Screen {
            consentCard
            exportCard
            deleteCard
        }
        .settingsToast(notice: model.notice) { model.dismissNotice() }
    }

    private var consentCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("AI features", role: .titleMedium)
                Text(
                    "If you turn AI on, Fuelstride sends data from the sources you choose to "
                        + "Anthropic's Claude API or Google's Gemini API to write training plans, "
                        + "meal plans and coach replies. It sends only what each request needs. "
                        + "With your own key, data goes to that provider under your account and its "
                        + "terms; a free Gemini key may let Google use prompts to improve its products. "
                        + "On an iPhone that supports Apple Intelligence, the coach can run on the "
                        + "phone with no key; its conversation and data summary stay on your phone and "
                        + "are deleted when you sign out or delete your account.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                Switch(
                    "Use AI features",
                    isOn: Binding(
                        get: { model.aiProcessing },
                        set: { model.setAIProcessing($0) }
                    ),
                    accessibilityLabel: "Use AI features"
                )
                if model.withheldSources.contains(.strava) {
                    Banner(
                        "Strava stays private",
                        message: "Strava data is shown to you only, never sent to AI, and kept 7 days.",
                        kind: .info
                    )
                }
                Text("Sources you allow", role: .titleSmall)
                ForEach(model.sources, id: \.self) { source in
                    sourceToggle(source)
                    if source != model.sources.last {
                        Divider()
                    }
                }
                if let message = model.validationMessage {
                    SettingsFieldError(message: message)
                }
                if let error = model.saveError {
                    Banner(
                        "Couldn't save your choice",
                        message: error.message,
                        kind: .error
                    )
                }
                Button("Save changes", variant: .filled, fillsWidth: true) {
                    Task { await model.saveConsent() }
                }
                .disabled(model.isSaving)
                if model.isSaving {
                    SettingsProgressRow(message: "Saving your choice")
                }
            }
        }
    }

    private func sourceToggle(_ source: SourceId) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Switch(
                SettingsLabels.sourceName(source),
                isOn: Binding(
                    get: { model.isSelected(source) },
                    set: { model.setSource(source, isOn: $0) }
                ),
                accessibilityLabel: "Use \(SettingsLabels.sourceName(source)) data with AI"
            )
            Text(
                SettingsLabels.aiSourceNote(source),
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
        }
    }

    private var exportCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Export my data", role: .titleMedium)
                Text(
                    "Get a copy of everything Fuelstride holds for you as a JSON file, including "
                        + "workouts, recovery, plans, recipes, grocery lists and prices.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                Button("Export my data", variant: .tonal, fillsWidth: true) {
                    Task { await model.exportData() }
                }
                .disabled(model.isExporting)
                if model.isExporting {
                    SettingsProgressRow(message: "Preparing your export")
                }
                if let error = model.exportError {
                    Banner(
                        "Couldn't export your data",
                        message: error.message,
                        kind: .error
                    )
                }
            }
        }
    }

    private var deleteCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Delete my data", role: .titleMedium)
                Text(
                    "Deleting your data deletes your Fuelstride account and everything in it: "
                        + "workouts, recovery, plans, meals, grocery lists, prices and tokens. "
                        + "This can't be undone.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                Button(variant: .outlined, fillsWidth: true) {
                    model.requestDeleteData()
                } label: {
                    SettingsDestructiveLabel(title: "Delete my data")
                }
                .disabled(model.isDeleting)
                if model.isDeleting {
                    SettingsProgressRow(message: "Deleting your data")
                }
                if let error = model.deleteError {
                    Banner(
                        "Couldn't delete your data",
                        message: error.message,
                        kind: .error
                    )
                }
            }
        }
    }

    private var exportFileBinding: Binding<SettingsExportFile?> {
        Binding(
            get: { model.exportFile },
            set: { file in
                if file == nil {
                    model.dismissExport()
                }
            }
        )
    }

    private var deleteConfirmation: Binding<Bool> {
        Binding(
            get: { model.isShowingDeleteConfirmation },
            set: { isPresented in
                if !isPresented {
                    model.cancelDeleteData()
                }
            }
        )
    }
}

/// Presents the system share sheet for the exported JSON file.
struct SettingsShareSheet: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [url], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
