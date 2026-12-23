import Foundation
import Observation

/// What a finished import put in, for the screen to show.
public struct HealthImportSummary: Equatable, Sendable {
    public var workouts: Int
    public var nights: Int
    public var measurements: Int
    public var firstDate: Date?
    public var lastDate: Date?

    public init(workouts: Int, nights: Int, measurements: Int, firstDate: Date?, lastDate: Date?) {
        self.workouts = workouts
        self.nights = nights
        self.measurements = measurements
        self.firstDate = firstDate
        self.lastDate = lastDate
    }

    /// `01/03/2026 to 22/12/2026`, or nil with no dates.
    public var dateRange: String? {
        guard let firstDate, let lastDate else { return nil }
        let from = Formatters.formatDate(firstDate)
        let to = Formatters.formatDate(lastDate)
        return from == to ? from : "\(from) to \(to)"
    }
}

public enum HealthImportPhase: Equatable, Sendable {
    /// The steps to make the file, and the button to choose it.
    case instructions
    case choosingPeriod
    case reading(share: Double)
    case sending(sent: Int, total: Int)
    /// Sending stopped part way and can carry on.
    case stopped(HealthImportUpload.Stop, sent: Int, total: Int)
    case finished(HealthImportSummary)
    case nothingFound(HealthExportPeriod)
    case wrongFile(String)
    case cancelled(sent: Int, total: Int)

    /// True while leaving the screen would stop work.
    public var isWorking: Bool {
        switch self {
        case .reading, .sending: true
        default: false
        }
    }
}

/// Drives an Apple Health export import: choose the zip, choose a period, read it on the phone,
/// send it, and say what was added.
@MainActor
@Observable
public final class HealthImportViewModel {
    public typealias UserID = @Sendable () async -> APIResult<String>
    public typealias Read = @Sendable (URL, Date?, @escaping @Sendable (Double) -> Void) throws -> HealthExportData

    public private(set) var phase: HealthImportPhase
    public var period: HealthExportPeriod = .lastYear

    @ObservationIgnored private let userID: UserID
    @ObservationIgnored private let send: HealthImportUpload.Send
    @ObservationIgnored private let sleep: HealthImportUpload.Sleep
    @ObservationIgnored private let read: Read
    @ObservationIgnored private let now: @Sendable () -> Date
    @ObservationIgnored private var file: URL?
    @ObservationIgnored private var isAccessing = false
    @ObservationIgnored private var task: Task<Void, Never>?
    /// Counts runs, so a cancelled run can't write over the screen that replaced it.
    @ObservationIgnored private var generation = 0
    @ObservationIgnored private var upload: HealthImportUpload?
    @ObservationIgnored private var data: HealthExportData?

    public init(
        userID: @escaping UserID,
        send: @escaping HealthImportUpload.Send,
        sleep: @escaping HealthImportUpload.Sleep = { seconds in
            try await Task.sleep(nanoseconds: UInt64(max(0, seconds) * 1_000_000_000))
        },
        read: @escaping Read = HealthImportViewModel.readFile,
        now: @escaping @Sendable () -> Date = { Date() },
        initialPhase: HealthImportPhase = .instructions
    ) {
        self.userID = userID
        self.send = send
        self.sleep = sleep
        self.read = read
        self.now = now
        self.phase = initialPhase
    }

    public convenience init(api: APIClient, initialPhase: HealthImportPhase = .instructions) {
        self.init(
            userID: {
                switch await api.getMe() {
                case .success(let me): .success(me.user.id)
                case .failure(let error): .failure(error)
                case .offline: .offline
                }
            },
            send: { await api.ingestHealthBatch($0, idempotencyKey: $1) },
            initialPhase: initialPhase
        )
    }

    /// Takes the file the person chose and checks it is a Health export.
    public func choose(_ url: URL) {
        discard()
        file = url
        #if canImport(Darwin)
        isAccessing = url.startAccessingSecurityScopedResource()
        #endif
        do {
            try Self.coordinated(url) { try HealthExportReader.validate(url: $0) }
            phase = .choosingPeriod
        } catch {
            releaseFile()
            phase = .wrongFile(Self.message(for: error))
        }
    }

    public func fileChoiceFailed() {
        discard()
        phase = .wrongFile(HealthExportError.unreadable.message)
    }

    /// Reads and sends the chosen period.
    public func start() {
        guard phase == .choosingPeriod, let url = file else { return }
        phase = .reading(share: 0)
        let cutoff = period.cutoff(now: now(), calendar: .current)
        let chosen = period
        let read = self.read
        let run = generation
        let report: @Sendable (Double) -> Void = { [weak self] share in
            Task { @MainActor in self?.report(share: share, run: run) }
        }
        task = Task { [weak self] in
            let worker = Task.detached(priority: .userInitiated) {
                try read(url, cutoff, report)
            }
            let result = await withTaskCancellationHandler {
                await worker.result
            } onCancel: {
                worker.cancel()
            }
            guard let self, self.generation == run else { return }
            // Everything needed is in memory now, so a temporary copy can go.
            self.releaseFile()
            switch result {
            case .success(let data) where data.isEmpty:
                self.phase = .nothingFound(chosen)
            case .success(let data):
                self.data = data
                await self.sendData(run: run)
            case .failure(let error):
                self.phase = .wrongFile(Self.message(for: error))
            }
        }
    }

