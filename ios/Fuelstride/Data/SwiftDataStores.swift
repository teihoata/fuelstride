import Foundation
import SwiftData
import FuelstrideKit

@Model
final class CachedResponseEntity {
    @Attribute(.unique) var key: String
    var data: Data
    var fetchedAt: Date

    init(key: String, data: Data, fetchedAt: Date) {
        self.key = key
        self.data = data
        self.fetchedAt = fetchedAt
    }
}

@Model
final class OutboxEntity {
    @Attribute(.unique) var id: String
    var method: String
    var path: String
    var body: Data?
    var createdAt: Date
    var attempts: Int

    init(id: String, method: String, path: String, body: Data?, createdAt: Date, attempts: Int) {
        self.id = id
        self.method = method
        self.path = path
        self.body = body
        self.createdAt = createdAt
        self.attempts = attempts
    }
}

@Model
final class CursorEntity {
    @Attribute(.unique) var key: String
    var value: String?

    init(key: String, value: String?) {
        self.key = key
        self.value = value
    }
}

/// SwiftData-backed response cache.
@MainActor
final class SwiftDataCacheStore: CacheStore {
    private let context: ModelContext

    init(container: ModelContainer) {
        context = container.mainContext
    }

    func entry(forKey key: String) async throws -> CachedEntry? {
        let target = key
        let descriptor = FetchDescriptor<CachedResponseEntity>(
            predicate: #Predicate { $0.key == target }
        )
        guard let entity = try context.fetch(descriptor).first else {
            return nil
        }
        return CachedEntry(data: entity.data, fetchedAt: entity.fetchedAt)
    }

    func set(_ entry: CachedEntry, forKey key: String) async throws {
        let target = key
        let descriptor = FetchDescriptor<CachedResponseEntity>(
            predicate: #Predicate { $0.key == target }
        )
        if let entity = try context.fetch(descriptor).first {
            entity.data = entry.data
            entity.fetchedAt = entry.fetchedAt
        } else {
            context.insert(CachedResponseEntity(
                key: key,
                data: entry.data,
                fetchedAt: entry.fetchedAt
            ))
        }
        try context.save()
    }

    func remove(forKey key: String) async throws {
        let target = key
        let descriptor = FetchDescriptor<CachedResponseEntity>(
            predicate: #Predicate { $0.key == target }
        )
        for entity in try context.fetch(descriptor) {
            context.delete(entity)
        }
        try context.save()
    }

    func allEntries() async throws -> [String: CachedEntry] {
        let entities = try context.fetch(FetchDescriptor<CachedResponseEntity>())
        var entries: [String: CachedEntry] = [:]
        for entity in entities {
            entries[entity.key] = CachedEntry(data: entity.data, fetchedAt: entity.fetchedAt)
        }
        return entries
    }
}

/// SwiftData-backed offline write queue.
@MainActor
final class SwiftDataOutboxStore: OutboxStore {
    private let context: ModelContext

    init(container: ModelContainer) {
        context = container.mainContext
    }

    func enqueue(_ item: OutboxItem) async throws {
        context.insert(OutboxEntity(
            id: item.id,
            method: item.method,
            path: item.path,
            body: item.body,
            createdAt: item.createdAt,
            attempts: item.attempts
        ))
        try context.save()
    }

    func items() async throws -> [OutboxItem] {
        let descriptor = FetchDescriptor<OutboxEntity>(
            sortBy: [SortDescriptor<OutboxEntity>(\.createdAt), SortDescriptor<OutboxEntity>(\.id)]
        )
        return try context.fetch(descriptor).map { entity in
            OutboxItem(
                id: entity.id,
                method: entity.method,
                path: entity.path,
                body: entity.body,
                createdAt: entity.createdAt,
                attempts: entity.attempts
            )
        }
    }

    func remove(id: String) async throws {
        let target = id
        let descriptor = FetchDescriptor<OutboxEntity>(
            predicate: #Predicate { $0.id == target }
        )
        for entity in try context.fetch(descriptor) {
            context.delete(entity)
        }
        try context.save()
    }

    func update(_ item: OutboxItem) async throws {
        let target = item.id
        let descriptor = FetchDescriptor<OutboxEntity>(
            predicate: #Predicate { $0.id == target }
        )
        guard let entity = try context.fetch(descriptor).first else {
            return
        }
        entity.method = item.method
        entity.path = item.path
        entity.body = item.body
        entity.createdAt = item.createdAt
        entity.attempts = item.attempts
        try context.save()
    }
}

/// SwiftData-backed incremental sync cursor store.
@MainActor
final class SwiftDataCursorStore: CursorStore {
    private let context: ModelContext

    init(container: ModelContainer) {
        context = container.mainContext
    }

    func cursor(for key: String) async throws -> String? {
        let target = key
        let descriptor = FetchDescriptor<CursorEntity>(
            predicate: #Predicate { $0.key == target }
        )
        return try context.fetch(descriptor).first?.value
    }

    func setCursor(_ cursor: String?, for key: String) async throws {
        let target = key
        let descriptor = FetchDescriptor<CursorEntity>(
            predicate: #Predicate { $0.key == target }
        )
        if let entity = try context.fetch(descriptor).first {
            if let cursor {
                entity.value = cursor
            } else {
                context.delete(entity)
            }
        } else if let cursor {
            context.insert(CursorEntity(key: key, value: cursor))
        }
        try context.save()
    }
}

/// Builds the app's SwiftData stores on one shared model container.
@MainActor
struct AppDataStores {
    let container: ModelContainer
    let cache: SwiftDataCacheStore
    let outbox: SwiftDataOutboxStore
    let cursors: SwiftDataCursorStore

    init(container: ModelContainer) {
        self.container = container
        cache = SwiftDataCacheStore(container: container)
        outbox = SwiftDataOutboxStore(container: container)
        cursors = SwiftDataCursorStore(container: container)
    }

    private static var liveStores: AppDataStores?

    /// The one on-disk store shared by every feature for the app's lifetime.
    /// Creating a second ModelContainer for the same store crashes SwiftData.
    static func live() -> AppDataStores? {
        if let liveStores {
            return liveStores
        }
        var inMemory = false
        #if DEBUG
        if UITestSupport.isActive {
            inMemory = true
        }
        #endif
        let stores = try? make(inMemory: inMemory)
        liveStores = stores
        return stores
    }

    static func make(inMemory: Bool = false) throws -> AppDataStores {
        let schema = Schema([
            CachedResponseEntity.self,
            OutboxEntity.self,
            CursorEntity.self
        ])
        let configuration = ModelConfiguration(schema: schema, isStoredInMemoryOnly: inMemory)
        let container = try ModelContainer(for: schema, configurations: [configuration])
        return AppDataStores(container: container)
    }
}
