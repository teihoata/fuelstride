@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "ReturnCount")

package nz.fuelstride.app.feature.settings

import android.content.Context
import android.os.Bundle
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.PrintStream
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLog

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [36])
class AiKeyRobolectricTest {
    @get:Rule
    val composeRule = createComposeRule()

    @get:Rule
    val mainRule = SettingsMainDispatcherRule()

    private val inventedKey = "AIza-invented-robolectric-key-77aa"

    @Test
    fun clipboardIsReadOnlyWhenPasteKeyIsTapped() {
        var reads = 0
        var pasted: String? = null
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                AiKeyScreen(
                    state = contentState(),
                    actions = AiKeyActions(onPasteKey = { pasted = it }),
                    pasteAvailable = true,
                    clipboard = AiKeyClipboard {
                        reads += 1
                        inventedKey
                    }
                )
            }
        }
        composeRule.waitForIdle()
        assertEquals("Clipboard must not be read on render", 0, reads)
        assertEquals(null, pasted)

        composeRule.onNodeWithText("Paste key").performScrollTo().performClick()
        composeRule.waitForIdle()
        assertEquals("Clipboard is read once on the Paste key tap", 1, reads)
        assertEquals(inventedKey, pasted)
    }

    @Test
    fun pasteButtonIsNotShownUntilTheAppReturnsToTheForeground() {
        var reads = 0
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                AiKeyScreen(
                    state = contentState(),
                    actions = AiKeyActions(),
                    pasteAvailable = false,
                    clipboard = AiKeyClipboard {
                        reads += 1
                        inventedKey
                    }
                )
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Paste key").assertDoesNotExist()
        assertEquals(0, reads)
    }

    @Test
    fun pasteButtonAppearsAfterReturningFromTheBackground() {
        val owner = TestLifecycleOwner()
        owner.registry.currentState = Lifecycle.State.RESUMED
        composeRule.setContent {
            CompositionLocalProvider(LocalLifecycleOwner provides owner) {
                FuelstrideTheme(
                    settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                    reduceMotion = true,
                    reduceTransparency = true
                ) {
                    AiKeyScreen(
                        state = contentState(),
                        pasteAvailable = rememberAppReturnedToForeground()
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Paste key").assertDoesNotExist()

        composeRule.runOnIdle {
            owner.registry.currentState = Lifecycle.State.STARTED
            owner.registry.currentState = Lifecycle.State.RESUMED
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Paste key").assertExists()
    }

    @Test
    fun keyFieldIsMaskedAndTheTypedKeyIsNotShownAsText() {
        var state by mutableStateOf(contentState())
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                AiKeyScreen(
                    state = state,
                    actions = AiKeyActions(onKeyChange = { value ->
                        state = state.copy(keyInput = value)
                    }),
                    pasteAvailable = true
                )
            }
        }
        composeRule.waitForIdle()
        val field = composeRule.onNode(hasSetTextAction())
        field.performScrollTo()
        field.assert(SemanticsMatcher.keyIsDefined(SemanticsProperties.Password))
        field.performTextInput(inventedKey)
        composeRule.waitForIdle()
        val masked = field.fetchSemanticsNode().config[SemanticsProperties.EditableText].text
        assertFalse("The visible field must not show the key", masked.contains(inventedKey))
        assertTrue("The visible field is masked", masked.all { it == '•' })
        assertEquals(inventedKey, state.keyInput)
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    @Test
    fun keyNeverReachesLogsSavedPreferencesOrAppFiles() = runTest(mainRule.dispatcher) {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val captured = ByteArrayOutputStream()
        val previousStream = ShadowLog.stream
        ShadowLog.stream = PrintStream(captured)
        try {
            val gateway = FakeSettingsGateway()
            gateway.updateAiKeyHandler = { provider, _ ->
                ApiResult.Success(samplePersonalAiSettings(provider = provider, keyHint = "77aa"))
            }
            val viewModel = AiKeyViewModel(gateway)
            advanceUntilIdle()
            viewModel.onKeyChange(inventedKey)
            viewModel.checkAndSave()
            advanceUntilIdle()
            assertTrue(viewModel.state.value.keyInput.isEmpty())

            val logs = captured.toString() + ShadowLog.getLogs().joinToString("\n") { it.toString() }
            assertFalse("Key reached the log", logs.contains(inventedKey))
            assertFalse("Key reached saved state", appStorageContains(context, inventedKey))
        } finally {
            ShadowLog.stream = previousStream
        }
    }

    @Test
    fun keyIsNotInTheActivitySavedInstanceState() {
        val controller = Robolectric.buildActivity(AiKeySavedStateActivity::class.java).setup()
        shadowOf(Looper.getMainLooper()).idle()
        val out = Bundle()
        controller.saveInstanceState(out)
        val bytes = marshall(out)
        assertFalse("Key reached the saved instance state", containsSecret(bytes, inventedKey))
        val storageContainsKey = appStorageContains(
            ApplicationProvider.getApplicationContext(),
            inventedKey
        )
        assertFalse("Key reached app storage", storageContainsKey)
    }

    private fun contentState(): AiKeyUiState = AiKeyUiState(
        load = AiKeyLoadState.Content(samplePersonalAiSettings(AiProvider.GEMINI, "1a2b")),
        provider = AiProvider.GEMINI
    )

    private fun appStorageContains(context: Context, secret: String): Boolean {
        val roots = listOfNotNull(context.dataDir, context.filesDir, context.cacheDir)
        return roots.any { root -> directoryContains(root, secret) }
    }

    private fun directoryContains(root: File, secret: String): Boolean {
        if (!root.exists()) return false
        if (root.isFile) {
            return runCatching { containsSecret(root.readBytes(), secret) }.getOrDefault(false)
        }
        return root.walkTopDown().filter { it.isFile }.any { file ->
            runCatching { containsSecret(file.readBytes(), secret) }.getOrDefault(false)
        }
    }

    private fun marshall(bundle: Bundle): ByteArray {
        val parcel = android.os.Parcel.obtain()
        return try {
            bundle.writeToParcel(parcel, 0)
            parcel.marshall()
        } finally {
            parcel.recycle()
        }
    }

    private fun containsSecret(bytes: ByteArray, secret: String): Boolean =
        bytes.containsSequence(secret.toByteArray(Charsets.UTF_8)) ||
            bytes.containsSequence(secret.toByteArray(Charsets.UTF_16LE))

    private fun ByteArray.containsSequence(needle: ByteArray): Boolean {
        if (needle.isEmpty() || needle.size > size) return false
        outer@ for (start in 0..(size - needle.size)) {
            for (offset in needle.indices) {
                if (this[start + offset] != needle[offset]) continue@outer
            }
            return true
        }
        return false
    }
}

/** Test activity that shows the AI key screen with an invented key in the field. */
class AiKeySavedStateActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val state = AiKeyUiState(
            load = AiKeyLoadState.Content(samplePersonalAiSettings(AiProvider.GEMINI, "1a2b")),
            keyInput = "AIza-invented-robolectric-key-77aa"
        )
        setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                AiKeyScreen(state = state, pasteAvailable = true)
            }
        }
    }
}

private class TestLifecycleOwner : LifecycleOwner {
    val registry: LifecycleRegistry = LifecycleRegistry.createUnsafe(this)

    override val lifecycle: Lifecycle get() = registry
}
