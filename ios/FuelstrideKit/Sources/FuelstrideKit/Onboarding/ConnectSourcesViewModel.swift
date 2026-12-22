import Foundation
import Observation

/// The loading state of the available cloud providers.
public enum ConnectionsLoadState: Equatable, Sendable {
    case idle
    case loading
    case loaded([Connection])
    case empty
    case offline
    case error(OnboardingError)
}

/// Drives the Connect sources step: Apple Health permission, cloud providers and file import.
@MainActor
@Observable
public final class ConnectSourcesViewModel {
    public private(set) var connectionsState: ConnectionsLoadState = .idle
    public private(set) var healthStatus: HealthPermissionStatus
    public private(set) var isRequestingHealth = false
    public private(set) var healthError: OnboardingError?
    public private(set) var isConnecting: SourceId?
    public private(set) var actionError: OnboardingError?
    public private(set) var actionMessage: String?
    public private(set) var authorizationURL: URL?
    public private(set) var isImporting = false
    public private(set) var importMessage: String?
    public private(set) var importError: OnboardingError?
    public private(set) var importedFileNames: [String]

    @ObservationIgnored private let connections: any OnboardingConnectionsService
    @ObservationIgnored private let health: any HealthSource
    @ObservationIgnored private let store: any OnboardingProgressStore
    @ObservationIgnored private let initialProgress: OnboardingProgress

    public init(
        connections: any OnboardingConnectionsService,
        health: any HealthSource,
        store: any OnboardingProgressStore,
        initialProgress: OnboardingProgress = OnboardingProgress()
    ) {
        self.connections = connections
        self.health = health
        self.store = store
        self.initialProgress = initialProgress
        self.healthStatus = initialProgress.healthPermission
        self.importedFileNames = initialProgress.importedFileNames
    }

    /// The available cloud connections, when loaded.
    public var availableConnections: [Connection] {
        if case .loaded(let items) = connectionsState {
            return items
        }
        return []
    }

    /// The error text for the health permission request, if any.
    public var healthErrorMessage: String? {
        healthError?.message
    }

    /// The error text for connecting a provider, if any.
    public var actionErrorMessage: String? {
        actionError?.message
    }

    /// The error text for importing a file, if any.
    public var importErrorMessage: String? {
        importError?.message
    }

    /// Loads available cloud providers the first time the step appears.
    public func loadConnectionsIfNeeded() async {
        if case .idle = connectionsState {
            await loadConnections()
        }
    }

    /// Fetches providers from the API and keeps only available cloud sources.
    public func loadConnections() async {
        if case .loading = connectionsState {
            return
        }
        connectionsState = .loading
        actionError = nil
        let result = await connections.listConnections(query: PaginationQuery())
        switch result {
        case .success(let page):
            show(page.items)
        case .failure(let apiError):
            connectionsState = .error(.api(apiError.code))
        case .offline:
            connectionsState = .offline
        }
    }

    /// The Garmin key screen for a provider that connects with a personal key.
    public func keyModel(for connection: Connection) -> GarminKeyViewModel {
        GarminKeyViewModel(service: connections, connection: connection)
    }

    /// Reads the list again after the key screen closes, keeping the rows on screen.
    public func refreshConnections() async {
        if case .success(let page) = await connections.listConnections(query: PaginationQuery()) {
            show(page.items)
        }
    }

    private func show(_ items: [Connection]) {
        let available = items.filter { $0.available && CloudProviderCatalog.isCloud($0.provider) }
        let sorted = available.sorted { left, right in
            let leftIndex = CloudProviderCatalog.providers.firstIndex(of: left.provider) ?? Int.max
            let rightIndex = CloudProviderCatalog.providers.firstIndex(of: right.provider) ?? Int.max
            if leftIndex != rightIndex {
                return leftIndex < rightIndex
            }
            return left.provider.rawValue < right.provider.rawValue
        }
        connectionsState = sorted.isEmpty ? .empty : .loaded(sorted)
        let connected = sorted.filter { $0.status == .connected }.map(\.provider)
        persist { progress in
            progress.availableProviders = sorted.map(\.provider)
            progress.connectedProviders = connected
        }
    }

    /// Asks the health store for permission through the HealthSource boundary.
    public func requestHealthAccess() async {
        guard !isRequestingHealth else { return }
        healthError = nil
        isRequestingHealth = true
        defer { isRequestingHealth = false }
        do {
            let status = try await health.requestAuthorization()
            healthStatus = status
            persist { progress in
                progress.healthPermission = status
            }
        } catch HealthSourceError.notAllowedForApp {
            healthError = .healthNotAllowedForApp
        } catch {
            healthError = .healthPermissionFailed
        }
    }

    /// Starts a provider connection and returns the URL to open in the system browser.
    public func connect(provider: SourceId) async -> URL? {
        guard isConnecting == nil else { return nil }
        actionError = nil
        actionMessage = nil
        authorizationURL = nil
        isConnecting = provider
        defer { isConnecting = nil }
        let result = await connections.startConnection(provider: provider)
        switch result {
        case .success(let response):
            guard let url = URL(string: response.authorizationUrl) else {
                actionError = .custom("The connection link was invalid. Try again.")
                return nil
            }
            authorizationURL = url
            let name = OnboardingLabels.sourceName(provider)
            actionMessage = "Finish connecting \(name) in your browser, then tap Check again."
            return url
        case .failure(let apiError):
            actionError = .api(apiError.code)
            return nil
        case .offline:
            actionError = .offline
            return nil
        }
    }

    /// Uploads a FIT, GPX or TCX file for import. Returns true when the job is accepted.
    public func importFile(filename: String, data: Data) async -> Bool {
        guard !isImporting else { return false }
        importError = nil
        importMessage = nil
        let trimmedName = filename.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let format = Self.format(for: trimmedName) else {
            importError = .invalidFile("Choose a FIT, GPX or TCX file.")
            return false
        }
        guard !data.isEmpty else {
            importError = .invalidFile("That file is empty.")
            return false
        }
        isImporting = true
        defer { isImporting = false }
        let body = ImportFileBody(
            filename: trimmedName,
            format: format,
            contentBase64: data.base64EncodedString()
        )
        let result = await connections.importFile(body)
        switch result {
        case .success:
            if !importedFileNames.contains(trimmedName) {
                importedFileNames.append(trimmedName)
            }
            let names = importedFileNames
            persist { progress in
                progress.importedFileNames = names
            }
            importMessage = "We're importing \(trimmedName). Its workouts will appear when it's ready."
            return true
        case .failure(let apiError):
            importError = .api(apiError.code)
            return false
        case .offline:
            importError = .offline
            return false
        }
    }

    /// Notes that the person's chosen file couldn't be read from the picker.
    public func fileReadFailed() {
        importMessage = nil
        importError = .invalidFile("Couldn't read that file. Choose it again.")
    }

    /// Moves on to AI consent. Returns true when the step is saved.
    public func continueToConsent() -> Bool {
        persist { progress in
            progress.currentStep = .aiConsent
        }
        return true
    }

    /// The import format for a filename, or nil when unsupported.
    public static func format(for filename: String) -> ImportFormat? {
        let ext = (filename as NSString).pathExtension.lowercased()
        return switch ext {
        case "fit": .fit
        case "gpx": .gpx
        case "tcx": .tcx
        default: nil
        }
    }

    private func persist(_ mutate: (inout OnboardingProgress) -> Void) {
        _ = persistOnboardingProgress(store: store, fallback: initialProgress, mutate: mutate)
    }
}
