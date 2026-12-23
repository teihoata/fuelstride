import Foundation
import Observation

/// The connection endpoints the Garmin key screen uses.
public protocol ConnectionKeyServicing: Sendable {
    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse>
    func setConnectionKey(provider: SourceId, _ body: ConnectionKeyBody) async -> APIResult<Connection>
    func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse>
}

extension APIClient: ConnectionKeyServicing {}

/// Drives the Garmin key screen: checks and saves a pasted key, follows the first sync, replaces
/// the key and disconnects.
///
/// The key draft is kept only in memory. It is cleared before the request is sent and when the
/// screen closes, and is never placed in a message or a log.
@MainActor
@Observable
public final class GarminKeyViewModel: Identifiable {
    public private(set) var status: ConnectionStatus
    public private(set) var lastSyncedAt: String?
    public private(set) var isChecking: Bool
    public private(set) var isDisconnecting: Bool
    public private(set) var isReplacing: Bool
    public private(set) var isShowingDisconnectConfirmation = false
    public private(set) var failure: GarminKeyFailure?
    /// Good news to show briefly, such as a saved key.
    public private(set) var message: String?

    /// The secure field's in-memory draft.
    public var keyDraft: String

    @ObservationIgnored private let service: any ConnectionKeyServicing
    /// Counts reads and changes, so that an answer overtaken by a later one is dropped.
    @ObservationIgnored private var generation = 0

    public init(
        service: any ConnectionKeyServicing,
        connection: Connection,
        keyDraft: String = "",
        failure: GarminKeyFailure? = nil,
        isChecking: Bool = false,
        isDisconnecting: Bool = false,
        isReplacing: Bool = false
    ) {
        self.service = service
        self.status = connection.status
        self.lastSyncedAt = connection.lastSyncedAt
        self.keyDraft = keyDraft
        self.failure = failure
        self.isChecking = isChecking
        self.isDisconnecting = isDisconnecting
        self.isReplacing = isReplacing
    }

    /// The paste-and-connect form shows until there is a working key, and while replacing one.
    public var showsKeyForm: Bool {
        status == .disconnected || status == .needsReauth || isReplacing
    }

    public var isBusy: Bool {
        isChecking || isDisconnecting
    }

    public var canConnect: Bool {
        !trimmedKey.isEmpty && !isBusy
    }

    public var isWaitingForFirstSync: Bool {
        status == .connected && lastSyncedAt == nil
    }

    private var trimmedKey: String {
        keyDraft.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Receives strings from the system PasteButton.
    public func applyPastedKey(_ strings: [String]) {
        guard !isBusy, let first = strings.first else { return }
        let trimmed = first.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        keyDraft = trimmed
        failure = nil
    }

    /// Sends the key for the server to check with Garmin.
    @discardableResult
    public func connect() async -> Bool {
        guard canConnect else { return false }
        let key = trimmedKey
        keyDraft = ""
        failure = nil
        message = nil
        generation += 1
        isChecking = true
        defer { isChecking = false }
        switch await service.setConnectionKey(provider: .garmin, ConnectionKeyBody(apiKey: key)) {
        case .success(let connection):
            apply(connection)
            isReplacing = false
            message = GarminKeyCopy.savedMessage
            return true
        case .failure(let error):
            failure = GarminKeyFailure(action: .checking, problem: GarminKeyProblem(error))
        case .offline:
            failure = GarminKeyFailure(action: .checking, problem: .offline)
        }
        return false
    }

    /// Reads the connection again, so an expired key or a finished sync shows.
    public func refresh() async {
        guard !isBusy else { return }
        generation += 1
        let asked = generation
        let result = await service.listConnections(query: PaginationQuery())
        // A key saved or removed, or a later read, while this was in flight is newer than the answer.
        guard asked == generation else { return }
        switch result {
        case .success(let page):
            if let connection = page.items.first(where: { $0.provider == .garmin }) {
                apply(connection)
            }
            if failure?.action == .refreshing {
                failure = nil
            }
        case .failure(let error):
            if failure == nil {
                failure = GarminKeyFailure(action: .refreshing, problem: GarminKeyProblem(error))
            }
        case .offline:
            if failure == nil {
                failure = GarminKeyFailure(action: .refreshing, problem: .offline)
            }
        }
    }

    /// Checks every few seconds until the first sync has finished, for up to `attempts` tries.
    public func followFirstSync(
        attempts: Int = 24,
        pause: @Sendable () async throws -> Void = { try await Task.sleep(for: .seconds(5)) }
    ) async {
        var remaining = attempts
        while isWaitingForFirstSync && remaining > 0 {
            do {
                try await pause()
            } catch {
                return
            }
            await refresh()
            remaining -= 1
        }
    }

    public func startReplacing() {
        guard !isBusy else { return }
        isReplacing = true
        failure = nil
        message = nil
    }

    public func cancelReplacing() {
        guard !isBusy else { return }
        isReplacing = false
        keyDraft = ""
        failure = nil
    }

    public func requestDisconnect() {
        guard !isBusy else { return }
        isShowingDisconnectConfirmation = true
    }

    public func cancelDisconnect() {
        isShowingDisconnectConfirmation = false
    }

    @discardableResult
    public func confirmDisconnect() async -> Bool {
        isShowingDisconnectConfirmation = false
        guard !isBusy else { return false }
        failure = nil
        message = nil
        generation += 1
        isDisconnecting = true
        defer { isDisconnecting = false }
        switch await service.deleteConnection(provider: .garmin) {
        case .success:
            status = .disconnected
            lastSyncedAt = nil
            isReplacing = false
            keyDraft = ""
            message = GarminKeyCopy.disconnectedMessage
            return true
        case .failure(let error):
            failure = GarminKeyFailure(action: .disconnecting, problem: GarminKeyProblem(error))
        case .offline:
            failure = GarminKeyFailure(action: .disconnecting, problem: .offline)
        }
        return false
    }

    public func dismissMessage() {
        message = nil
    }

    public func dismissFailure() {
        failure = nil
    }

    /// Forgets anything typed or pasted when the screen closes.
    public func clearDraft() {
        keyDraft = ""
    }

    private func apply(_ connection: Connection) {
        status = connection.status
        lastSyncedAt = connection.lastSyncedAt
    }
}
