package nz.fuelstride.core.ai

import nz.fuelstride.core.model.AiKeySource
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.core.model.AiSettingsResponse

/** The Google AI Studio API keys page, checked against Google's Gemini API documentation. */
public const val GEMINI_API_KEY_URL: String = "https://aistudio.google.com/api-keys"

/** The Claude Console API keys page, checked against Anthropic's documentation. */
public const val CLAUDE_API_KEY_URL: String = "https://platform.claude.com/keys/api-keys"

/** The public privacy policy page linked from the AI key screen. */
public const val AI_KEY_PRIVACY_URL: String = "https://fuelstride.marcusball.nz/privacy"

/** Plain provider name used in labels and status lines. */
public fun aiProviderLabel(provider: AiProvider): String = when (provider) {
    AiProvider.GEMINI -> "Gemini"
    AiProvider.ANTHROPIC -> "Claude"
}

/** The provider's API keys page, opened in the browser from step 1. */
public fun aiProviderKeyPageUrl(provider: AiProvider): String = when (provider) {
    AiProvider.GEMINI -> GEMINI_API_KEY_URL
    AiProvider.ANTHROPIC -> CLAUDE_API_KEY_URL
}

/** Step 1's title for the selected provider. */
public fun aiProviderStepOneTitle(provider: AiProvider): String = when (provider) {
    AiProvider.GEMINI -> "Get a free key from Google"
    AiProvider.ANTHROPIC -> "Get a key from Anthropic"
}

/** Step 1's button label for the selected provider. */
public fun aiProviderStepOneAction(provider: AiProvider): String = when (provider) {
    AiProvider.GEMINI -> "Open Google AI Studio"
    AiProvider.ANTHROPIC -> "Open Claude Console"
}

/**
 * The state line at the top of the AI key screen, in plain words from the server's source.
 * A personal key only ever shows its last four characters.
 */
public fun aiKeyStatusLine(settings: AiSettingsResponse): String = when (settings.source) {
    AiKeySource.PERSONAL -> {
        val provider = settings.provider
        val hint = settings.keyHint?.takeIf { it.isNotBlank() }
        when {
            provider == null -> "Using your own AI key"
            hint == null -> "Using your ${aiProviderLabel(provider)} key"
            else -> "Using your ${aiProviderLabel(provider)} key (ends $hint)"
        }
    }

    AiKeySource.OPERATOR -> "Using this server's AI"

    AiKeySource.NONE -> "No AI connected yet"
}

/** One line under the state line explaining what the current source means. */
public fun aiKeyStatusDetail(settings: AiSettingsResponse): String = when (settings.source) {
    AiKeySource.PERSONAL ->
        "Your key stays encrypted on this Fuelstride server. Remove it any time."

    AiKeySource.OPERATOR ->
        "Coach, plan and meal generation, and receipt reading use this server's AI."

    AiKeySource.NONE ->
        "Coach, plan and meal generation, and receipt reading are switched off until you connect a key."
}

/**
 * Removes a secret from text that is about to be shown, so a provider or server message can never
 * echo a key back to the screen, logs or a screenshot.
 */
public fun redactSecret(text: String, secret: String): String {
    val trimmed = secret.trim()
    if (trimmed.isEmpty()) return text
    return text.replace(trimmed, "the key")
}
