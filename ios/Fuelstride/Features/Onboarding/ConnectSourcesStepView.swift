import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import UniformTypeIdentifiers

/// Connect sources: Apple Health permission, available cloud providers and file import.
struct ConnectSourcesStepView: View {
    @Bindable var model: ConnectSourcesViewModel
    let canGoBack: Bool
    let onBack: () -> Void
    let onContinue: () -> Void
    let onSignInAgain: () -> Void

    @Environment(\.openURL) private var openURL
    @State private var isShowingFileImporter = false
    @State private var keyModel: GarminKeyViewModel?
    @State private var healthImport: HealthImportRequest?

    var body: some View {
        OnboardingStepScaffold(
            step: .connectSources,
            subtitle: "Use your own workouts and health data. You can change these later in Settings.",
            canGoBack: canGoBack,
            onBack: onBack,
            offlineMessage: model.connectionsState == .offline
                ? "You're offline. Connect to check services, or continue and add them later."
                : nil
        ) {
            appleHealthSection
            cloudProvidersSection
            fileImportSection
            HealthImportCard { healthImport = HealthImportRequest() }
            Button("Continue", variant: .filled, fillsWidth: true) {
                if model.continueToConsent() {
                    onContinue()
                }
            }
        }
        .task { await model.loadConnectionsIfNeeded() }
        .sheet(item: $keyModel) {
            Task { @MainActor in await model.refreshConnections() }
        } content: { keyModel in
            GarminKeySheet(model: keyModel)
        }
        .fileImporter(
            isPresented: $isShowingFileImporter,
            allowedContentTypes: [.data]
        ) { result in
            handleFileImport(result)
        }
        .healthImportSheet($healthImport)
    }

