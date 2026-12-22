import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct AiKeyRemoveTests {
    private let exampleKey = "example-gemini-key-WXYZ"

    @Test func removeRequiresConfirmationAndReloadsTheServerSource() async {
        let service = StubAiKeyService(
            deleteResult: .success(EmptyResponse()),
            getResults: [.success(aiSettings(
                provider: nil,
                keySet: false,
                keyHint: nil,
                source: .operatorKey
            ))]
        )
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.personal(provider: .gemini, keyHint: "WXYZ"))
        )
        model.requestRemoveKey()
        #expect(model.isShowingRemoveConfirmation)
        model.cancelRemoveKey()
        #expect(!model.isShowingRemoveConfirmation)
        #expect(await service.deleteCalls == 0)

        model.requestRemoveKey()
        let removed = await model.confirmRemoveKey()

        #expect(removed)
        #expect(await service.deleteCalls == 1)
        #expect(await service.getCalls == 1)
        #expect(model.loadState == .loaded(.server))
        #expect(model.notice?.kind == .success)
        #expect(model.notice?.title == "Key removed")
        #expect(model.notice?.message == "You're using this server's AI now.")
        #expect(!model.isRemoving)
        #expect(!model.isShowingRemoveConfirmation)
    }

    @Test func removeFallsBackToNoAIAndHandlesFailure() async {
        let service = StubAiKeyService(
            deleteResult: .success(EmptyResponse()),
            getResults: [.success(aiSettings(
                provider: nil,
                keySet: false,
                keyHint: nil,
                source: .none,
                updatedAt: nil
            ))]
        )
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.personal(provider: .anthropic, keyHint: "1A2B"))
        )
        model.requestRemoveKey()
        let removed = await model.confirmRemoveKey()
        #expect(removed)
        #expect(model.loadState == .loaded(.none))
        #expect(model.notice?.message?.contains("No AI connected yet") == true)

        let failing = StubAiKeyService(deleteResult: .failure(APIError(
            code: .internalError,
            message: "Database down"
        )))
        let failingModel = AiKeySettingsViewModel(
            service: failing,
            initialState: .loaded(.personal(provider: .gemini, keyHint: "WXYZ"))
        )
        failingModel.requestRemoveKey()
        let failed = await failingModel.confirmRemoveKey()
        #expect(!failed)
        #expect(failingModel.loadState == .loaded(.personal(provider: .gemini, keyHint: "WXYZ")))
        #expect(failingModel.notice?.kind == .error)
        #expect(failingModel.notice?.title == "Couldn't remove your key")

        let offline = StubAiKeyService(deleteResult: .offline)
        let offlineModel = AiKeySettingsViewModel(
            service: offline,
            initialState: .loaded(.personal(provider: .gemini, keyHint: "WXYZ"))
        )
        offlineModel.requestRemoveKey()
        let offlineResult = await offlineModel.confirmRemoveKey()
        #expect(!offlineResult)
        #expect(offlineModel.notice?.message?.contains("offline") == true)
    }

    @Test func removeIsIgnoredWithoutAPersonalKey() async {
        let service = StubAiKeyService()
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.server)
        )
        #expect(!model.canRemove)
        model.requestRemoveKey()
        #expect(!model.isShowingRemoveConfirmation)
        let removed = await model.confirmRemoveKey()
        #expect(!removed)
        #expect(await service.deleteCalls == 0)
    }

    @Test func previewInitialStateAllowsEachRenderedState() {
        let saving = AiKeySettingsViewModel(
            service: StubAiKeyService(),
            initialState: .loaded(.personal(provider: .gemini, keyHint: "WXYZ")),
            initialKeyDraft: "example-key",
            initialIsSaving: true
        )
        #expect(saving.isSaving)
        #expect(!saving.canSave)
        #expect(!saving.canRemove)
        let failed = AiKeySettingsViewModel(
            service: StubAiKeyService(),
            initialState: .error(.offline)
        )
        #expect(failed.status == nil)
        #expect(failed.loadState == .error(.offline))
        #expect(!failed.isAIUsable)
    }
}
