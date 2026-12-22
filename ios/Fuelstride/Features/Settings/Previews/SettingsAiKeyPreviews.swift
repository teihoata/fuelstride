import FuelstrideKit
import SwiftUI

#Preview("AI · Gemini key · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(
            model: SettingsPreviewData.aiKey(.loaded(.personal(provider: .gemini, keyHint: "WXYZ")))
        )
    }
}

#Preview("AI · Gemini key · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsAiKeyScreen(
            model: SettingsPreviewData.aiKey(.loaded(.personal(provider: .gemini, keyHint: "WXYZ")))
        )
    }
}

#Preview("AI · Gemini key · Largest text") {
    SettingsPreviewHost(.largestText) {
        SettingsAiKeyScreen(
            model: SettingsPreviewData.aiKey(.loaded(.personal(provider: .gemini, keyHint: "WXYZ")))
        )
    }
}

#Preview("AI · Claude key · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(
            model: SettingsPreviewData.aiKey(.loaded(.personal(provider: .anthropic, keyHint: "9F4K")))
        )
    }
}

#Preview("AI · Server AI · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(model: SettingsPreviewData.aiKey(.loaded(.server)))
    }
}

#Preview("AI · Server AI · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsAiKeyScreen(model: SettingsPreviewData.aiKey(.loaded(.server)))
    }
}

#Preview("AI · No key · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(model: SettingsPreviewData.aiKey(.loaded(.none)))
    }
}

#Preview("AI · No key · Dark") {
    SettingsPreviewHost(.dark) {
        SettingsAiKeyScreen(model: SettingsPreviewData.aiKey(.loaded(.none)))
    }
}

#Preview("AI · No key · Largest text") {
    SettingsPreviewHost(.largestText) {
        SettingsAiKeyScreen(model: SettingsPreviewData.aiKey(.loaded(.none)))
    }
}

#Preview("AI · Checking · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(
            model: SettingsPreviewData.aiKey(
                .loaded(.none),
                keyDraft: "example-gemini-key-WXYZ",
                isSaving: true
            )
        )
    }
}

#Preview("AI · Saved · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(
            model: SettingsPreviewData.aiKey(
                .loaded(.personal(provider: .gemini, keyHint: "WXYZ")),
                notice: AiKeyNotice(
                    kind: .success,
                    title: "Key saved",
                    message: "Using your Gemini key (ends WXYZ)."
                )
            )
        )
    }
}

#Preview("AI · Rejected key · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(
            model: SettingsPreviewData.aiKey(
                .loaded(.none),
                notice: AiKeyNotice(
                    kind: .error,
                    title: "Couldn't save that key",
                    message: "Google Gemini rejected this API key. Check that you copied the whole key "
                        + "and that it is active."
                )
            )
        )
    }
}

#Preview("AI · Removing · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(
            model: SettingsPreviewData.aiKey(
                .loaded(.personal(provider: .gemini, keyHint: "WXYZ")),
                isRemoving: true
            )
        )
    }
}

#Preview("AI · Loading · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(model: SettingsPreviewData.aiKey(.loading))
    }
}

#Preview("AI · Offline · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(model: SettingsPreviewData.aiKey(.error(.offline)))
    }
}

#Preview("AI · Error · Light") {
    SettingsPreviewHost(.light) {
        SettingsAiKeyScreen(
            model: SettingsPreviewData.aiKey(
                .error(.api(code: .internalError, message: "The server couldn't load your AI settings."))
            )
        )
    }
}
