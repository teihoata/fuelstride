import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import UniformTypeIdentifiers

/// The Connections screen: Apple Health, cloud providers and file import.
@MainActor
struct SettingsConnectionsScreen: View {
    @State private var model: SettingsConnectionsViewModel
    @State private var isShowingFileImporter = false
    @State private var keyModel: GarminKeyViewModel?
    @State private var healthImport: HealthImportRequest?
    private let authenticator: any WebAuthenticating

    init(
        model: SettingsConnectionsViewModel,
        authenticator: any WebAuthenticating = WebAuthenticator()
    ) {
        _model = State(initialValue: model)
        self.authenticator = authenticator
    }

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                SettingsLoadingSection(title: "Connections")
            case .error(let error):
                SettingsErrorState(title: "Couldn't load your connections", error: error) {
                    Task { await model.load() }
                }
            case .empty:
                connectionsScreen(connections: [], isStale: false)
            case .content(let connections, let isStale):
                connectionsScreen(connections: connections, isStale: isStale)
            }
        }
        .navigationTitle("Connections")
        .task { await model.loadIfNeeded() }
        .sheet(item: $keyModel) {
            Task { await model.refreshAfterKeyScreen() }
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

    private func connectionsScreen(connections: [Connection], isStale: Bool) -> some View {
        Screen {
            if let error = model.actionError {
                Banner(
                    "Couldn't finish that",
                    message: error.message,
                    kind: .error,
                    actionTitle: "Dismiss"
                ) {
                    model.dismissActionError()
                }
            }
            healthCard
            cloudSection(connections: connections)
            fileImportCard
            HealthImportCard { healthImport = HealthImportRequest() }
        }
        .settingsToast(
            notice: model.notice,
            onDismissNotice: { model.dismissNotice() },
            fallback: isStale ? "Showing saved connections. Connect to the internet to refresh them." : nil
        )
    }

    private var healthCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                StatusHeading {
                    HStack(spacing: GeneratedTokens.Spacing.sm) {
                        Icon(.heart, size: 20, colorRole: .primary)
                        Text("Apple Health", role: .titleMedium)
                    }
                } status: {
                    Text(model.health.statusTitle, role: .labelLarge, colorRole: statusRole)
                }
                Text(model.health.statusMessage, role: .bodyMedium, colorRole: .onSurfaceVariant)
                if model.health.authorization == .authorized {
                    Text(model.health.lastSyncText, role: .bodySmall, colorRole: .onSurfaceVariant)
                }
                healthAction
                if model.isRequestingHealth {
                    SettingsProgressRow(message: "Asking Apple Health")
                }
                if model.isSyncingHealth {
                    SettingsProgressRow(message: "Syncing Apple Health")
                }
            }
        }
    }

    @ViewBuilder
    private var healthAction: some View {
        switch model.health.authorization {
        case .authorized:
            Button("Sync now", variant: .tonal, fillsWidth: true) {
                Task { await model.syncHealthNow() }
            }
            .disabled(model.isSyncingHealth)
        case .notDetermined, .denied:
            Button("Allow Apple Health access", variant: .filled, fillsWidth: true) {
                Task { await model.requestHealthAccess() }
            }
            .disabled(model.isRequestingHealth)
        case .notAllowedForApp:
            Button("Import Health export", variant: .filled, fillsWidth: true) {
                healthImport = HealthImportRequest()
            }
        case .unavailable:
            EmptyView()
        }
    }

    private var statusRole: ColorRole {
        if model.health.authorization == .authorized {
            return .primary
        }
        if model.health.authorization == .denied {
            return .error
        }
        return .onSurfaceVariant
    }

    private func cloudSection(connections: [Connection]) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("Connected services", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            if connections.isEmpty {
                Card {
                    Text(
                        "No other services are available right now. You can still import a file below.",
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                }
            } else {
                ForEach(connections, id: \.provider) { connection in
                    connectionCard(connection)
                }
            }
            if model.isCompletingConnection {
                SettingsProgressRow(message: "Finishing connection")
            }
        }
    }

    private func connectionCard(_ connection: Connection) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                StatusHeading {
                    Text(SettingsLabels.sourceName(connection.provider), role: .titleSmall)
                } status: {
                    Text(
                        connectionStatusText(connection),
                        role: .labelLarge,
                        colorRole: connectionStatusRole(connection)
                    )
                    .accessibilityLabel(statusAccessibility(connection))
                }
                Text(policyNote(connection), role: .bodySmall, colorRole: .onSurfaceVariant)
                if let attribution = connection.attribution {
                    Text(attribution, role: .bodySmall, colorRole: .onSurfaceVariant)
                }
                if connection.status == .connected, let synced = connection.lastSyncedAt,
                   let text = SettingsFormat.dateTime(synced) {
                    Text("Last synced \(text)", role: .bodySmall, colorRole: .onSurfaceVariant)
                }
                if connection.status == .error {
                    Text("Needs attention. Try connecting again.", role: .bodySmall, colorRole: .error)
                }
                if connection.status == .needsReauth {
                    Text(reauthMessage(connection), role: .bodySmall, colorRole: .error)
                }
                connectionAction(connection)
                if model.isConnecting == connection.provider {
                    SettingsProgressRow(message: "Opening your browser")
                }
                if model.isDisconnecting == connection.provider {
                    SettingsProgressRow(message: "Disconnecting")
                }
            }
        }
    }

    private func policyNote(_ connection: Connection) -> String {
        SettingsConnectionsViewModel.usesPersonalKey(connection)
            ? GarminKeyCopy.cardNote
            : SettingsLabels.policyNote(connection.provider)
    }

    private func reauthMessage(_ connection: Connection) -> String {
        SettingsConnectionsViewModel.usesPersonalKey(connection)
            ? GarminKeyCopy.expiredMessage
            : "Needs reconnecting. Connect again to keep syncing."
    }

    private func connectionStatusText(_ connection: Connection) -> String {
        switch connection.status {
        case .connected: "Connected"
        case .needsReauth: "Needs reconnecting"
        case .error: "Needs attention"
        case .disconnected: "Not connected"
        }
    }

    private func connectionStatusRole(_ connection: Connection) -> ColorRole {
        switch connection.status {
        case .connected: .primary
        case .needsReauth: .error
        case .error: .error
        case .disconnected: .onSurfaceVariant
        }
    }

    private func statusAccessibility(_ connection: Connection) -> String {
        "\(SettingsLabels.sourceName(connection.provider)) is \(connectionStatusText(connection))"
    }

    @ViewBuilder
    private func connectionAction(_ connection: Connection) -> some View {
        if SettingsConnectionsViewModel.usesPersonalKey(connection) {
            Button(
                GarminKeyCopy.cardActionTitle(connection.status),
                variant: connection.status == .connected ? .tonal : .filled,
                fillsWidth: true
            ) {
                keyModel = model.makeKeyModel(for: connection)
            }
            .disabled(isBusy)
        } else if connection.status == .connected {
            Button("Disconnect", variant: .outlined, fillsWidth: true) {
                Task { await model.disconnect(provider: connection.provider) }
            }
            .disabled(isBusy)
        } else {
            Button("Connect", variant: .filled, fillsWidth: true) {
                connect(connection.provider)
            }
            .disabled(isBusy)
        }
    }

    private var isBusy: Bool {
        model.isConnecting != nil || model.isDisconnecting != nil || model.isCompletingConnection
    }

    private var fileImportCard: some View {
        Card {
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
                    SettingsProgressRow(message: "Uploading your file")
                }
                if let message = model.importMessage {
                    Banner("File received", message: message, kind: .success)
                }
                if let error = model.importError {
                    Banner(
                        "Couldn't import the file",
                        message: error.message,
                        kind: .error,
                        actionTitle: "Dismiss"
                    ) {
                        model.dismissImportError()
                    }
                }
            }
        }
    }

    private func connect(_ provider: SourceId) {
        Task {
            guard let request = await model.beginConnect(provider: provider) else { return }
            let callback = await authenticator.authenticate(
                url: request.authorizationURL,
                callbackScheme: SettingsCallbackParser.scheme
            )
            if let callback {
                await model.handleCallback(callback)
            } else {
                model.connectionCancelled()
            }
        }
    }
}

extension SettingsConnectionsScreen {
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
            Task { await model.importFile(filename: filename, data: data) }
        case .failure:
            model.fileReadFailed()
        }
    }
}

/// A card's title with its status beside it, or under it at accessibility text sizes so that
/// neither word is broken in two.
private struct StatusHeading<Title: View, Status: View>: View {
    @ViewBuilder let title: Title
    @ViewBuilder let status: Status

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        if dynamicTypeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                title
                status
            }
        } else {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                title
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                status
            }
        }
    }
}
