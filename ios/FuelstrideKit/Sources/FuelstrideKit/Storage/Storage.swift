import Foundation

/// Stores the signed-in session's access and refresh tokens.
public protocol TokenStore: Sendable {
    func loadTokens() async throws -> AuthTokens?
    func saveTokens(_ tokens: AuthTokens) async throws
    func clearTokens() async throws
}

/// An in-memory token store for tests and previews.
public actor InMemoryTokenStore: TokenStore {
    private var tokens: AuthTokens?

    public init(tokens: AuthTokens? = nil) {
        self.tokens = tokens
    }

    public func loadTokens() async throws -> AuthTokens? {
        tokens
    }

    public func saveTokens(_ tokens: AuthTokens) async throws {
        self.tokens = tokens
    }

    public func clearTokens() async throws {
        tokens = nil
    }
}

/// A cached API response with the time it was fetched.
public struct CachedEntry: Codable, Equatable, Sendable {
    public let data: Data
    public let fetchedAt: Date

    public init(data: Data, fetchedAt: Date) {
        self.data = data
        self.fetchedAt = fetchedAt
    }
}

/// Stores cached responses by key.
public protocol CacheStore: Sendable {
    func entry(forKey key: String) async throws -> CachedEntry?
    func set(_ entry: CachedEntry, forKey key: String) async throws
    func remove(forKey key: String) async throws
    /// Every cached entry, for features that read the synced data already on the phone.
    func allEntries() async throws -> [String: CachedEntry]
}

public extension CacheStore {
    func allEntries() async throws -> [String: CachedEntry] { [:] }
}

/// An in-memory cache store for tests and previews.
public actor InMemoryCacheStore: CacheStore {
    private var entries: [String: CachedEntry]

    public init(entries: [String: CachedEntry] = [:]) {
        self.entries = entries
    }

    public func entry(forKey key: String) async throws -> CachedEntry? {
        entries[key]
    }

    public func set(_ entry: CachedEntry, forKey key: String) async throws {
        entries[key] = entry
    }

    public func remove(forKey key: String) async throws {
        entries[key] = nil
    }

    public func allEntries() async throws -> [String: CachedEntry] {
        entries
    }
}

/// One write queued while the phone was offline.
public struct OutboxItem: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let method: String
    public let path: String
    public let body: Data?
    public let createdAt: Date
    public var attempts: Int

    public init(
        id: String = UUID().uuidString,
        method: String,
        path: String,
        body: Data? = nil,
        createdAt: Date = Date(),
        attempts: Int = 0
    ) {
        self.id = id
        self.method = method
        self.path = path
        self.body = body
        self.createdAt = createdAt
        self.attempts = attempts
    }
}

/// Queues writes made offline for later replay.
public protocol OutboxStore: Sendable {
    func enqueue(_ item: OutboxItem) async throws
    func items() async throws -> [OutboxItem]
    func remove(id: String) async throws
    func update(_ item: OutboxItem) async throws
}

/// An in-memory outbox store for tests and previews.
public actor InMemoryOutboxStore: OutboxStore {
    private var stored: [OutboxItem]

    public init(items: [OutboxItem] = []) {
        stored = items
    }

    public func enqueue(_ item: OutboxItem) async throws {
        stored.append(item)
    }

    public func items() async throws -> [OutboxItem] {
        stored.sorted { left, right in
            if left.createdAt != right.createdAt { return left.createdAt < right.createdAt }
            return left.id < right.id
        }
    }

    public func remove(id: String) async throws {
        stored.removeAll { $0.id == id }
    }

    public func update(_ item: OutboxItem) async throws {
        guard let index = stored.firstIndex(where: { $0.id == item.id }) else { return }
        stored[index] = item
    }
}

/// Persists incremental sync cursors by key.
public protocol CursorStore: Sendable {
    func cursor(for key: String) async throws -> String?
    func setCursor(_ cursor: String?, for key: String) async throws
}

/// An in-memory cursor store for tests and previews.
public actor InMemoryCursorStore: CursorStore {
    private var cursors: [String: String]

    public init(cursors: [String: String] = [:]) {
        self.cursors = cursors
    }

    public func cursor(for key: String) async throws -> String? {
        cursors[key]
    }

    public func setCursor(_ cursor: String?, for key: String) async throws {
        if let cursor {
            cursors[key] = cursor
        } else {
            cursors[key] = nil
        }
    }
}