    /// Carries on sending after a stop.
    public func retry() {
        guard case .stopped = phase else { return }
        let run = generation
        phase = .sending(sent: upload?.sentBatches ?? 0, total: upload?.totalBatches ?? 0)
        task = Task { [weak self] in await self?.sendData(run: run) }
    }

    public func cancel() {
        // The screen has the live count: `upload` is only updated when a run ends.
        let (sent, total) = switch phase {
        case .sending(let sent, let total), .stopped(_, let sent, let total): (sent, total)
        default: (0, 0)
        }
        discard()
        phase = .cancelled(sent: sent, total: total)
    }

    /// Back to the start, dropping anything read.
    public func reset() {
        discard()
        phase = .instructions
    }

    /// Waits for the current work to end. For tests.
    public func wait() async {
        await task?.value
    }

    private func report(share: Double, run: Int) {
        guard run == generation, case .reading(let old) = phase, share > old else { return }
        phase = .reading(share: share)
    }

    private func sendData(run: Int) async {
        guard let data else { return }
        if upload == nil {
            await prepareUpload(data, run: run)
        }
        guard run == generation, var current = upload else { return }
        do {
            let stop = try await current.run(send: send, sleep: sleep) { sent, total in
                self.sent(sent, of: total, run: run)
            }
            guard run == generation else { return }
            upload = current
            if let stop {
                phase = .stopped(stop, sent: current.sentBatches, total: current.totalBatches)
            } else {
                finish(data)
            }
        } catch {
            // Cancelled: `cancel` has already set the screen.
        }
    }

    /// Asks who is signed in, which every record names.
    private func prepareUpload(_ data: HealthExportData, run: Int) async {
        let total = HealthImportUpload(data: data.batch, userId: "").totalBatches
        phase = .sending(sent: 0, total: total)
        let answer = await userID()
        guard run == generation else { return }
        switch answer {
        case .success(let id):
            upload = HealthImportUpload(data: data.batch, userId: id)
        case .failure(let error):
            phase = .stopped(.failed(error), sent: 0, total: total)
        case .offline:
            phase = .stopped(.offline, sent: 0, total: total)
        }
    }

    private func finish(_ data: HealthExportData) {
        phase = .finished(
            HealthImportSummary(
                workouts: data.workoutCount,
                nights: data.nightCount,
                measurements: data.measurementCount,
                firstDate: data.firstDate,
                lastDate: data.lastDate
            )
        )
        upload = nil
        self.data = nil
    }

    private func sent(_ sent: Int, of total: Int, run: Int) {
        guard run == generation else { return }
        phase = .sending(sent: sent, total: total)
    }

    private func discard() {
        generation += 1
        task?.cancel()
        task = nil
        upload = nil
        data = nil
        releaseFile()
    }

    private func releaseFile() {
        guard let url = file else { return }
        file = nil
        if Self.isTemporaryCopy(url) {
            try? FileManager.default.removeItem(at: url)
        }
        #if canImport(Darwin)
        if isAccessing { url.stopAccessingSecurityScopedResource() }
        #endif
        isAccessing = false
    }

    /// Whether the file is a copy the system made for this app, which must not be left behind. The
    /// person's own file is never deleted.
    nonisolated public static func isTemporaryCopy(
        _ url: URL,
        temporaryDirectory: URL = FileManager.default.temporaryDirectory,
        homeDirectory: URL = URL(fileURLWithPath: NSHomeDirectory())
    ) -> Bool {
        let path = url.resolvingSymlinksInPath().standardizedFileURL.path
        let inbox = homeDirectory.appendingPathComponent("Documents/Inbox")
        return [temporaryDirectory, inbox].contains { folder in
            path.hasPrefix(folder.resolvingSymlinksInPath().standardizedFileURL.path + "/")
        }
    }

    /// Reads under file coordination, which downloads an iCloud file first.
    nonisolated private static func coordinated<T>(_ url: URL, _ body: (URL) throws -> T) throws -> T {
        #if canImport(Darwin)
        var coordinationError: NSError?
        var result: Result<T, Error>?
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordinationError) { actual in
            result = Result { try body(actual) }
        }
        guard let result else { throw HealthExportError.unreadable }
        return try result.get()
        #else
        return try body(url)
        #endif
    }

    nonisolated public static func readFile(
        _ url: URL,
        cutoff: Date?,
        progress: @escaping @Sendable (Double) -> Void
    ) throws -> HealthExportData {
        try coordinated(url) { try HealthExportReader.read(url: $0, cutoff: cutoff, progress: progress) }
    }

    nonisolated private static func message(for error: Error) -> String {
        (error as? HealthExportError ?? .unreadable).message
    }
}
