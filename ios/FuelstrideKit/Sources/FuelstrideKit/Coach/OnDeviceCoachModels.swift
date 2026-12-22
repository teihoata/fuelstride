import Foundation

/// Errors the on-device runtime reports to the Kit.
public enum OnDeviceCoachError: Error, Equatable, Sendable {
    case contextExceeded
    case rateLimited
    case refused
    case modelNotReady
    case failed
    case messageTooLong
}

/// One fresh model session. A session keeps its transcript on the device; the conversation model
/// replaces it with a new one when the conversation is too long.
public protocol OnDeviceCoachSession: AnyObject, Sendable {
    func streamResponse(to prompt: String) -> AsyncThrowingStream<String, Error>
}

/// The device model behind the controller. The app target wraps Apple's Foundation Models
/// framework behind this protocol; tests supply a fake.
public protocol OnDeviceCoachRuntime: Sendable {
    var availability: OnDeviceCoachAvailability { get }
    var contextSize: Int { get }
    func tokenCount(for text: String) async -> Int
    func makeSession(instructions: String) -> any OnDeviceCoachSession
}

/// One message in the on-device coach's conversation, stored on the phone only.
public struct OnDeviceCoachMessage: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let role: CoachMessageRole
    public var text: String
    public var offersConnectAI: Bool
    public var isNotice: Bool
    public var errorMessage: String?
    public var canRetry: Bool
    public var isStreaming: Bool

    public init(
        id: String,
        role: CoachMessageRole,
        text: String,
        offersConnectAI: Bool = false,
        isNotice: Bool = false,
        errorMessage: String? = nil,
        canRetry: Bool = false,
        isStreaming: Bool = false
    ) {
        self.id = id
        self.role = role
        self.text = text
        self.offersConnectAI = offersConnectAI
        self.isNotice = isNotice
        self.errorMessage = errorMessage
        self.canRetry = canRetry
        self.isStreaming = isStreaming
    }
}

/// Persists the on-device conversation in the app's own store.
public protocol OnDeviceCoachConversationStore: Sendable {
    func load() async -> [OnDeviceCoachMessage]
    func save(_ messages: [OnDeviceCoachMessage]) async
    func clear() async
}

/// An in-memory store for tests and previews.
public actor InMemoryOnDeviceCoachConversationStore: OnDeviceCoachConversationStore {
    private var messages: [OnDeviceCoachMessage]

    public init(messages: [OnDeviceCoachMessage] = []) {
        self.messages = messages
    }

    public func load() async -> [OnDeviceCoachMessage] {
        messages
    }

    public func save(_ messages: [OnDeviceCoachMessage]) async {
        self.messages = messages
    }

    public func clear() async {
        messages = []
    }
}

/// A small JSON file in the app's Application Support directory. It never leaves the phone and is
/// deleted on sign-out and account deletion.
public final class FileOnDeviceCoachConversationStore: OnDeviceCoachConversationStore, @unchecked Sendable {
    private let url: URL
    private let lock = NSLock()

    public init(url: URL) {
        self.url = url
    }

    public static func live() -> FileOnDeviceCoachConversationStore {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
        return FileOnDeviceCoachConversationStore(
            url: base
                .appendingPathComponent("Fuelstride", isDirectory: true)
                .appendingPathComponent("on-device-coach.json", isDirectory: false)
        )
    }

    public func load() async -> [OnDeviceCoachMessage] {
        loadSynchronously()
    }

    public func save(_ messages: [OnDeviceCoachMessage]) async {
        saveSynchronously(messages)
    }

    public func clear() async {
        clearSynchronously()
    }

    /// Clears the stored conversation immediately, for sign-out and account deletion.
    public func clearSynchronously() {
        lock.lock()
        defer { lock.unlock() }
        try? FileManager.default.removeItem(at: url)
    }

    private func loadSynchronously() -> [OnDeviceCoachMessage] {
        lock.lock()
        defer { lock.unlock() }
        return loadUnlocked()
    }

    private func saveSynchronously(_ messages: [OnDeviceCoachMessage]) {
        lock.lock()
        defer { lock.unlock() }
        saveUnlocked(messages)
    }

    private func loadUnlocked() -> [OnDeviceCoachMessage] {
        guard let data = try? Data(contentsOf: url),
              let messages = try? JSONDecoder().decode([OnDeviceCoachMessage].self, from: data)
        else { return [] }
        return messages
    }

    private func saveUnlocked(_ messages: [OnDeviceCoachMessage]) {
        guard let data = try? JSONEncoder().encode(messages) else { return }
        do {
            try FileManager.default.createDirectory(
                at: url.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            try data.write(to: url, options: .atomic)
        } catch {
            // The conversation is best-effort local state; a failed write must not interrupt a reply.
        }
    }
}

/// Local data the on-device coach may read. The app fills it from the phone's store and sync cache.
public struct CoachLocalData: Equatable, Sendable {
    public var consent: Consent?
    public var now: Date
    public var daily: [DailySummary]
    public var workouts: [Workout]
    public var activePlan: TrainingPlan?
    public var nutritionTargets: [NutritionTargets]
    public var mealPlan: MealPlan?
    public var recipeTitles: [String: String]
    public var groceryList: GroceryList?
    public var connectedSources: [SourceId]

    public init(
        consent: Consent?,
        now: Date,
        daily: [DailySummary] = [],
        workouts: [Workout] = [],
        activePlan: TrainingPlan? = nil,
        nutritionTargets: [NutritionTargets] = [],
        mealPlan: MealPlan? = nil,
        recipeTitles: [String: String] = [:],
        groceryList: GroceryList? = nil,
        connectedSources: [SourceId] = []
    ) {
        self.consent = consent
        self.now = now
        self.daily = daily
        self.workouts = workouts
        self.activePlan = activePlan
        self.nutritionTargets = nutritionTargets
        self.mealPlan = mealPlan
        self.recipeTitles = recipeTitles
        self.groceryList = groceryList
        self.connectedSources = connectedSources
    }
}

/// Supplies the phone's local data to the on-device coach.
public protocol CoachLocalDataProvider: Sendable {
    func loadLocalData(now: Date) async -> CoachLocalData
}
