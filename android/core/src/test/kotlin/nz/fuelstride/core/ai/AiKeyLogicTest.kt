package nz.fuelstride.core.ai

import nz.fuelstride.core.model.AiKeySource
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.core.model.AiSettingsResponse
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AiKeyLogicTest {
    private fun settings(provider: AiProvider?, keyHint: String?, source: AiKeySource): AiSettingsResponse =
        AiSettingsResponse(
            provider = provider,
            keySet = source == AiKeySource.PERSONAL,
            keyHint = keyHint,
            source = source,
            updatedAt = if (source == AiKeySource.PERSONAL) "2026-12-21T00:00:00Z" else null
        )

    @Test
    fun privacyLinkOpensTheServedPrivacyPage() {
        assertEquals("https://fuelstride.marcusball.nz/privacy", AI_KEY_PRIVACY_URL)
    }

    @Test
    fun statusLinesUsePlainWordsAndOnlyTheKeyHint() {
        assertEquals(
            "Using your Gemini key (ends 1a2b)",
            aiKeyStatusLine(settings(AiProvider.GEMINI, "1a2b", AiKeySource.PERSONAL))
        )
        assertEquals(
            "Using your Claude key (ends 9z8y)",
            aiKeyStatusLine(settings(AiProvider.ANTHROPIC, "9z8y", AiKeySource.PERSONAL))
        )
        assertEquals(
            "Using your Gemini key",
            aiKeyStatusLine(settings(AiProvider.GEMINI, null, AiKeySource.PERSONAL))
        )
        assertEquals(
            "Using your own AI key",
            aiKeyStatusLine(settings(null, null, AiKeySource.PERSONAL))
        )
        assertEquals(
            "Using this server's AI",
            aiKeyStatusLine(settings(null, null, AiKeySource.OPERATOR))
        )
        assertEquals(
            "No AI connected yet",
            aiKeyStatusLine(settings(null, null, AiKeySource.NONE))
        )
    }

    @Test
    fun detailsSayWhatNoKeySwitchesOff() {
        val none = aiKeyStatusDetail(settings(null, null, AiKeySource.NONE))
        assertTrue(none.contains("Coach"))
        assertTrue(none.contains("plan and meal generation"))
        assertTrue(none.contains("receipt reading"))
        assertTrue(none.contains("switched off"))

        val operator = aiKeyStatusDetail(settings(null, null, AiKeySource.OPERATOR))
        assertTrue(operator.contains("server's AI"))

        val personal = aiKeyStatusDetail(settings(AiProvider.GEMINI, "1a2b", AiKeySource.PERSONAL))
        assertTrue(personal.contains("encrypted"))
        assertFalse(personal.contains("1a2b"))
    }

    @Test
    fun providerPagesComeFromCurrentDocumentation() {
        assertEquals("https://aistudio.google.com/api-keys", aiProviderKeyPageUrl(AiProvider.GEMINI))
        assertEquals("https://platform.claude.com/keys/api-keys", aiProviderKeyPageUrl(AiProvider.ANTHROPIC))
        assertEquals("Gemini", aiProviderLabel(AiProvider.GEMINI))
        assertEquals("Claude", aiProviderLabel(AiProvider.ANTHROPIC))
        assertEquals("Get a free key from Google", aiProviderStepOneTitle(AiProvider.GEMINI))
        assertTrue(aiProviderStepOneAction(AiProvider.ANTHROPIC).isNotBlank())
    }

    @Test
    fun redactSecretHidesTheKeyAndLeavesOtherTextAlone() {
        val key = "AIza-invented-key-1234"
        assertEquals(
            "Google rejected the key. Check that you copied the whole key.",
            redactSecret("Google rejected $key. Check that you copied the whole key.", key)
        )
        assertEquals("Try again later.", redactSecret("Try again later.", key))
        assertEquals("Try again later.", redactSecret("Try again later.", "   "))
    }
}
