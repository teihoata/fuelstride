import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct AiKeySettingsViewModelTests {
    private let exampleKey = "example-gemini-key-WXYZ"

    @Test func startsLoadingAndLoadsTheCurrentStatus() async {
        let service = StubAiKeyService(getResult: .success(aiSettings(
            provider: .anthropic,
            keyHint: "1A2B",
            source: .personal
        )))
        let model = AiKeySettingsViewModel(service: service)
        #expect(model.loadState == .loading)
        #expect(model.selectedProvider == .gemini)
        #expect(!model.isAIUsable)

        await model.loadIfNeeded()

        #expect(model.loadState == .loaded(.personal(provider: .anthropic, keyHint: "1A2B")))
        #expect(model.selectedProvider == .anthropic)
        #expect(model.isPersonalKeySet)
        #expect(model.isAIUsable)
        #expect(model.status?.title == "Using your Claude key (ends 1A2B)")
        #expect(await service.getCalls == 1)

        await model.loadIfNeeded()
        #expect(await service.getCalls == 1)
    }

    @Test func loadMapsServerAndNoneAndErrors() async {
        let service = StubAiKeyService()
        let model = AiKeySettingsViewModel(service: service)

        await service.setGetResults([.success(aiSettings(
            provider: nil,
            keySet: false,
            keyHint: nil,
            source: .operatorKey
        ))])
        await model.load()
        #expect(model.loadState == .loaded(.server))
        #expect(model.isAIUsable)
        #expect(!model.isPersonalKeySet)

        await service.setGetResults([.success(aiSettings(
            provider: nil,
            keySet: false,
            keyHint: nil,
            source: .none,
            updatedAt: nil
        ))])
        await model.load()
        #expect(model.loadState == .loaded(.none))
        #expect(!model.isAIUsable)

        await service.setGetResults([.failure(APIError(code: .unauthorized, message: "No session"))])
        await model.load()
        #expect(model.loadState == .error(.api(code: .unauthorized, message: "No session")))
        #expect(model.status == nil)

        await service.setGetResults([.offline])
        await model.load()
        #expect(model.loadState == .error(.offline))
    }

    @Test func selectingProviderClearsTheDraftAndNotice() {
        let service = StubAiKeyService()
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.personal(provider: .gemini, keyHint: "WXYZ")),
            initialKeyDraft: "example-key",
            initialNotice: AiKeyNotice(kind: .error, title: "Nope", message: "Bad")
        )
        model.selectProvider(.gemini)
        #expect(model.keyDraft == "example-key")
        model.selectProvider(.anthropic)
        #expect(model.selectedProvider == .anthropic)
        #expect(model.keyDraft.isEmpty)
        #expect(model.notice == nil)
    }

    @Test func pasteTakesFirstTrimmedStringAndIgnoresBlanks() {
        let model = AiKeySettingsViewModel(
            service: StubAiKeyService(),
            initialState: .loaded(.none),
            initialNotice: AiKeyNotice(kind: .error, title: "Bad", message: "Bad")
        )
        model.applyPastedKey(["  "])
        #expect(model.keyDraft.isEmpty)
        model.applyPastedKey([])
        #expect(model.keyDraft.isEmpty)
        model.applyPastedKey(["  example-key-1234\n", "second"])
        #expect(model.keyDraft == "example-key-1234")
        #expect(model.notice == nil)
        #expect(model.canSave)
    }

    @Test func emptyKeyIsRejectedWithoutCallingTheAPI() async {
        let service = StubAiKeyService()
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.none)
        )
        #expect(!model.canSave)
        model.keyDraft = "   \n"
        #expect(!model.canSave)
        let saved = await model.checkAndSave()
        #expect(!saved)
        #expect(await service.updateBodies.isEmpty)
        #expect(model.notice?.kind == .error)
        #expect(model.notice?.title == "Couldn't save that key")
        #expect(model.notice?.message == "Paste or type your key first.")
    }

    @Test func savingGeminiKeySendsItOnceShowsTheHintAndClearsTheDraft() async throws {
        let service = StubAiKeyService(updateResult: .success(aiSettings(
            provider: .gemini,
            keyHint: "9F4K"
        )))
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.server)
        )
        model.keyDraft = "  \(exampleKey)  "
        #expect(model.canSave)
        #expect(model.hasKeyInMemory)

        let saved = await model.checkAndSave()

        #expect(saved)
        let body = try #require(await service.updateBodies.first)
        #expect(body.provider == .gemini)
        #expect(body.apiKey == exampleKey)
        #expect(model.loadState == .loaded(.personal(provider: .gemini, keyHint: "9F4K")))
        #expect(model.status?.title == "Using your Gemini key (ends 9F4K)")
        #expect(model.notice?.kind == .success)
        #expect(model.notice?.title == "Key saved")
        #expect(model.notice?.message == "Using your Gemini key (ends 9F4K).")
        #expect(model.selectedProvider == .gemini)
        #expect(model.keyDraft.isEmpty)
        #expect(!model.hasKeyInMemory)
        #expect(!model.isSaving)

        await service.clearUpdateBodies()
        let strings = allStrings(in: model) + [String(describing: model)]
        #expect(!strings.contains { $0.contains(exampleKey) })
    }

    @Test func savingClaudeKeyUsesTheSelectedProvider() async throws {
        let service = StubAiKeyService(updateResult: .success(aiSettings(
            provider: .anthropic,
            keyHint: "MNOP"
        )))
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.none)
        )
        model.selectProvider(.anthropic)
        model.keyDraft = "example-claude-key-MNOP"

        let saved = await model.checkAndSave()

        #expect(saved)
        let body = try #require(await service.updateBodies.first)
        #expect(body.provider == .anthropic)
        #expect(body.apiKey == "example-claude-key-MNOP")
        #expect(model.status?.title == "Using your Claude key (ends MNOP)")
        #expect(model.notice?.message == "Using your Claude key (ends MNOP).")
        #expect(model.keyDraft.isEmpty)
    }

    @Test func rejectedKeyShowsTheServerReasonAndClearsTheDraft() async {
        let service = StubAiKeyService(updateResult: .failure(APIError(
            code: .validationError,
            message: "Google Gemini rejected this API key. Check that you copied the whole key "
                + "and that it is active."
        )))
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.server)
        )
        model.keyDraft = exampleKey

        let saved = await model.checkAndSave()

        #expect(!saved)
        #expect(model.loadState == .loaded(.server))
        #expect(model.notice?.kind == .error)
        #expect(model.notice?.title == "Couldn't save that key")
        #expect(model.notice?.message?.contains("rejected this API key") == true)
        #expect(model.keyDraft.isEmpty)
        await service.clearUpdateBodies()
        let strings = allStrings(in: model) + [String(describing: model)]
        #expect(!strings.contains { $0.contains(exampleKey) })
    }

    @Test func upstreamAndOfflineFailuresClearTheDraftAndKeepStatus() async {
        let service = StubAiKeyService(updateResult: .failure(APIError(
            code: .upstreamError,
            message: "Could not check the API key with Google Gemini right now. Try again shortly."
        )))
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.none)
        )
        model.keyDraft = exampleKey
        let first = await model.checkAndSave()
        #expect(!first)
        #expect(model.notice?.message == "Could not check the API key with Google Gemini right now. "
            + "Try again shortly.")
        #expect(model.keyDraft.isEmpty)

        await service.setUpdateResult(.offline)
        model.keyDraft = exampleKey
        let second = await model.checkAndSave()
        #expect(!second)
        #expect(model.notice?.message?.contains("offline") == true)
        #expect(model.keyDraft.isEmpty)
        #expect(model.loadState == .loaded(.none))

        await service.setUpdateResult(.failure(APIError(code: .rateLimited, message: "")))
        model.keyDraft = exampleKey
        let third = await model.checkAndSave()
        #expect(!third)
        #expect(model.notice?.message == "Too many tries. Wait a minute, then try again.")
    }

    @Test func savingStateIsVisibleWhileTheRequestIsInFlight() async {
        let service = StubAiKeyService(
            updateResult: .success(aiSettings(provider: .gemini, keyHint: "WXYZ")),
            updateDelayNanoseconds: 100_000_000
        )
        let model = AiKeySettingsViewModel(
            service: service,
            initialState: .loaded(.none)
        )
        model.keyDraft = exampleKey
        let task = Task { await model.checkAndSave() }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isSaving)
        #expect(!model.canSave)
        #expect(!model.canRemove)
        #expect(model.saveProgressText == "Checking your key with Google…")
        let saved = await task.value
        #expect(saved)
        #expect(!model.isSaving)
        #expect(model.keyDraft.isEmpty)
    }
}
