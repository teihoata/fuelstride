import Foundation

/// Result of replaying queued offline writes.
public struct OutboxFlushResult: Equatable, Sendable {
    public let sent: Int
    public let remaining: Int
    public let stoppedOffline: Bool
    public let error: APIError?

    public init(sent: Int, remaining: Int, stoppedOffline: Bool, error: APIError? = nil) {
        self.sent = sent
        self.remaining = remaining
        self.stoppedOffline = stoppedOffline
        self.error = error
    }
}

/// Replays outbox items in order through the API client.
public struct OutboxUploader: Sendable {
    let store: any OutboxStore
    let api: APIClient

    public init(store: any OutboxStore, api: APIClient) {
        self.store = store
        self.api = api
    }

    public func flush() async -> OutboxFlushResult {
        let items = (try? await store.items()) ?? []
        var sent = 0
        var lastError: APIError?
        for (offset, item) in items.enumerated() {
            let result = await api.replay(
                method: item.method,
                path: item.path,
                bodyData: item.body
            )
            switch result {
            case .success:
                try? await store.remove(id: item.id)
                sent += 1
            case .offline:
                let remaining = (try? await store.items())?.count ?? (items.count - sent)
                return OutboxFlushResult(
                    sent: sent,
                    remaining: remaining,
                    stoppedOffline: true,
                    error: lastError
                )
            case .failure(let error):
                if Self.isPermanent(error.code) {
                    try? await store.remove(id: item.id)
                    lastError = error
                    continue
                }
                var updated = item
                updated.attempts += 1
                try? await store.update(updated)
                let remaining = (try? await store.items())?.count ?? (items.count - offset)
                return OutboxFlushResult(
                    sent: sent,
                    remaining: remaining,
                    stoppedOffline: false,
                    error: error
                )
            }
        }
        let remaining = (try? await store.items())?.count ?? (items.count - sent)
        return OutboxFlushResult(
            sent: sent,
            remaining: remaining,
            stoppedOffline: false,
            error: lastError
        )
    }

    private static func isPermanent(_ code: APIErrorCode) -> Bool {
        switch code {
        case .validationError,
             .forbidden,
             .consentRequired,
             .notFound,
             .conflict,
             .payloadTooLarge,
             .unsupportedMediaType:
            return true
        case .unauthorized,
             .rateLimited,
             .featureUnavailable,
             .upstreamError,
             .internalError:
            return false
        }
    }
}
