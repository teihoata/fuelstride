import Foundation
import Testing
@testable import FuelstrideKit

private typealias Fixture = ExportFixture

/// A stand-in for the server: keeps rows by source record id, as the real upsert does.
private actor FakeIngest {
    private(set) var rows: [String: Double] = [:]
    private(set) var requests = 0
    private(set) var sleeps: [Double] = []
    var script: [APIResult<IngestBatchResponse>] = []

    func setScript(_ script: [APIResult<IngestBatchResponse>]) { self.script = script }

    func send(_ body: IngestBatchBody) -> APIResult<IngestBatchResponse> {
        requests += 1
        if !script.isEmpty { return script.removeFirst() }
        for workout in body.workouts ?? [] { rows[workout.sourceRecordId] = workout.durationS }
        for sample in body.samples ?? [] { rows[sample.sourceRecordId] = sample.value }
        for session in body.sleep ?? [] { rows[session.sourceRecordId] = 0 }
        return .success(IngestBatchResponse(workouts: 0, samples: 0, sleep: 0))
    }

    func slept(_ seconds: Double) { sleeps.append(seconds) }
}

@MainActor
private func model(_ server: FakeIngest, userID: APIResult<String> = .success("user-1")) -> HealthImportViewModel {
    HealthImportViewModel(
        userID: { userID },
        send: { body, _ in await server.send(body) },
        sleep: { await server.slept($0) },
        now: { Date(timeIntervalSince1970: 1_797_900_000) }
    )
}

private func steps(_ value: Int, hour: Int) -> String {
    let start = String(format: "2026-12-01 %02d:00:00 +1300", hour)
    return Fixture.record("StepCount", value: "\(value)", unit: "count", start: start)
}

private func weights(_ count: Int) -> String {
    (0..<count).map { index in
        let start = String(format: "2026-11-%02d %02d:%02d:00 +1300", index / 1440 + 1, index / 60 % 24, index % 60)
        return Fixture.record("BodyMass", value: "70", unit: "kg", start: start)
    }.joined(separator: "\n")
}

@MainActor
private func run(_ model: HealthImportViewModel, _ body: String) async throws {
    model.choose(try Fixture.export(body))
    #expect(model.phase == .choosingPeriod)
    model.start()
    await model.wait()
}

private func rateLimited() -> APIResult<IngestBatchResponse> {
    .failure(APIError(code: .rateLimited, message: "slow down"))
}

@MainActor
@Suite struct HealthImportTests {
    @Test func finishesWithCountsAndDatesAndDeletesItsCopy() async throws {
        let server = FakeIngest()
        let importer = model(server)
        let url = try Fixture.export(steps(10, hour: 8))
        importer.choose(url)
        importer.start()
        await importer.wait()
        guard case .finished(let summary) = importer.phase else {
            Issue.record("not finished: \(importer.phase)")
            return
        }
        #expect(summary.measurements == 1)
        #expect(summary.workouts == 0)
        #expect(summary.dateRange == "01/12/2026")
        // The fixture is in the temporary folder, as a picker's copy is.
        #expect(!FileManager.default.fileExists(atPath: url.path))
    }

    @Test func importingAgainOrANewerExportAddsNoDuplicates() async throws {
        let server = FakeIngest()
        let first = [steps(10, hour: 8), steps(20, hour: 9), weights(2)].joined(separator: "\n")
        try await run(model(server), first)
        let once = await server.rows
        try await run(model(server), first)
        #expect(await server.rows == once)
        // Newer: the last hour has grown and there is a new one.
        let newer = [steps(10, hour: 8), steps(25, hour: 9), steps(5, hour: 10), weights(3)]
        try await run(model(server), newer.joined(separator: "\n"))
        let rows = await server.rows
        #expect(rows.count == once.count + 2)
        #expect(rows.filter { $0.key.hasPrefix("hour-steps") }.values.reduce(0, +) == 40)
    }

    @Test func sendsInBatchesOfFiveHundredAndPaces() async throws {
        let server = FakeIngest()
        try await run(model(server), weights(1201))
        #expect(await server.requests == 3)
        #expect(await server.rows.count == 1201)
        #expect(await server.sleeps == [0.7, 0.7])
    }

    @Test func waitsOutARateLimit() async throws {
        let server = FakeIngest()
        await server.setScript([rateLimited(), rateLimited()])
        let importer = model(server)
        try await run(importer, steps(1, hour: 8))
        #expect(await server.sleeps == [30, 30])
        #expect(await server.rows.count == 1)
    }