    private var appleHealthSection: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    Icon(.heart, size: 20, colorRole: .primary)
                    Text("Apple Health", role: .titleMedium)
                }
                Text(
                    "Fuelstride reads your workouts, heart rate, sleep, steps, VO2 max and body "
                        + "measurements from Apple Health to build and adjust your training plan. "
                        + "It reads nothing else.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                if model.healthError != .healthNotAllowedForApp {
                    healthControl
                }
                if model.isRequestingHealth {
                    OnboardingLoadingRow(message: "Asking Apple Health")
                }
                if model.healthError == .healthNotAllowedForApp {
                    Banner(
                        "Apple Health isn't available",
                        message: OnboardingError.healthNotAllowedForApp.message,
                        kind: .info,
                        actionTitle: "Import an export"
                    ) {
                        healthImport = HealthImportRequest()
                    }
                } else if let error = model.healthError {
                    Banner(
                        "Couldn't ask Apple Health",
                        message: error.message,
                        kind: .error,
                        actionTitle: "Try again"
                    ) {
                        Task { @MainActor in await model.requestHealthAccess() }
                    }
                }
            }
        }
    }

    @ViewBuilder
    private var healthControl: some View {
        switch model.healthStatus {
        case .notAsked:
            Button("Allow Apple Health access", variant: .filled, fillsWidth: true) {
                Task { @MainActor in await model.requestHealthAccess() }
            }
            .disabled(model.isRequestingHealth)
        case .requested:
            Banner(
                "Apple Health permission asked",
                message: "You chose what Fuelstride can read in Apple Health. "
                    + "You can change this in the Health app.",
                kind: .success
            )
        case .declined:
            Banner(
                "Apple Health wasn't connected",
                message: "You can turn it on later in Settings.",
                kind: .warning
            )
        case .unavailable:
            Banner(
                "Apple Health isn't available",
                message: "This device doesn't provide Apple Health data.",
                kind: .info
            )
        }
    }

    private var cloudProvidersSection: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("Connected services", role: .titleMedium)
            connectionsContent
            if let message = model.actionMessage {
                Banner("Finish connecting in your browser", message: message, kind: .info)
            }
            OnboardingErrorBanner(
                "Couldn't start that connection",
                error: model.actionError,
                onSignInAgain: onSignInAgain
            )
        }
    }

    @ViewBuilder
    private var connectionsContent: some View {
        switch model.connectionsState {
        case .idle, .loading:
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Skeleton(width: 180, height: 20, label: "Loading services")
                Skeleton(height: 56, shape: .md, label: "Loading services")
            }
        case .empty:
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text(
                    "No other services are available right now. You can add one later in Settings.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                Button("Check again", variant: .tonal) {
                    Task { @MainActor in await model.loadConnections() }
                }
            }
        case .loaded(let connections):
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                ForEach(connections, id: \.provider) { connection in
                    connectionRow(connection)
                }
                Button("Check again", variant: .text) {
                    Task { @MainActor in await model.loadConnections() }
                }
            }
        case .offline:
            Button("Try again", variant: .tonal) {
                Task { @MainActor in await model.loadConnections() }
            }
        case .error(let error):
            OnboardingErrorBanner(
                "Couldn't load services",
                error: error,
                retryTitle: "Try again",
                onRetry: {
                    Task { @MainActor in await model.loadConnections() }
                },
                onSignInAgain: onSignInAgain
            )
        }
    }

    private func connectionRow(_ connection: Connection) -> some View {
        let usesKey = connection.provider == .garmin && connection.connectMethod == .apiKey
        return Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    Text(OnboardingLabels.sourceName(connection.provider), role: .titleSmall)
                    Spacer(minLength: 0)
                    if connection.status == .connected {
                        Icon(.success, size: 18, colorRole: .primary)
                    }
                }
                Text(
                    usesKey ? GarminKeyCopy.cardNote : CloudProviderCatalog.policyNote(connection.provider),
                    role: .bodySmall,
                    colorRole: .onSurfaceVariant
                )
                if let attribution = connection.attribution, usesKey {
                    Text(attribution, role: .bodySmall, colorRole: .onSurfaceVariant)
                }
                if connection.status == .needsReauth && usesKey {
                    Text(GarminKeyCopy.expiredMessage, role: .bodySmall, colorRole: .error)
                }
                if connection.status == .connected {
                    Text("Connected", role: .labelLarge, colorRole: .primary)
                } else if connection.status == .error {
                    Text("Needs attention. Try connecting again.", role: .bodySmall, colorRole: .error)
                }
                Button(
                    usesKey
                        ? GarminKeyCopy.cardActionTitle(connection.status)
                        : connection.status == .connected ? "Reconnect" : "Connect",
                    variant: .outlined,
                    fillsWidth: true
                ) {
                    if usesKey {
                        keyModel = model.keyModel(for: connection)
                    } else {
                        connect(connection.provider)
                    }
                }
                .disabled(model.isConnecting != nil)
                if model.isConnecting == connection.provider {
                    OnboardingLoadingRow(message: "Opening your browser")
                }
            }
        }
    }

    private var fileImportSection: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("Import a file", role: .titleMedium)
            Text(
                "Already have a FIT, GPX or TCX export? Choose it and we'll add your workouts.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            Button("Choose file", variant: .tonal, fillsWidth: true) {
                isShowingFileImporter = true
            }
            .disabled(model.isImporting)
            if model.isImporting {
                OnboardingLoadingRow(message: "Uploading your file")
            }
            if let message = model.importMessage {
                Banner("File received", message: message, kind: .success)
            }
            OnboardingErrorBanner(
                "Couldn't import the file",
                error: model.importError,
                onSignInAgain: onSignInAgain
            )
            if !model.importedFileNames.isEmpty {
                OnboardingFieldNote("Imported: \(model.importedFileNames.joined(separator: ", "))")
            }
        }
    }

    private func connect(_ provider: SourceId) {
        Task { @MainActor in
            if let url = await model.connect(provider: provider) {
                openURL(url)
            }
        }
    }

    private func handleFileImport(_ result: Result<URL, Error>) {
        switch result {
        case .success(let url):
            // A zip is an Apple Health export: it is read on the phone, never uploaded.
            if url.pathExtension.lowercased() == "zip" {
                healthImport = HealthImportRequest(file: url)
                return
            }
            let accessing = url.startAccessingSecurityScopedResource()
            defer {
                if accessing {
                    url.stopAccessingSecurityScopedResource()
                }
            }
            guard let data = try? Data(contentsOf: url) else {
                model.fileReadFailed()
                return
            }
            let filename = url.lastPathComponent
            Task { @MainActor in
                _ = await model.importFile(filename: filename, data: data)
            }
        case .failure:
            model.fileReadFailed()
        }
    }
}
