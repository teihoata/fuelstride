import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct SettingsConnectionsHealthImportTests {
    private func makeModel(
        service: FakeSettingsService,
        health: FakeSettingsHealth = FakeSettingsHealth(),
        state: SettingsScreenState<[Connection]> = .empty
    ) -> SettingsConnectionsViewModel {
        SettingsConnectionsViewModel(
            services: service,
            healthService: health,
            initialState: state
        )
    }

    @Test func healthAccessAndSyncUpdateState() async {
        let health = FakeSettingsHealth()
        health.authorizationState = .authorized
        let accessModel = makeModel(service: fakeSettingsService(), health: health)
        await accessModel.requestHealthAccess()
        #expect(health.requestCount == 1)
        #expect(accessModel.health.authorization == .authorized)
        #expect(!accessModel.isRequestingHealth)

        health.statusInfo = SettingsHealthInfo(authorization: .authorized, lastSyncAt: fixedSettingsDate)
        let syncModel = makeModel(service: fakeSettingsService(), health: health)
        health.syncResult = .success(fixedSettingsDate)
        await syncModel.syncHealthNow()
        #expect(health.syncCount == 1)
        #expect(syncModel.health.lastSyncAt == fixedSettingsDate)
        #expect(syncModel.notice?.title == "Apple Health synced")
        #expect(!syncModel.isSyncingHealth)
    }

    @Test func healthSyncAlreadyRunningShowsInfoInsteadOfError() async {
        let health = FakeSettingsHealth()
        health.syncResult = .inProgress
        let model = makeModel(service: fakeSettingsService(), health: health)
        await model.syncHealthNow()
        #expect(model.actionError == nil)
        #expect(model.notice?.kind == .info)
        #expect(model.notice?.title == "Apple Health sync is already running")
        #expect(!model.isSyncingHealth)
    }

    @Test func healthSyncFailureSetsError() async {
        let health = FakeSettingsHealth()
        health.syncResult = .failure(.message("Allow Apple Health access first."))
        let model = makeModel(service: fakeSettingsService(), health: health)
        await model.syncHealthNow()
        #expect(model.actionError == .message("Allow Apple Health access first."))
        #expect(model.notice == nil)
    }

    @Test func fileImportValidatesAndUploads() async throws {
        let service = fakeSettingsService()
        service.importResult = .success(JobAcceptedResponse(jobId: "job-1"))
        let model = makeModel(service: service, state: .empty)
        let unsupported = await model.importFile(filename: "notes.txt", data: Data("x".utf8))
        #expect(!unsupported)
        #expect(model.importError?.message == "Choose a FIT, GPX or TCX file.")
        let empty = await model.importFile(filename: "ride.fit", data: Data())
        #expect(!empty)
        #expect(model.importError?.message == "That file is empty.")

        let uploaded = await model.importFile(filename: "ride.FIT", data: Data("fit-data".utf8))
        #expect(uploaded)
        #expect(service.importBodies.count == 1)
        let body = try #require(service.importBodies.first)
        #expect(body.filename == "ride.FIT")
        #expect(body.format == .fit)
        #expect(body.contentBase64 == Data("fit-data".utf8).base64EncodedString())
        #expect(model.importMessage?.contains("ride.FIT") == true)
        #expect(model.importError == nil)
        #expect(!model.isImporting)
    }

    @Test func fileImportMapsFailureAndOffline() async {
        let service = fakeSettingsService()
        let model = makeModel(service: service, state: .empty)
        service.importResult = .failure(APIError(code: .payloadTooLarge, message: "Big"))
        let failed = await model.importFile(filename: "ride.gpx", data: Data("x".utf8))
        #expect(!failed)
        #expect(model.importError == .api(.payloadTooLarge))

        service.importResult = .offline
        let offline = await model.importFile(filename: "ride.tcx", data: Data("x".utf8))
        #expect(!offline)
        #expect(model.importError == .offline)

        model.fileReadFailed()
        #expect(model.importError?.message == "Couldn't read that file. Choose it again.")
        model.dismissImportError()
        #expect(model.importError == nil)
    }

    @Test func dismissMethodsClearMessages() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .offline
        let model = makeModel(service: service, state: .empty)
        _ = await model.beginConnect(provider: .oura)
        #expect(model.actionError == .offline)
        model.dismissActionError()
        #expect(model.actionError == nil)
        model.connectionCancelled()
        #expect(model.notice != nil)
        model.dismissNotice()
        #expect(model.notice == nil)
    }
}