    @Test func offlineStopsAndCarriesOnFromWhereItWas() async throws {
        let server = FakeIngest()
        let importer = model(server)
        let success = APIResult.success(IngestBatchResponse(workouts: 0, samples: 500, sleep: 0))
        await server.setScript([success, .offline, .offline, .offline, .offline])
        try await run(importer, weights(700))
        #expect(importer.phase == .stopped(.offline, sent: 1, total: 2))
        importer.retry()
        await importer.wait()
        #expect(await server.rows.count == 200)
        guard case .finished = importer.phase else {
            Issue.record("not finished: \(importer.phase)")
            return
        }
    }

    @Test func aRejectedBatchStopsRatherThanSkipping() async throws {
        let server = FakeIngest()
        let error = APIError(code: .validationError, message: "no")
        await server.setScript([.failure(error)])
        let importer = model(server)
        try await run(importer, steps(1, hour: 8))
        #expect(importer.phase == .stopped(.failed(error), sent: 0, total: 1))
        #expect(await server.requests == 1)
    }

    @Test func offlineBeforeSendingCanBeRetried() async throws {
        let server = FakeIngest()
        let importer = model(server, userID: .offline)
        try await run(importer, steps(1, hour: 8))
        #expect(importer.phase == .stopped(.offline, sent: 0, total: 1))
    }

    @Test func nothingInThePeriodIsSaidPlainly() async throws {
        let server = FakeIngest()
        let importer = model(server)
        importer.period = .last90Days
        let old = Fixture.record("BodyMass", value: "70", unit: "kg", start: "2020-01-01 07:00:00 +1300")
        try await run(importer, old)
        #expect(importer.phase == .nothingFound(.last90Days))
        #expect(await server.requests == 0)
    }

    @Test func aWrongFileIsRefusedBeforeChoosingAPeriod() throws {
        let importer = model(FakeIngest())
        importer.choose(try Fixture.zip([("photo.jpg", "x")]))
        #expect(importer.phase == .wrongFile(HealthExportError.notAHealthExport.message))
    }

    @Test func cancellingWhileReadingSendsNothing() async throws {
        let server = FakeIngest()
        let importer = model(server)
        importer.choose(try Fixture.export(steps(1, hour: 8)))
        importer.start()
        importer.cancel()
        await importer.wait()
        #expect(importer.phase == .cancelled(sent: 0, total: 0))
        #expect(await server.requests == 0)
    }

    @Test func cancellingWhileSendingSaysWhatWasAlreadyAdded() async throws {
        let server = FakeIngest()
        let gate = AsyncStream<Void>.makeStream()
        // The pause between batches never ends, so the cancel lands with one batch sent.
        let importer = HealthImportViewModel(
            userID: { .success("user-1") },
            send: { body, _ in await server.send(body) },
            sleep: { _ in
                gate.continuation.yield()
                try await Task.sleep(nanoseconds: 60_000_000_000)
            },
            now: { Date(timeIntervalSince1970: 1_797_900_000) }
        )
        importer.choose(try Fixture.export(weights(700)))
        importer.start()
        for await _ in gate.stream { break }
        importer.cancel()
        #expect(importer.phase == .cancelled(sent: 1, total: 2))
    }

    @Test func onlyTheSystemsCopiesAreDeleted() {
        let temporary = URL(fileURLWithPath: "/app/tmp")
        let home = URL(fileURLWithPath: "/app")
        func isCopy(_ path: String) -> Bool {
            HealthImportViewModel.isTemporaryCopy(
                URL(fileURLWithPath: path), temporaryDirectory: temporary, homeDirectory: home
            )
        }
        #expect(isCopy("/app/tmp/nz.fuelstride-Inbox/export.zip"))
        #expect(isCopy("/app/Documents/Inbox/export.zip"))
        #expect(!isCopy("/app/Documents/export.zip"))
        #expect(!isCopy("/files/export.zip"))
    }
}

@Suite struct HealthHourlyTests {
    @Test func changedHoursCoverNewSamplesAndAFortnightAfterADeletion() {
        let start = Date(timeIntervalSince1970: 7200)
        let added = [(start: start, end: start.addingTimeInterval(3600))]
        let now = Date(timeIntervalSince1970: 1_800_000_000)
        #expect(HealthHourly.changedHours(added: added, hasDeletions: false, now: now) == [7200])
        #expect(HealthHourly.changedHours(added: [], hasDeletions: true, now: now).count == 14 * 24 + 1)
    }

    @Test func onlyAnUnentitledAppIsToldHealthIsNotAvailableToIt() {
        let refused = HealthSourceError.fromHealthKit(domain: "com.apple.healthkit", code: 4, description: "x")
        #expect(refused == .notAllowedForApp)
        let locked = HealthSourceError.fromHealthKit(domain: "com.apple.healthkit", code: 6, description: "x")
        #expect(locked == .queryFailed("x"))
    }
}
