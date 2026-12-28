import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct AiKeyStatusTests {
    @Test func mapsPersonalGeminiAndClaudeStatusLines() {
        let gemini = AiKeyStatus(aiSettings(provider: .gemini, keyHint: "1a2b"))
        #expect(gemini == .personal(provider: .gemini, keyHint: "1a2b"))
        #expect(gemini.title == "Using your Gemini key (ends 1a2b)")
        #expect(gemini.detail.contains("Gemini key"))
        #expect(gemini.isPersonal)
        #expect(gemini.isUsable)
        #expect(gemini.provider == .gemini)
        #expect(gemini.keyHint == "1a2b")

        let claude = AiKeyStatus(aiSettings(provider: .anthropic, keyHint: "9z8y"))
        #expect(claude.title == "Using your Claude key (ends 9z8y)")
        #expect(claude.detail.contains("Claude key"))
        #expect(claude.provider == .anthropic)
    }

    @Test func mapsServerAndNoKeyStatesWithWhatSwitchesOff() {
        let server = AiKeyStatus(aiSettings(provider: nil, keySet: false, keyHint: nil, source: .operatorKey))
        #expect(server == .server)
        #expect(server.title == "Using this server's AI")
        #expect(server.detail.contains("Coach"))
        #expect(!server.isPersonal)
        #expect(server.isUsable)
        #expect(server.removedMessage == "You're using this server's AI now.")

        let none = AiKeyStatus(aiSettings(provider: nil, keySet: false, keyHint: nil, source: .none, updatedAt: nil))
        #expect(none == .none)
        #expect(none.title == "No AI connected yet")
        #expect(none.detail.contains("Coach"))
        #expect(none.detail.contains("plan and meal generation"))
        #expect(none.detail.contains("receipt reading"))
        #expect(!none.isUsable)
    }

    @Test func handlesMissingOrBlankHintsAndProvider() {
        let noHint = AiKeyStatus(aiSettings(provider: .gemini, keyHint: nil))
        #expect(noHint.title == "Using your Gemini key")
        let blankHint = AiKeyStatus(aiSettings(provider: .anthropic, keyHint: "   "))
        #expect(blankHint.title == "Using your Claude key")
        #expect(blankHint.keyHint == nil)
        let noProvider = AiKeyStatus(aiSettings(provider: nil, keyHint: "1234"))
        #expect(noProvider.title == "Using your personal AI key (ends 1234)")
        #expect(noProvider.detail.contains("your own key"))
    }

    @Test func portalURLsAndCopyMatchCurrentDocs() throws {
        let gemini = try #require(AIPortal.geminiKeyPageURL)
        #expect(gemini.absoluteString == "https://aistudio.google.com/apikey")
        let claude = try #require(AIPortal.claudeKeyPageURL)
        #expect(claude.absoluteString == "https://platform.claude.com/keys/api-keys")
        let privacy = try #require(AIPortal.privacyTextURL)
        #expect(privacy.absoluteString == "https://fuelstride.marcusball.nz/privacy")
        #expect(AIPortal.keyPageURL(for: .gemini) == gemini)
        #expect(AIPortal.keyPageURL(for: .anthropic) == claude)

        #expect(AiKeyCopy.providerName(.gemini) == "Gemini")
        #expect(AiKeyCopy.providerName(.anthropic) == "Claude")
        #expect(AiKeyCopy.getKeyStepTitle(.gemini) == "Get a free key from Google")
        #expect(AiKeyCopy.getKeyStepTitle(.anthropic) == "Get a key from Anthropic")
        #expect(AiKeyCopy.getKeyActionTitle(.gemini) == "Open Google AI Studio")
        #expect(AiKeyCopy.getKeyActionTitle(.anthropic) == "Open Claude Console")
        #expect(AiKeyCopy.pasteStepTitle == "Copy the key there, then come back")
        #expect(AiKeyCopy.saveStepTitle == "Check and save")
        #expect(AiKeyCopy.removeButtonTitle == "Remove my key")
        #expect(AiKeyCopy.privacyText(.gemini).contains("encrypted"))
        #expect(AiKeyCopy.privacyText(.gemini).contains("Google"))
        #expect(AiKeyCopy.privacyText(.anthropic).contains("Anthropic"))
        for provider in AiProvider.allCases {
            #expect(!AiKeyCopy.connectTitle(provider).isEmpty)
            #expect(!AiKeyCopy.getKeyActionTitle(provider).isEmpty)
            #expect(!AiKeyCopy.getKeyStepDetail(provider).isEmpty)
            #expect(!AiKeyCopy.saveStepDetail(provider).isEmpty)
            #expect(!AiKeyCopy.checkingMessage(provider).isEmpty)
            #expect(!AiKeyCopy.privacyText(provider).isEmpty)
            #expect(!AiKeyCopy.saveSuccessMessage(.personal(provider: provider, keyHint: "1234"))
                .isEmpty)
        }
    }

    @Test func failureMessagesUseServerReasonsAndPlainFallbacks() {
        let rejected = AiKeyFailure(.init(
            code: .validationError,
            message: "Google Gemini rejected this API key. Check that you copied the whole key."
        ))
        #expect(rejected.message == "Google Gemini rejected this API key. Check that you copied the whole key.")
        let outage = AiKeyFailure(.init(
            code: .upstreamError,
            message: "Could not check the API key with Anthropic right now. Try again shortly."
        ))
        #expect(outage.message.contains("Try again shortly"))
        let blank = AiKeyFailure(.init(code: .validationError, message: "  "))
        #expect(blank.message == "Check the key and try again.")
        #expect(AiKeyFailure.offline.message.contains("offline"))
        for code in APIErrorCode.allCases {
            #expect(!AiKeyFailure(.init(code: code, message: "")).message.isEmpty)
        }
    }
}
