import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct OnboardingHealthImportTests {
    private func makeModel(
        connections: StubConnectionsService = StubConnectionsService(),
        health: StubHealthSource,
        progress: OnboardingProgress = OnboardingProgress(currentStep: .connectSources),
        store: InMemoryOnboardingProgressStore? = nil
    ) -> (ConnectSourcesViewModel, InMemoryOnboardingProgressStore) {
        let progressStore = store ?? InMemoryOnboardingProgressStore(progress: progress)
        let model = ConnectSourcesViewModel(
            connections: connections,
            health: health,
            store: progressStore,
            initialProgress: progress
        )
        return (model, progressStore)
    }

    @Test func healthPermissionRequestedIsSaved() async throws {
        let health = StubHealthSource(status: .requested)
        let (model, store) = makeModel(health: health)
        #expect(model.healthStatus == .notAsked)
        await model.requestHealthAccess()
        #expect(model.healthStatus == .requested)
        #expect(model.healthError == nil)
        #expect(store.load()?.healthPermission == .requested)
        #expect(await health.calls == 1)
    }

    @Test func healthPermissionDeclinedAndUnavailableAreStatuses() async {
        let declined = StubHealthSource(status: .declined)
        let (declinedModel, _) = makeModel(health: declined)
        await declinedModel.requestHealthAccess()
        #expect(declinedModel.healthStatus == .declined)
        #expect(declinedModel.healthError == nil)

        let unavailable = StubHealthSource(status: .unavailable)
        let (unavailableModel, _) = makeModel(health: unavailable)
        await unavailableModel.requestHealthAccess()
        #expect(unavailableModel.healthStatus == .unavailable)
    }

    @Test func healthPermissionFailureIsReportedAndCanBeRetried() async {
        let health = StubHealthSource(shouldThrow: true)
        let (model, store) = makeModel(health: health)
        await model.requestHealthAccess()
        #expect(model.healthError == .healthPermissionFailed)
        #expect(model.healthErrorMessage == "Couldn't ask Apple Health for permission. Try again.")
        #expect(model.healthStatus == .notAsked)
        #expect(store.load()?.healthPermission == .notAsked)
        #expect(await health.calls == 1)
    }

    @Test func healthRequestShowsLoadingUntilTheProtocolReturns() async {
        let health = StubHealthSource(status: .requested, delayNanoseconds: 80_000_000)
        let (model, _) = makeModel(health: health)
        let task = Task { await model.requestHealthAccess() }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isRequestingHealth)
        #expect(model.isRequestingHealth)
        await model.requestHealthAccess()
        #expect(model.isRequestingHealth)
        await task.value
        #expect(await health.calls == 1)
        #expect(!model.isRequestingHealth)
        #expect(model.healthStatus == .requested)
    }

    @Test func importFormatAcceptsOnlyFitGpxAndTcx() {
        #expect(ConnectSourcesViewModel.format(for: "ride.fit") == .fit)
        #expect(ConnectSourcesViewModel.format(for: "RUN.GPX") == .gpx)
        #expect(ConnectSourcesViewModel.format(for: "swim.tcx") == .tcx)
        #expect(ConnectSourcesViewModel.format(for: "notes.txt") == nil)
        #expect(ConnectSourcesViewModel.format(for: "noextension") == nil)
    }

    @Test func importingAFileUploadsBase64AndSavesTheName() async throws {
        let job = try onboardingFixture("generate-training-plan.response.json", as: JobAcceptedResponse.self)
        let connections = StubConnectionsService(importResult: .success(job))
        let (model, store) = makeModel(connections: connections, health: StubHealthSource())
        let data = Data("fit-bytes".utf8)
        let imported = await model.importFile(filename: "morning-run.fit", data: data)

        #expect(imported)
        #expect(model.importMessage?.contains("morning-run.fit") == true)
        #expect(model.importedFileNames == ["morning-run.fit"])
        #expect(store.load()?.importedFileNames == ["morning-run.fit"])
        let bodies = await connections.importBodies
        let body = try #require(bodies.first)
        #expect(body.filename == "morning-run.fit")
        #expect(body.format == .fit)
        #expect(body.contentBase64 == data.base64EncodedString())
    }

    @Test func importingRejectsBadFilesWithoutCallingTheAPI() async {
        let connections = StubConnectionsService()
        let (model, _) = makeModel(connections: connections, health: StubHealthSource())
        let first = await model.importFile(filename: "notes.txt", data: Data("x".utf8))
        #expect(!first)
        #expect(model.importError == .invalidFile("Choose a FIT, GPX or TCX file."))
        let second = await model.importFile(filename: "empty.gpx", data: Data())
        #expect(!second)
        #expect(model.importError == .invalidFile("That file is empty."))
        #expect(await connections.importBodies.isEmpty)
        model.fileReadFailed()
        #expect(model.importErrorMessage == "Couldn't read that file. Choose it again.")
    }

    @Test func importFailureOfflineAndLoadingAreVisible() async throws {
        let connections = StubConnectionsService(
            importResult: .failure(stubAPIError(.unsupportedMediaType)),
            delayNanoseconds: 80_000_000
        )
        let (model, _) = makeModel(connections: connections, health: StubHealthSource())
        let task = Task { await model.importFile(filename: "ride.gpx", data: Data("{}".utf8)) }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isImporting)
        let failed = await task.value
        #expect(!failed)
        #expect(!model.isImporting)
        #expect(model.importError == .api(.unsupportedMediaType))
        #expect(model.importErrorMessage == "That file type isn't supported. Use FIT, GPX or TCX.")

        await connections.set(importResult: .offline)
        let offline = await model.importFile(filename: "ride.gpx", data: Data("{}".utf8))
        #expect(!offline)
        #expect(model.importError == .offline)
    }
}
