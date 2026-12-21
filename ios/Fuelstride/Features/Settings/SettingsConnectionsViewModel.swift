import Foundation
import FuelstrideDesign
import FuelstrideKit
import Observation

/// Drives the Connections screen: Apple Health, cloud providers and file import.
@MainActor
@Observable
final class SettingsConnectionsViewModel {
    @ObservationIgnored private let services: any SettingsService
    @ObservationIgnored private let healthService: any SettingsHealthService
    @ObservationIgnored private var hasLoaded: Bool

    private(set) var state: SettingsScreenState<[Connection]>
    private(set) var health: SettingsHealthInfo
    private(set) var isConnecting: SourceId?
    private(set) var isDisconnecting: SourceId?
    private(set) var isCompletingConnection = false
    private(set) var pendingAuthorization: ProviderAuthorizationRequest?
    private(set) var isRequestingHealth = false
    private(set) var isSyncingHealth = false
    private(set) var isImporting = false
    private(set) var notice: SettingsNotice?
    private(set) var actionError: SettingsError?
    private(set) var importMessage: String?
    private(set) var importError: SettingsError?

    init(
        services: any SettingsService,
        healthService: any SettingsHealthService,
        initialState: SettingsScreenState<[Connection]>? = nil,
        initialHealth: SettingsHealthInfo = SettingsHealthInfo(
            authorization: .notDetermined,
            lastSyncAt: nil
        )
    ) {
        self.services = services
        self.healthService = healthService
        self.state = initialState ?? .loading
        self.health = initialHealth
        self.hasLoaded = initialState != nil
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        state = .loading
        actionError = nil
        health = await healthService.status()
        let result = await services.listConnections(query: PaginationQuery())
        switch result {
        case .success(let page):
            let visible = Self.sorted(Self.visible(page.items))
            state = visible.isEmpty ? .empty : .content(visible, isStale: false)
        case .failure(let error):
            state = .error(.api(error.code))
        case .offline:
            state = .error(.offline)
        }
    }

    // MARK: - Cloud providers

    /// Starts a provider connection and returns the URL to open in the system browser.
    func beginConnect(provider: SourceId) async -> ProviderAuthorizationRequest? {
        guard isConnecting == nil, !isCompletingConnection, pendingAuthorization == nil else {
            return nil
        }
        actionError = nil
        notice = nil
        isConnecting = provider
        defer { isConnecting = nil }
        let result = await services.startConnection(provider: provider)
        switch result {
        case .success(let response):
            guard let url = URL(string: response.authorizationUrl),
                  url.scheme != nil,
                  url.host() != nil
            else {
                actionError = .message("The connection link was invalid. Try again.")
                return nil
            }
            let request = ProviderAuthorizationRequest(
                provider: provider,
                authorizationURL: url,
                state: response.state
            )
            pendingAuthorization = request
            return request
        case .failure(let error):
            actionError = .api(error.code)
            return nil
        case .offline:
            actionError = .offline
            return nil
        }
    }

    /// Called when the browser session is dismissed without a callback.
    func connectionCancelled() {
        pendingAuthorization = nil
        actionError = nil
        notice = SettingsNotice(
            kind: .info,
            title: "Connection cancelled",
            message: "You can try connecting again whenever you're ready."
        )
    }

    /// Handles the `fuelstride://connections/callback` URL returned by the browser session.
    func handleCallback(_ url: URL) async {
        actionError = nil
        notice = nil
        guard let pending = pendingAuthorization else {
            actionError = .message("Start connecting again from Settings.")
            return
        }
        switch SettingsCallbackParser.parse(url: url, pending: pending) {
        case .failure(let error):
            pendingAuthorization = nil
            actionError = .message(error.message)
        case .success(.authorization(let provider, let code, let state)):
            pendingAuthorization = nil
            isCompletingConnection = true
            defer { isCompletingConnection = false }
            let result = await services.connectionCallback(
                provider: provider,
                code: code,
                state: state,
                error: nil
            )
            switch result {
            case .success(let connection):
                upsert(connection)
                notice = SettingsNotice(
                    kind: .success,
                    title: "\(SettingsLabels.sourceName(provider)) is connected"
                )
            case .failure(let error):
                actionError = .api(error.code)
            case .offline:
                actionError = .offline
            }
        case .success(.failure(let provider, let error, let state)):
            pendingAuthorization = nil
            isCompletingConnection = true
            defer { isCompletingConnection = false }
            let result = await services.connectionCallback(
                provider: provider,
                code: nil,
                state: state,
                error: error
            )
            if case .success(let connection) = result {
                upsert(connection)
            }
            actionError = .message(
                "Couldn't connect \(SettingsLabels.sourceName(provider)). Try again."
            )
        }
    }

    func disconnect(provider: SourceId) async {
        guard isDisconnecting == nil else { return }
        actionError = nil
        notice = nil
        isDisconnecting = provider
        defer { isDisconnecting = nil }
        let result = await services.deleteConnection(provider: provider)
        switch result {
        case .success:
            markDisconnected(provider: provider)
            notice = SettingsNotice(
                kind: .success,
                title: "\(SettingsLabels.sourceName(provider)) disconnected"
            )
            await refreshAfterDisconnect()
        case .failure(let error):
            actionError = .api(error.code)
        case .offline:
            actionError = .offline
        }
    }

