import Foundation
import Testing
@testable import FuelstrideKit

actor ProgressLog {
    var updates: [FirstSyncProgress] = []

    func append(_ update: FirstSyncProgress) {
        updates.append(update)
    }

    func values() -> [FirstSyncProgress] {
        updates
    }
}

@MainActor
@Suite struct OnboardingSetupCheckRunnerTests {
    private func makePage() throws -> ConnectionListResponse {
        let items = [
            try makeConnection(provider: .oura, status: .connected, available: true),
            try makeConnection(provider: .garmin, status: .disconnected, available: true),
            try makeConnection(provider: .strava, status: .connected, available: false),
            try makeConnection(provider: .appleHealth, status: .connected, available: true)
        ]
        return ConnectionListResponse(items: items, nextCursor: nil)
    }

    @Test func successReportsStagesAndBuildsTheSummary() async throws {
        let me = try onboardingFixture("get-me.response.json", as: MeResponse.self)
        let consent = try onboardingFixture("get-consent.response.json", as: Consent.self)
        let account = StubAccountService(
            meResult: .success(me),
            consentResult: .success(consent)
        )
        let connections = StubConnectionsService(listResult: .success(try makePage()))
        let runner = OnboardingSetupCheckRunner(account: account, connections: connections)
        let log = ProgressLog()
        let context = FirstSyncContext(
            healthPermission: .requested,
            connectedProviders: [.oura],
            aiProcessing: true
        )
        let result = await runner.run(context: context) { update in
            await log.append(update)
        }

        guard case .success(let summary) = result else {
            Issue.record("Expected a successful setup check")
            return
        }
        #expect(summary.healthPermission == .requested)
        #expect(summary.connectedProviders == [.oura])
        #expect(summary.aiProcessing)
        let updates = await log.values()
        #expect(updates.count == 5)
        #expect(updates.first?.stage == "account")
        #expect(updates.last?.stage == "done")
        #expect(updates.last?.fraction == 1)
        #expect(zip(updates, updates.dropFirst()).allSatisfy { $0.fraction <= $1.fraction })
        #expect(await account.getMeCalls == 1)
        #expect(await account.getConsentCalls == 1)
        #expect(await connections.listCalls == 1)
    }

    @Test func accountFailureAndOfflineStopTheRun() async {
        let offlineAccount = StubAccountService(meResult: .offline)
        let offlineRunner = OnboardingSetupCheckRunner(
            account: offlineAccount,
            connections: StubConnectionsService()
        )
        let log = ProgressLog()
        let offline = await offlineRunner.run(
            context: FirstSyncContext(
                healthPermission: .notAsked,
                connectedProviders: [],
                aiProcessing: false
            )
        ) { update in
            await log.append(update)
        }
        #expect(offline == .failure(.offline))
        #expect(await log.values().count == 1)

        let failingAccount = StubAccountService(meResult: .failure(stubAPIError(.upstreamError)))
        let failingRunner = OnboardingSetupCheckRunner(
            account: failingAccount,
            connections: StubConnectionsService()
        )
        let failed = await failingRunner.run(
            context: FirstSyncContext(
                healthPermission: .declined,
                connectedProviders: [],
                aiProcessing: false
            )
        ) { _ in }
        #expect(failed == .failure(.api(.upstreamError)))
    }

    @Test func connectionsAndConsentFailuresStopTheRun() async throws {
        let me = try onboardingFixture("get-me.response.json", as: MeResponse.self)
        let account = StubAccountService(
            meResult: .success(me),
            consentResult: .success(try onboardingFixture("get-consent.response.json", as: Consent.self))
        )
        let offlineConnections = StubConnectionsService(listResult: .offline)
        let connectionsRunner = OnboardingSetupCheckRunner(
            account: account,
            connections: offlineConnections
        )
        let connectionsResult = await connectionsRunner.run(
            context: FirstSyncContext(
                healthPermission: .requested,
                connectedProviders: [],
                aiProcessing: true
            )
        ) { _ in }
        #expect(connectionsResult == .failure(.offline))
        #expect(await account.getConsentCalls == 0)

        let consentAccount = StubAccountService(
            meResult: .success(me),
            consentResult: .failure(stubAPIError(.internalError))
        )
        let consentRunner = OnboardingSetupCheckRunner(
            account: consentAccount,
            connections: StubConnectionsService(listResult: .success(try makePage()))
        )
        let consentResult = await consentRunner.run(
            context: FirstSyncContext(
                healthPermission: .requested,
                connectedProviders: [],
                aiProcessing: true
            )
        ) { _ in }
        #expect(consentResult == .failure(.api(.internalError)))
    }
}