    // MARK: - Apple Health

    func requestHealthAccess() async {
        guard !isRequestingHealth else { return }
        isRequestingHealth = true
        defer { isRequestingHealth = false }
        let authorization = await healthService.requestAuthorization()
        health = SettingsHealthInfo(authorization: authorization, lastSyncAt: health.lastSyncAt)
    }

    func syncHealthNow() async {
        guard !isSyncingHealth else { return }
        actionError = nil
        notice = nil
        isSyncingHealth = true
        defer { isSyncingHealth = false }
        switch await healthService.syncNow() {
        case .success(let date):
            let latest = date ?? health.lastSyncAt
            health = SettingsHealthInfo(authorization: health.authorization, lastSyncAt: latest)
            notice = SettingsNotice(kind: .success, title: "Apple Health synced")
        case .failure(let error):
            actionError = error
        }
    }

    // MARK: - File import

    /// Uploads a FIT, GPX or TCX file. Returns true when the job is accepted.
    @discardableResult
    func importFile(filename: String, data: Data) async -> Bool {
        guard !isImporting else { return false }
        importError = nil
        importMessage = nil
        let name = filename.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let format = SettingsFormat.importFormat(for: name) else {
            importError = .message("Choose a FIT, GPX or TCX file.")
            return false
        }
        guard !data.isEmpty else {
            importError = .message("That file is empty.")
            return false
        }
        isImporting = true
        defer { isImporting = false }
        let body = ImportFileBody(
            filename: name,
            format: format,
            contentBase64: data.base64EncodedString()
        )
        switch await services.importFile(body) {
        case .success:
            importMessage = "We're importing \(name). Its workouts will appear when it's ready."
            return true
        case .failure(let error):
            importError = .api(error.code)
            return false
        case .offline:
            importError = .offline
            return false
        }
    }

    func fileReadFailed() {
        importMessage = nil
        importError = .message("Couldn't read that file. Choose it again.")
    }

    func dismissNotice() {
        notice = nil
    }

    func dismissActionError() {
        actionError = nil
    }

    func dismissImportError() {
        importError = nil
    }

    // MARK: - Helpers

    static func visible(_ connections: [Connection]) -> [Connection] {
        connections.filter { connection in
            CloudProviderCatalog.isCloud(connection.provider)
                && (connection.available || connection.status != .disconnected)
        }
    }

    static func sorted(_ connections: [Connection]) -> [Connection] {
        connections.sorted { left, right in
            let leftIndex = CloudProviderCatalog.providers.firstIndex(of: left.provider) ?? Int.max
            let rightIndex = CloudProviderCatalog.providers.firstIndex(of: right.provider) ?? Int.max
            if leftIndex != rightIndex {
                return leftIndex < rightIndex
            }
            return left.provider.rawValue < right.provider.rawValue
        }
    }

    private func upsert(_ connection: Connection) {
        switch state {
        case .content(var connections, let isStale):
            if let index = connections.firstIndex(where: { $0.provider == connection.provider }) {
                connections[index] = connection
            } else if connection.available {
                connections.append(connection)
            }
            let sorted = Self.sorted(connections)
            state = sorted.isEmpty ? .empty : .content(sorted, isStale: isStale)
        case .empty:
            if connection.available {
                state = .content([connection], isStale: false)
            }
        case .loading, .error:
            break
        }
    }

    private func markDisconnected(provider: SourceId) {
        guard case .content(var connections, let isStale) = state else { return }
        guard let index = connections.firstIndex(where: { $0.provider == provider }) else {
            return
        }
        if let copy = Self.disconnectedCopy(of: connections[index]) {
            connections[index] = copy
        } else {
            connections.remove(at: index)
        }
        let visible = Self.sorted(Self.visible(connections))
        state = visible.isEmpty ? .empty : .content(visible, isStale: isStale)
    }

    private static func disconnectedCopy(of connection: Connection) -> Connection? {
        var object: [String: JSONValue] = [
            "provider": .string(connection.provider.rawValue),
            "status": .string(ConnectionStatus.disconnected.rawValue),
            "available": .bool(connection.available),
            "attribution": connection.attribution.map(JSONValue.string) ?? .null
        ]
        if let connectedAt = connection.connectedAt {
            object["connectedAt"] = .string(connectedAt)
        }
        if let lastSyncedAt = connection.lastSyncedAt {
            object["lastSyncedAt"] = .string(lastSyncedAt)
        }
        guard let data = try? JSONEncoder().encode(JSONValue.object(object)) else {
            return nil
        }
        return try? StrictJSONDecoder().decode(Connection.self, from: data)
    }

    /// Refreshes the list after a disconnect, keeping the local state if the refresh fails.
    private func refreshAfterDisconnect() async {
        let result = await services.listConnections(query: PaginationQuery())
        guard case .success(let page) = result else { return }
        let visible = Self.sorted(Self.visible(page.items))
        state = visible.isEmpty ? .empty : .content(visible, isStale: false)
    }
}
